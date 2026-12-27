use super::*;
pub(super) fn parse(v: Value, job: &mut Import) -> Result<()> {
    let thread = field(&v, &["uuid"]);
    if thread.is_empty() {
        return Err("format");
    }
    let title = field(&v, &["name"]);
    for msg in v["chat_messages"].as_array().ok_or("format")? {
        let mut body = field(msg, &["text"]);
        if body.is_empty() {
            body = list(&msg["content"], |c| field(c, &["text"]));
        }
        let mut attachments = list(&msg["attachments"], |a| field(a, &["file_name"]));
        let files = list(&msg["files"], |a| field(a, &["file_name"]));
        if !files.is_empty() && files != attachments {
            attachments = [attachments, files].join("\n").trim().to_owned();
        }
        let uid = field(msg, &["uuid"]);
        let author = match msg["sender"].as_str() {
            Some("human") => "user",
            Some("assistant") => "assistant",
            _ => "",
        };
        if uid.is_empty() || author.is_empty() {
            job.progress.skipped += 1;
            continue;
        }
        job.keep(
            &uid,
            &msg["created_at"],
            Entry {
                source: "Claude".into(),
                thread: thread.clone(),
                title: title.clone(),
                author: author.into(),
                body,
                attachments,
                ..Default::default()
            },
        )?;
    }
    Ok(())
}
