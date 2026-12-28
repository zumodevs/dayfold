use super::*;
/// The files of a TXT export that hold dated activity.
const TEXTS: [&str; 4] = [
    "direct messages.txt",
    "group chat.txt",
    "comments.txt",
    "watch history.txt",
];
pub(super) fn is_text(file: &str) -> bool {
    TEXTS.contains(&file)
}
/// A TXT export stores the same records as lines. Rebuild the JSON lists, so that importing
/// both versions of an export does not create duplicates.
pub(super) fn text(name: &str, text: &str, job: &mut Import) -> Result<()> {
    let file = name.rsplit('/').next().unwrap_or(name).to_lowercase();
    let text = text.trim_start_matches('\u{feff}');
    let mut lists = serde_json::Map::new();
    if matches!(file.as_str(), "direct messages.txt" | "group chat.txt") {
        let line = regex::Regex::new(r"^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?: UTC)? ([^:]*): ?(.*)$")
            .map_err(|_| "format")?;
        let mut key = String::new();
        let mut rows: Vec<Value> = vec![];
        for l in text.lines() {
            if l.starts_with(">>> Chat History with ") || l.starts_with(">>> Group Chat with ") {
                add(&mut lists, &key, &mut rows);
                key = l[4..].trim_end().trim_end_matches(':').to_owned();
                if key.starts_with("Chat") {
                    // Same key as in the JSON export.
                    key.push(':')
                }
            } else if let Some(m) = line.captures(l) {
                rows.push(serde_json::json!({"Date": m[1], "From": m[2].trim(), "Content": m[3]}));
            } else if let Some(Value::String(body)) =
                rows.last_mut().and_then(|r| r.get_mut("Content"))
            {
                // A message can span several lines.
                body.push('\n');
                body.push_str(l);
            }
        }
        add(&mut lists, &key, &mut rows);
        for r in lists.values_mut().filter_map(Value::as_array_mut).flatten() {
            if let Some(Value::String(body)) = r.get_mut("Content") {
                body.truncate(body.trim_end().len())
            }
        }
        return parse(&Value::Object(lists), "", job);
    }
    let (key, label, inside) = match file.as_str() {
        "watch history.txt" => ("VideoList", "Link", "Watch History"),
        "comments.txt" => ("CommentsList", "Comment", "Comments"),
        _ => return Ok(()),
    };
    let mut rows: Vec<Value> = vec![];
    for l in text.lines() {
        if let Some(date) = l.strip_prefix("Date: ") {
            rows.push(serde_json::json!({"Date": date.trim().trim_end_matches(" UTC")}))
        } else if let (Some(r), Some((k, v))) = (rows.last_mut(), l.split_once(": ")) {
            if k == label && r[label].is_null() {
                r[label] = v.trim_end().into()
            }
        }
    }
    add(&mut lists, key, &mut rows);
    parse(&Value::Object(lists), inside, job)
}
fn add(lists: &mut serde_json::Map<String, Value>, key: &str, rows: &mut Vec<Value>) {
    let rows = std::mem::take(rows);
    if key.is_empty() || rows.is_empty() {
        return;
    }
    if let Some(Value::Array(old)) = lists.get_mut(key) {
        old.extend(rows)
    } else {
        lists.insert(key.into(), rows.into());
    }
}
/// One JSON document: the official export, or the TXT files of an export under "files".
pub(super) fn read(v: &Value, job: &mut Import) -> Result<()> {
    if let Some(files) = v["files"].as_object() {
        for (name, body) in files {
            if let Some(body) = body.as_str() {
                text(name, body, job)?
            }
        }
    }
    parse(v, "", job)
}
/// Section names moved between export versions, so lists are found by their own key.
pub(super) fn parse(v: &Value, inside: &str, job: &mut Import) -> Result<()> {
    let Some(map) = v.as_object() else {
        return Ok(());
    };
    for (key, item) in map {
        let Some(rows) = item.as_array() else {
            parse(item, key, job)?;
            continue;
        };
        let chat = key
            .strip_prefix("Chat History with ")
            .map(|p| p.trim_end_matches(':').trim());
        let group = key.strip_prefix("Group Chat with ");
        let watched = key == "VideoList"
            && (inside.contains("Browsing History") || inside.contains("Watch History"));
        for (i, r) in rows.iter().enumerate() {
            let date = if r["Date"].is_null() {
                &r["date"]
            } else {
                &r["Date"]
            };
            let stamp = field(r, &["Date", "date"]);
            let (body, entry) = if let Some(person) = chat {
                (
                    field(r, &["Content"]),
                    Entry {
                        thread: if person.is_empty() { "unknown" } else { person }.into(),
                        // TikTok leaves out the name of some accounts.
                        title: if person.is_empty() { "TikTok" } else { person }.into(),
                        author: field(r, &["From"]),
                        person: person.into(),
                        ..Default::default()
                    },
                )
            } else if let Some(group) = group {
                (
                    field(r, &["Content"]),
                    Entry {
                        thread: format!("group:{group}"),
                        title: group.into(),
                        author: field(r, &["From"]),
                        ..Default::default()
                    },
                )
            } else if watched {
                (
                    field(r, &["Link", "link"]),
                    Entry {
                        kind: "watch".into(),
                        thread: "TikTok".into(),
                        title: "TikTok".into(),
                        ..Default::default()
                    },
                )
            } else if key == "CommentsList" {
                (
                    field(r, &["Comment", "comment"]),
                    Entry {
                        kind: "post".into(),
                        thread: "comments".into(),
                        title: "TikTok".into(),
                        ..Default::default()
                    },
                )
            } else {
                break;
            };
            let nth = rows[..i]
                .iter()
                .rev()
                .take(50)
                .filter(|p| *p == r)
                .count()
                .to_string();
            job.keep(
                &mark(&[key, &stamp, &entry.author, &body, &nth]),
                date,
                Entry {
                    source: "TikTok".into(),
                    body,
                    ..entry
                },
            )?;
        }
    }
    Ok(())
}
