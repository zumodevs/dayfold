use super::*;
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
                        thread: person.into(),
                        title: person.into(),
                        author: field(r, &["From"]),
                        person: person.into(),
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
