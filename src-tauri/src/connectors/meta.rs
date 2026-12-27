//! Instagram and Messenger share one message format.
use super::*;
/// Meta writes UTF-8 bytes as separate Latin-1 characters. Restore the text when that holds.
fn repair(s: &str) -> String {
    let bytes: Option<Vec<u8>> = s.chars().map(|c| u8::try_from(c as u32).ok()).collect();
    bytes
        .and_then(|b| String::from_utf8(b).ok())
        .unwrap_or_else(|| s.to_owned())
}
fn text(v: &Value, key: &str) -> String {
    repair(&field(v, &[key]))
}
pub(super) fn parse(v: Value, source: &str, job: &mut Import) -> Result<()> {
    let people = v["participants"].as_array().ok_or("format")?;
    let title = text(&v, "title");
    let mut thread = field(&v, &["thread_path"]);
    if thread.is_empty() {
        thread = title.clone()
    }
    if thread.is_empty() {
        return Err("format");
    }
    let person = if people.len() <= 2 {
        title.clone()
    } else {
        String::new()
    };
    for m in v["messages"].as_array().ok_or("format")? {
        let author = text(m, "sender_name");
        let mut body = text(m, "content");
        let link = text(&m["share"], "link");
        if !link.is_empty() && !body.contains(&link) {
            body = [body, link].join("\n").trim().to_owned()
        }
        let attachments = ["photos", "videos", "audio_files", "files", "gifs"]
            .iter()
            .map(|k| list(&m[*k], |f| field(f, &["uri"])))
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join("\n");
        let stamp = Value::from(m["timestamp_ms"].as_f64().unwrap_or(-1000.) / 1000.);
        job.keep(
            &mark(&[&thread, &stamp.to_string(), &author, &body, &attachments]),
            &stamp,
            Entry {
                source: source.into(),
                thread: thread.clone(),
                title: title.clone(),
                author,
                person: person.clone(),
                body,
                attachments,
                ..Default::default()
            },
        )?;
    }
    Ok(())
}
