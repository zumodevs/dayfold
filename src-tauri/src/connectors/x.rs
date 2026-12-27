use super::*;
/// Archive files are JSON arrays behind a JavaScript assignment.
pub(super) fn parse(bytes: &[u8], job: &mut Import) -> Result<()> {
    let start = bytes.iter().position(|b| *b == b'=').ok_or("format")? + 1;
    let items: Vec<Value> = serde_json::from_slice(&bytes[start..]).map_err(|_| "format")?;
    for item in items {
        if item["dmConversation"].is_object() {
            let thread = field(&item["dmConversation"], &["conversationId"]);
            for m in item["dmConversation"]["messages"]
                .as_array()
                .into_iter()
                .flatten()
            {
                let m = &m["messageCreate"];
                let id = field(m, &["id"]);
                if id.is_empty() || thread.is_empty() {
                    job.progress.skipped += 1;
                    continue;
                }
                job.keep(
                    &format!("dm:{id}"),
                    &m["createdAt"],
                    Entry {
                        source: "X".into(),
                        thread: thread.clone(),
                        // The archive identifies people by number, without a name.
                        title: "Direct message".into(),
                        author: field(m, &["senderId"]),
                        body: field(m, &["text"]),
                        attachments: list(&m["mediaUrls"], |u| {
                            u.as_str().unwrap_or_default().to_owned()
                        }),
                        ..Default::default()
                    },
                )?;
            }
            continue;
        }
        let t = if item["tweet"].is_object() {
            &item["tweet"]
        } else {
            &item
        };
        let id = field(t, &["id_str", "id"]);
        if id.is_empty() {
            job.progress.skipped += 1;
            continue;
        }
        let reply = field(t, &["in_reply_to_screen_name"]);
        job.keep(
            &format!("post:{id}"),
            &t["created_at"],
            Entry {
                source: "X".into(),
                kind: "post".into(),
                thread: "posts".into(),
                title: if reply.is_empty() {
                    "X".into()
                } else {
                    format!("@{reply}")
                },
                body: field(t, &["full_text", "text"]),
                ..Default::default()
            },
        )?;
    }
    Ok(())
}
