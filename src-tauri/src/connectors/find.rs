//! Recognize exports in the usual folders without importing them.
//! Names narrow the search. The beginning of each candidate then confirms the platform.
use super::*;
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::PathBuf,
    time::UNIX_EPOCH,
};
const HEAD: u64 = 64 * 1024;
const DEPTH: usize = 4;
const MAX_FILES: usize = 100_000;
const MAX_PEEKS: usize = 5_000;

#[derive(Default, Clone, Debug, PartialEq)]
pub struct Look {
    pub sources: Vec<&'static str>,
    /// The platform of an export made in HTML, which cannot be imported.
    pub html: Option<&'static str>,
}
/// What earlier passes learned, keyed by path, size and modification time.
pub type Seen = HashMap<(PathBuf, u64, u64), Look>;
#[derive(Serialize, Clone, Debug)]
pub struct Found {
    pub id: usize,
    pub name: String,
    /// The searched folder and the path below it.
    pub folder: String,
    pub size: u64,
    /// Modification time in milliseconds.
    pub date: u64,
    pub sources: Vec<&'static str>,
    pub html: Option<&'static str>,
    pub done: bool,
}
fn age(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis() as u64)
}
/// Identity of a file on disk, used to remember what was imported.
pub fn stamp(path: &Path) -> Option<String> {
    let meta = path.metadata().ok()?;
    Some(mark(&[
        path.file_name()?.to_str()?,
        &meta.len().to_string(),
        &age(&meta).to_string(),
    ]))
}
fn head(input: impl Read) -> Option<String> {
    let mut buf = vec![];
    input.take(HEAD).read_to_end(&mut buf).ok()?;
    Some(String::from_utf8_lossy(&buf).into_owned())
}
/// Confirm the platform from the beginning of a file.
fn confirm(kind: Format, name: &str, head: &str) -> Option<&'static str> {
    let has = |s: &str| head.contains(s);
    let columns = || head.lines().next().unwrap_or_default();
    match kind {
        Format::Discord(false) => {
            (has("\"Timestamp\"") && has("\"Contents\"")).then_some("Discord")
        }
        Format::Discord(true) if columns().contains("Contents") => Some("Discord"),
        Format::Discord(true) => columns().contains("subject").then_some("Reddit"),
        Format::Chat if has("\"chat_messages\"") => Some("Claude"),
        Format::Chat => has("\"mapping\"").then_some("ChatGPT"),
        Format::Spotify => (has("\"msPlayed\"") || has("\"ms_played\"")).then_some("Spotify"),
        Format::Meta(source) => has("\"participants\"").then_some(source),
        Format::Whatsapp => {
            regex::Regex::new(r"(?m)^\W*\d{1,4}[./-]\d{1,2}[./-]\d{1,4},? .{0,4}\d{1,2}[:.]\d{2}")
                .is_ok_and(|r| r.is_match(head))
                .then_some("WhatsApp")
        }
        Format::Telegram => ((has("\"about\"") && has("\"personal_information\""))
            || (has("\"messages\"") && has("\"type\"")))
        .then_some("Telegram"),
        Format::Snapchat => (has("\"Media Type\"") && has("\"Created\"")).then_some("Snapchat"),
        Format::Tiktok => (name.to_lowercase().contains("tiktok")
            || has("\"VideoList\"")
            || has("\"Chat History")
            || has("\"Direct Message")
            || head.starts_with(">>> Chat History with ")
            || head.starts_with(">>> Group Chat with ")
            || (head.starts_with("Date: ")
                && (has("\nOriginal Post Link: ") || has("\nLink: https://www.tiktok"))))
        .then_some("TikTok"),
        Format::Google => {
            let product =
                |s: &str| has(&format!("\"header\": \"{s}")) || has(&format!("\"header\":\"{s}"));
            if product("Gemini") || product("Bard") {
                Some("Gemini")
            } else {
                product("YouTube").then_some("YouTube")
            }
        }
        Format::Reddit => ["subreddit", "thread_id", "channel_url"]
            .iter()
            .any(|c| columns().contains(c))
            .then_some("Reddit"),
        Format::Netflix => columns().contains("Start Time").then_some("Netflix"),
        Format::X => has("window.YTD").then_some("X"),
    }
}
/// Recognize a renamed file from its content alone. Only distinctive formats qualify.
pub(super) fn guess(path: &Path) -> Option<Format> {
    let name = path.file_name()?.to_str()?.to_lowercase();
    let head = head(File::open(path).ok()?)?;
    let has = |s: &str| head.contains(s);
    if name.ends_with(".json") {
        if has("\"chat_messages\"") || (has("\"mapping\"") && has("\"create_time\"")) {
            Some(Format::Chat)
        } else if has("\"participants\"") && has("\"sender_name\"") {
            Some(Format::Meta(if has("instagram") {
                "Instagram"
            } else {
                "Messenger"
            }))
        } else if has("\"msPlayed\"") || has("\"ms_played\"") {
            Some(Format::Spotify)
        } else {
            confirm(Format::Google, "", &head).map(|_| Format::Google)
        }
    } else if name.ends_with(".csv") {
        let columns = head.lines().next()?;
        (columns.contains("Profile Name") && columns.contains("Start Time"))
            .then_some(Format::Netflix)
    } else if name.ends_with(".js") {
        (has("window.YTD.tweet") || has("window.YTD.direct_message")).then_some(Format::X)
    } else {
        None
    }
}
fn html(name: &str, archive: &str) -> Option<&'static str> {
    let file = name.rsplit('/').next()?.to_lowercase();
    if file == "watch-history.html" {
        Some("YouTube")
    } else if file.starts_with("message_") && file.ends_with(".html") {
        Some(
            if format!("{archive}/{name}")
                .to_lowercase()
                .contains("instagram")
            {
                "Instagram"
            } else {
                "Messenger"
            },
        )
    } else {
        None
    }
}
fn inside(path: &Path, archive: &str) -> Option<Look> {
    let mut file = BufReader::new(File::open(path).ok()?);
    directory(&mut file).ok()?;
    let mut zip = ZipArchive::new(file).ok()?;
    let mut look = Look::default();
    let mut picks = vec![];
    for i in 0..zip.len() {
        let f = zip.by_index_raw(i).ok()?;
        let name = f.name().ok()?;
        if let Some(kind) = detect(&name, archive) {
            picks.push((i, kind, name.to_string()));
        } else if look.html.is_none() {
            look.html = html(&name, archive);
        }
    }
    // The first files of a platform can be empty, so several get a chance.
    let mut tries: HashMap<std::mem::Discriminant<Format>, usize> = HashMap::new();
    for (i, kind, name) in picks {
        let n = tries.entry(std::mem::discriminant(&kind)).or_default();
        if *n >= 40 {
            continue;
        }
        *n += 1;
        let Some(source) = zip
            .by_index(i)
            .ok()
            .and_then(head)
            .and_then(|h| confirm(kind, &name, &h))
        else {
            continue;
        };
        if !look.sources.contains(&source) {
            look.sources.push(source)
        }
    }
    if !look.sources.is_empty() {
        look.html = None
    }
    Some(look)
}
fn inspect(path: &Path, name: &str) -> Look {
    let lower = name.to_ascii_lowercase();
    if lower.ends_with(".zip") {
        return inside(path, name).unwrap_or_default();
    }
    let kind = detect(name, "").or_else(|| guess(path));
    // A lone Discord file has lost the name of its conversation. Leave it out.
    let source = kind
        .filter(|k| !matches!(k, Format::Discord(_)))
        .and_then(|k| confirm(k, name, &head(File::open(path).ok()?)?));
    Look {
        sources: source.into_iter().collect(),
        html: None,
    }
}
/// Files kept only in the cloud would be downloaded if they were opened.
#[cfg(windows)]
fn remote(meta: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    // Offline, recall on open, recall on data access.
    meta.file_attributes() & (0x1000 | 0x40000 | 0x400000) != 0
}
#[cfg(not(windows))]
fn remote(_: &fs::Metadata) -> bool {
    false
}
/// Search folders and call `hit` for each recognized export, `tell` as folders are read.
pub fn walk(
    roots: &[(String, PathBuf)],
    cancel: &AtomicBool,
    seen: &mut Seen,
    tell: &dyn Fn(&str, usize),
    hit: &mut dyn FnMut(&Path, Found) -> Result<()>,
) -> Result<()> {
    let mut visited = HashSet::new();
    let (mut files, mut peeks) = (0, 0);
    for (label, root) in roots {
        let mut stack = vec![(root.clone(), label.clone(), 0)];
        while let Some((dir, folder, depth)) = stack.pop() {
            if cancel.load(Ordering::Relaxed) {
                return Err("cancelled");
            }
            let Ok(items) = fs::read_dir(&dir) else {
                continue;
            };
            if !visited.insert(dir.clone()) {
                continue;
            }
            tell(&folder, files);
            let items: Vec<_> = items.flatten().collect();
            // A source code project holds many files with ordinary names.
            if depth > 0
                && items.iter().any(|i| {
                    [".git", "package.json", "Cargo.toml"]
                        .iter()
                        .any(|n| i.file_name() == *n)
                })
            {
                continue;
            }
            for item in items {
                if cancel.load(Ordering::Relaxed) {
                    return Err("cancelled");
                }
                let (Ok(kind), Ok(name)) = (item.file_type(), item.file_name().into_string())
                else {
                    continue;
                };
                if kind.is_symlink() || name.starts_with(['.', '$']) {
                    continue;
                }
                if kind.is_dir() {
                    if depth < DEPTH && name != "node_modules" {
                        stack.push((item.path(), format!("{folder}/{name}"), depth + 1))
                    }
                    continue;
                }
                files += 1;
                if files % 200 == 0 {
                    tell(&folder, files)
                }
                if files > MAX_FILES {
                    return Ok(());
                }
                let lower = name.to_ascii_lowercase();
                if ![".zip", ".json", ".csv", ".txt", ".js"]
                    .iter()
                    .any(|e| lower.ends_with(e))
                    || (lower.ends_with(".txt") && detect(&name, "").is_none())
                {
                    continue;
                }
                let Ok(meta) = item.metadata() else { continue };
                if remote(&meta) || meta.len() < 20 || meta.len() > MAX_TOTAL {
                    continue;
                }
                let path = item.path();
                let key = (path.clone(), meta.len(), age(&meta));
                let look = if let Some(l) = seen.get(&key) {
                    l.clone()
                } else {
                    peeks += 1;
                    if peeks > MAX_PEEKS {
                        continue;
                    }
                    let l = inspect(&path, &name);
                    seen.insert(key, l.clone());
                    l
                };
                if look != Look::default() {
                    hit(
                        &path,
                        Found {
                            id: 0,
                            name,
                            folder: folder.clone(),
                            size: meta.len(),
                            date: age(&meta),
                            sources: look.sources,
                            html: look.html,
                            done: false,
                        },
                    )?;
                }
            }
        }
        tell(label, files);
    }
    Ok(())
}
