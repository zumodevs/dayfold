use super::*;
pub(super) fn parse(v: Value, job: &mut Import) -> Result<()> {
    let thread = field(&v, &["id", "conversation_id"]);
    let title = field(&v, &["title"]);
    if thread.is_empty() {
        return Err("format");
    }
    for (node, item) in v["mapping"].as_object().ok_or("format")? {
        let msg = &item["message"];
        let author = field(&msg["author"], &["role"]);
        if !matches!(author.as_str(), "user" | "assistant")
            || msg["metadata"]["is_visually_hidden_from_conversation"] == true
        {
            continue;
        }
        let body = msg["content"]["parts"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .collect::<Vec<_>>()
            .join("\n");
        let attachments = msg["metadata"]["attachments"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|a| a["name"].as_str())
            .collect::<Vec<_>>()
            .join("\n");
        if (body.is_empty() && attachments.is_empty()) || msg["create_time"].is_null() {
            job.progress.skipped += 1;
            continue;
        }
        job.save(
            &format!("{}:{}:{}", thread.len(), thread, node),
            Entry {
                source: "ChatGPT".into(),
                thread: thread.clone(),
                title: title.clone(),
                author,
                body,
                attachments,
                date: date(&msg["create_time"])?,
                ..Default::default()
            },
        )?;
    }
    Ok(())
}
