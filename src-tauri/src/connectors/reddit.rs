use super::*;
pub(super) fn parse(row: &Row, job: &mut Import) -> Result<()> {
    let entry = |kind: &str, thread: String, title: String, author: &str, body: String| Entry {
        source: "Reddit".into(),
        kind: kind.into(),
        thread,
        title,
        author: author.into(),
        body,
        ..Default::default()
    };
    // chat_history.csv
    if row.has("message_id") && row.has("message") {
        let channel = row.get("channel_url");
        return job.keep(
            &format!("chat:{}", row.get("message_id")),
            &Value::from(row.get("created_at")),
            entry(
                "message",
                if channel.is_empty() {
                    "chat".into()
                } else {
                    channel.into()
                },
                row.first(&["channel_name", "subreddit"]).into(),
                row.get("username"),
                row.get("message").into(),
            ),
        );
    }
    let (id, date) = (row.get("id"), Value::from(row.get("date")));
    if id.is_empty() {
        job.progress.skipped += 1;
        return Ok(());
    }
    if row.has("from") && row.has("to") {
        return job.keep(
            &format!("pm:{id}"),
            &date,
            entry(
                "message",
                row.first(&["thread_id", "id"]).into(),
                row.get("subject").into(),
                row.get("from"),
                row.get("body").into(),
            ),
        );
    }
    let sub = format!("r/{}", row.get("subreddit"));
    if row.has("title") {
        let body = [row.get("title"), row.get("body"), row.get("url")]
            .into_iter()
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join("\n");
        job.keep(
            &format!("post:{id}"),
            &date,
            entry("post", sub.clone(), sub, "", body),
        )
    } else {
        job.keep(
            &format!("comment:{id}"),
            &date,
            entry("post", sub.clone(), sub, "", row.get("body").into()),
        )
    }
}
