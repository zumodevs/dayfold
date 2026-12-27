use super::*;
pub(super) fn read(input: impl Read, csv: bool, meta: Value, job: &mut Import) -> Result<()> {
    let thread = field(&meta, &["id", "ID"]);
    let recipients = meta["recipients"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|r| field(r, &["username", "global_name"]))
        .filter(|n| !n.is_empty())
        .collect::<Vec<_>>();
    let author = if recipients.len() == 1 {
        recipients[0].clone()
    } else {
        String::new()
    };
    let mut title = field(&meta, &["name"]);
    if title.is_empty() {
        title = recipients.join(", ")
    }
    if title.is_empty() {
        title = thread.clone()
    }
    let author = if author.is_empty() {
        title
            .strip_prefix("Direct Message with ")
            .or_else(|| title.strip_prefix("Direct Messages with "))
            .unwrap_or_default()
            .to_owned()
    } else {
        author
    };
    let parse = |v: Value, job: &mut Import| -> Result<()> {
        let uid = field(&v, &["ID", "id"]);
        let stamp = if v["Timestamp"].is_null() {
            &v["timestamp"]
        } else {
            &v["Timestamp"]
        };
        let body = field(&v, &["Contents", "contents", "content"]);
        let mut attachments = field(&v, &["Attachments", "attachments"]);
        for a in v["attachments"]
            .as_array()
            .or(v["Attachments"].as_array())
            .into_iter()
            .flatten()
        {
            attachments.push_str(a.as_str().unwrap_or(&field(a, &["filename", "url"])));
            attachments.push('\n')
        }
        if uid.is_empty() {
            return Err("format");
        }
        if body.is_empty() && attachments.is_empty() {
            job.progress.skipped += 1;
            return Ok(());
        }
        // A loose file has no reliable channel identifier. Never merge unrelated messages.
        job.save(
            &uid,
            Entry {
                source: "Discord".into(),
                thread: if thread.is_empty() {
                    format!("loose-{uid}")
                } else {
                    thread.clone()
                },
                title: title.clone(),
                author: author.clone(),
                person: author.clone(),
                body,
                attachments,
                date: date(stamp)?,
                ..Default::default()
            },
        )
    };
    if !csv {
        return objects(input, job, parse);
    }
    let mut reader = csv::Reader::from_reader(input);
    let start = job.progress.bytes;
    let keys = reader.headers().map_err(|_| "format")?.clone();
    // Reddit uses the same file name with other columns.
    let reddit = keys.iter().any(|k| k == "subject");
    let mut row = csv::StringRecord::new();
    while reader.read_record(&mut row).map_err(|_| "format")? {
        if reddit {
            super::reddit::parse(&Row(&keys, &row), job)?;
        } else {
            let obj = keys
                .iter()
                .zip(row.iter())
                .map(|(k, v)| (k.to_owned(), Value::from(v)))
                .collect();
            parse(Value::Object(obj), job)?;
        }
        job.progress.bytes = start + reader.position().byte();
        if (job.progress.added + job.progress.duplicates + job.progress.skipped) % 1000 == 0 {
            job.check()?;
            (job.notify)(job.progress.clone());
        }
    }
    job.progress.bytes = start + reader.position().byte();
    Ok(())
}
