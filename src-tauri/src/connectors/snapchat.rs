use super::*;
pub(super) fn parse(v: Value, job: &mut Import) -> Result<()> {
    for (key, rows) in v.as_object().ok_or("format")? {
        let Some(rows) = rows.as_array() else {
            continue;
        };
        for (i, m) in rows.iter().enumerate() {
            // Older exports hold two lists, received and sent. Newer ones hold one list per chat.
            let from = field(m, &["From"]);
            let legacy = key.ends_with("Chat History");
            let person = if legacy {
                field(m, &["From", "To"])
            } else {
                key.clone()
            };
            let group = field(m, &["Conversation Title"]);
            let mine = m["IsSender"] == true || (legacy && from.is_empty());
            let body = field(m, &["Content", "Text"]);
            let media = field(m, &["Media Type"]);
            let stamp = field(m, &["Created"]);
            if person.is_empty() {
                job.progress.skipped += 1;
                continue;
            }
            // Second precision only: the exact microsecond, when present, separates duplicates.
            let exact = field(m, &["Created(microseconds)"]);
            let nth = if exact.is_empty() {
                rows[..i]
                    .iter()
                    .rev()
                    .take(50)
                    .filter(|p| *p == m)
                    .count()
                    .to_string()
            } else {
                exact
            };
            job.keep(
                &mark(&[&person, &stamp, &nth, &from, &body, &media]),
                &m["Created"],
                Entry {
                    source: "Snapchat".into(),
                    thread: person.clone(),
                    title: if group.is_empty() {
                        person.clone()
                    } else {
                        group.clone()
                    },
                    author: if mine { "user".into() } else { from },
                    person: if group.is_empty() {
                        person
                    } else {
                        String::new()
                    },
                    attachments: if body.is_empty() && media != "TEXT" {
                        media
                    } else {
                        String::new()
                    },
                    body,
                    ..Default::default()
                },
            )?;
        }
    }
    Ok(())
}
