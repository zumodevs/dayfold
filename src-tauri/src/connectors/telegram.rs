use super::*;
use serde::Deserialize;
// Typed records keep a long history small in memory. Unknown fields are never stored.
#[derive(Deserialize)]
struct Message {
    id: i64,
    #[serde(rename = "type")]
    kind: String,
    date_unixtime: Option<String>,
    date: Option<String>,
    from: Option<String>,
    #[serde(default)]
    text: Value,
    photo: Option<String>,
    file: Option<String>,
    file_name: Option<String>,
}
#[derive(Deserialize)]
struct Chat {
    id: i64,
    name: Option<String>,
    #[serde(rename = "type")]
    kind: Option<String>,
    messages: Vec<Message>,
}
#[derive(Deserialize)]
struct Chats {
    list: Vec<Chat>,
}
#[derive(Deserialize)]
struct All {
    chats: Chats,
}
pub(super) fn parse(bytes: &[u8], job: &mut Import) -> Result<()> {
    let chats = match serde_json::from_slice::<All>(bytes) {
        Ok(all) => all.chats.list,
        Err(_) => {
            vec![serde_json::from_slice(bytes).map_err(|_| "format")?]
        }
    };
    for chat in chats {
        let title = chat.name.unwrap_or_else(|| "Telegram".into());
        let direct = matches!(chat.kind.as_deref(), Some("personal_chat" | "bot_chat"));
        for m in chat.messages {
            if m.kind != "message" {
                continue;
            }
            let body = match &m.text {
                Value::String(s) => s.clone(),
                Value::Array(parts) => parts
                    .iter()
                    .map(|p| {
                        p.as_str()
                            .map_or_else(|| field(p, &["text"]), str::to_owned)
                    })
                    .collect(),
                _ => String::new(),
            };
            let stamp = match m.date_unixtime.and_then(|s| s.parse::<i64>().ok()) {
                Some(n) => Value::from(n),
                None => Value::from(m.date),
            };
            job.keep(
                &format!("{}:{}", chat.id, m.id),
                &stamp,
                Entry {
                    source: "Telegram".into(),
                    thread: chat.id.to_string(),
                    title: title.clone(),
                    author: m.from.unwrap_or_default(),
                    person: if direct { title.clone() } else { String::new() },
                    body,
                    attachments: m.file_name.or(m.file).or(m.photo).unwrap_or_default(),
                    ..Default::default()
                },
            )?;
        }
    }
    Ok(())
}
