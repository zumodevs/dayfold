#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod connectors;
mod store;
mod summary;
#[cfg(test)]
mod tests;
use connectors::{find, Progress};
use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};
use store::Result;
use tauri::{Emitter, Manager, State};
use zeroize::Zeroizing;

#[derive(Default, Clone)]
struct Vault {
    path: PathBuf,
    db: Arc<Mutex<Option<rusqlite::Connection>>>,
    cancel: Arc<AtomicBool>,
    watch: Arc<Mutex<Option<PathBuf>>>,
    /// Files dropped on the window, waiting for the interface to import them.
    dropped: Arc<Mutex<Vec<PathBuf>>>,
    /// Exports recognized on this computer. The interface only knows their position here.
    found: Arc<Mutex<Vec<PathBuf>>>,
    seen: Arc<Mutex<find::Seen>>,
    halt: Arc<AtomicBool>,
}
async fn worker<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|_| "internal")?
}
impl Vault {
    fn with<T>(&self, f: impl FnOnce(&mut rusqlite::Connection) -> Result<T>) -> Result<T> {
        let mut guard = self.db.lock().map_err(|_| "internal")?;
        f(guard.as_mut().ok_or("locked")?)
    }
}
#[tauri::command]
fn location(v: State<Vault>) -> (String, bool) {
    (
        v.path.to_string_lossy().to_string(),
        v.path.metadata().is_ok_and(|m| m.len() > 0),
    )
}
#[tauri::command]
async fn unlock(v: State<'_, Vault>, key: String) -> Result<()> {
    let v = v.inner().clone();
    let secret = Zeroizing::new(key);
    worker(move || {
        let mut guard = v.db.lock().map_err(|_| "internal")?;
        *guard = Some(store::open(&v.path, &secret)?);
        Ok(())
    })
    .await
}
#[tauri::command]
async fn lock(v: State<'_, Vault>) -> Result<()> {
    v.cancel.store(true, Ordering::Relaxed);
    v.halt.store(true, Ordering::Relaxed);
    let v = v.inner().clone();
    worker(move || {
        *v.db.lock().map_err(|_| "internal")? = None;
        *v.watch.lock().map_err(|_| "internal")? = None;
        v.dropped.lock().map_err(|_| "internal")?.clear();
        v.found.lock().map_err(|_| "internal")?.clear();
        v.seen.lock().map_err(|_| "internal")?.clear();
        Ok(())
    })
    .await
}
#[tauri::command]
async fn summary(v: State<'_, Vault>, year: String) -> Result<summary::Summary> {
    let v = v.inner().clone();
    worker(move || v.with(|db| summary::summary(db, year))).await
}
#[tauri::command]
async fn search(v: State<'_, Vault>, query: store::Query, anchor: i64) -> Result<store::Page> {
    let v = v.inner().clone();
    worker(move || v.with(|db| store::search(db, query, anchor))).await
}
#[tauri::command]
async fn people(v: State<'_, Vault>) -> Result<Vec<store::Person>> {
    let v = v.inner().clone();
    worker(move || v.with(|db| store::people(db))).await
}
#[tauri::command]
async fn scan(v: State<'_, Vault>) -> Result<Vec<store::Finding>> {
    let v = v.inner().clone();
    worker(move || v.with(|db| store::scan(db))).await
}
#[tauri::command]
async fn export(v: State<'_, Vault>, query: store::Query) -> Result<usize> {
    let v = v.inner().clone();
    worker(move || {
        let path = rfd::FileDialog::new()
            .add_filter("CSV", &["csv"])
            .set_file_name("Dayfold.csv")
            .save_file()
            .ok_or("dismissed")?;
        if !path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("csv"))
        {
            return Err("format");
        }
        v.with(|db| {
            let mut file = std::io::BufWriter::new(fs::File::create(path).map_err(|_| "file")?);
            // The mark lets Excel read accents.
            std::io::Write::write_all(&mut file, b"\xef\xbb\xbf").map_err(|_| "file")?;
            store::export(db, query, file)
        })
    })
    .await
}
#[tauri::command]
async fn erase(v: State<'_, Vault>, source: String) -> Result<()> {
    let v = v.inner().clone();
    worker(move || {
        if !source.is_empty() {
            return v.with(|db| store::erase(db, &source));
        }
        let mut guard = v.db.lock().map_err(|_| "internal")?;
        if guard.take().is_none() {
            return Err("locked");
        }
        *v.watch.lock().map_err(|_| "internal")? = None;
        fs::remove_file(v.path).map_err(|_| "file")
    })
    .await
}
#[tauri::command]
fn cancel(v: State<Vault>) {
    v.cancel.store(true, Ordering::Relaxed);
    v.halt.store(true, Ordering::Relaxed)
}
#[derive(serde::Serialize, Clone)]
struct Step {
    folder: String,
    files: usize,
    item: Option<find::Found>,
}
/// Folders to search. Test builds can name another one when they are compiled.
fn places(app: &tauri::AppHandle, watched: Option<PathBuf>) -> Vec<(String, PathBuf)> {
    if let Some(dir) = option_env!("DAYFOLD_TEST_ROOT") {
        return vec![("downloads".into(), dir.into())];
    }
    let p = app.path();
    let mut out: Vec<(String, PathBuf)> = [
        ("downloads", p.download_dir()),
        ("desktop", p.desktop_dir()),
        ("documents", p.document_dir()),
    ]
    .into_iter()
    .filter_map(|(k, d)| Some((k.into(), d.ok()?)))
    .collect();
    if let Some(dir) = watched {
        let name = dir.file_name().unwrap_or(dir.as_os_str());
        out.push((name.to_string_lossy().into(), dir.clone()));
    }
    out
}
#[tauri::command]
async fn discover(app: tauri::AppHandle, v: State<'_, Vault>) -> Result<Vec<find::Found>> {
    let v = v.inner().clone();
    v.with(|_| Ok(()))?;
    v.halt.store(false, Ordering::Relaxed);
    worker(move || {
        let mut seen = v.seen.lock().map_err(|_| "internal")?;
        let watched = v.watch.lock().map_err(|_| "internal")?.clone();
        let mut out = vec![];
        find::walk(
            &places(&app, watched),
            &v.halt,
            &mut seen,
            &|folder, files| {
                let _ = app.emit(
                    "discover",
                    Step {
                        folder: folder.into(),
                        files,
                        item: None,
                    },
                );
            },
            &mut |path, mut item| {
                item.done = match find::stamp(path) {
                    Some(m) => v.with(|db| store::imported(db, &m))?,
                    None => false,
                };
                let mut list = v.found.lock().map_err(|_| "internal")?;
                // Positions never change while the vault is open.
                item.id = list.iter().position(|p| p == path).unwrap_or_else(|| {
                    list.push(path.into());
                    list.len() - 1
                });
                let _ = app.emit(
                    "discover",
                    Step {
                        folder: item.folder.clone(),
                        files: 0,
                        item: Some(item.clone()),
                    },
                );
                out.push(item);
                Ok(())
            },
        )?;
        out.sort_by_key(|f| std::cmp::Reverse(f.date));
        Ok(out)
    })
    .await
}
#[tauri::command]
async fn watch(v: State<'_, Vault>, action: String) -> Result<Option<String>> {
    let v = v.inner().clone();
    worker(move || {
        let mut folder = v.watch.lock().map_err(|_| "internal")?;
        match action.as_str() {
            "choose" => {
                if let Some(path) = rfd::FileDialog::new().pick_folder() {
                    *folder = Some(path)
                }
            }
            "stop" => *folder = None,
            _ => (),
        }
        Ok(folder.as_ref().map(|p| p.to_string_lossy().into()))
    })
    .await
}
#[tauri::command]
async fn import_file(
    app: tauri::AppHandle,
    v: State<'_, Vault>,
    dropped: bool,
    found: Option<usize>,
) -> Result<Progress> {
    let v = v.inner().clone();
    v.cancel.store(false, Ordering::Relaxed);
    worker(move || {
        let path = if dropped {
            v.dropped
                .lock()
                .map_err(|_| "internal")?
                .pop()
                .ok_or("dismissed")?
        } else if let Some(i) = found {
            v.found
                .lock()
                .map_err(|_| "internal")?
                .get(i)
                .ok_or("file")?
                .clone()
        } else {
            rfd::FileDialog::new()
                .add_filter(
                    "ZIP, JSON, CSV, TXT, JS",
                    &["zip", "json", "csv", "txt", "js"],
                )
                .pick_file()
                .ok_or("dismissed")?
        };
        if !path.symlink_metadata().is_ok_and(|m| m.is_file()) {
            return Err("file");
        }
        v.with(|db| {
            let done = connectors::run(db, &path, &v.cancel, &|p| {
                let _ = app.emit("progress", p);
            })?;
            if let Some(m) = find::stamp(&path) {
                store::remember(db, &m)?
            }
            Ok(done)
        })
    })
    .await
}
#[tauri::command]
async fn save_png(bytes: Vec<u8>) -> Result<()> {
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") || bytes.len() > 5_000_000 {
        return Err("format");
    }
    worker(move || {
        let path = rfd::FileDialog::new()
            .add_filter("PNG", &["png"])
            .set_file_name("Dayfold.png")
            .save_file()
            .ok_or("dismissed")?;
        if !path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("png"))
        {
            return Err("format");
        }
        fs::write(path, bytes).map_err(|_| "file")
    })
    .await
}
fn main() {
    tauri::Builder::default()
        // The window starts hidden so that it never flashes empty.
        .on_page_load(|webview, load| {
            if load.event() == tauri::webview::PageLoadEvent::Finished {
                let _ = webview.window().show();
            }
        })
        .on_window_event(|window, event| {
            use tauri::{DragDropEvent, WindowEvent};
            if let WindowEvent::DragDrop(event) = event {
                let state = match event {
                    DragDropEvent::Enter { .. } => "over",
                    DragDropEvent::Leave => "out",
                    DragDropEvent::Drop { paths, .. } => {
                        if let Ok(mut list) = window.state::<Vault>().dropped.lock() {
                            *list = paths.iter().filter(|p| p.is_file()).cloned().collect();
                        }
                        "drop"
                    }
                    _ => return,
                };
                let _ = window.emit("drag", state);
            }
        })
        .setup(|app| {
            let dir = app.path().app_local_data_dir()?;
            fs::create_dir_all(&dir)?;
            app.manage(Vault {
                path: dir.join("history.db"),
                ..Default::default()
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            location,
            unlock,
            lock,
            erase,
            summary,
            search,
            people,
            scan,
            export,
            import_file,
            cancel,
            discover,
            watch,
            save_png
        ])
        .run(tauri::generate_context!())
        .expect("Application startup failed");
}
