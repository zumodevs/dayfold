//! Plain text chats. The phone language decides the date style, so it is inferred per file.
use super::*;
use regex::Regex;
use std::collections::{HashMap, HashSet};
struct Line {
    parts: [u32; 3],
    time: [u32; 3],
    half: Option<bool>,
    raw: String,
    author: String,
    body: String,
}
fn chat_name(file: &str, archive: &str) -> String {
    let stem = |s: &str| {
        let s = s.rsplit('/').next().unwrap_or(s);
        s.rsplit_once('.').map_or(s, |p| p.0).to_owned()
    };
    let name = match stem(file) {
        s if s == "_chat" => stem(archive),
        s => s,
    };
    let mut name = name.as_str();
    for p in [
        "WhatsApp Chat with ",
        "WhatsApp Chat - ",
        "Discussion WhatsApp avec ",
        "WhatsApp Chat mit ",
        "Chat de WhatsApp con ",
        "Chat WhatsApp con ",
        "Conversa do WhatsApp com ",
    ] {
        name = name.strip_prefix(p).unwrap_or(name);
    }
    // Browsers add a counter to repeated downloads.
    let name = Regex::new(r" \(\d+\)$").unwrap().replace(name, "");
    match name.trim() {
        "" | "_chat" => "WhatsApp".into(),
        s => s.into(),
    }
}
pub(super) fn parse(bytes: &[u8], file: &str, archive: &str, job: &mut Import) -> Result<()> {
    let text = std::str::from_utf8(bytes).map_err(|_| "format")?;
    let stamp = r"(\d{1,4})[./-](\d{1,2})[./-](\d{1,4}),? (?:à |at |um )?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?: ?([AaPp])\.? ?[Mm]\.?)?";
    let ios = Regex::new(&format!(r"^\[{stamp}\] (.*)$")).unwrap();
    let android = Regex::new(&format!(r"^{stamp} - (.*)$")).unwrap();
    let attached =
        Regex::new(r"^(?:<[^<>:]{2,30}: ?([^<>]+\.\w{2,5})>|(\S.*\.\w{2,5}) \([^)]+\))").unwrap();
    let mut lines: Vec<Line> = vec![];
    let mut open = false;
    for (i, line) in text.lines().enumerate() {
        if i % 4096 == 0 {
            job.check()?
        }
        let line = line
            .replace(
                ['\u{200e}', '\u{200f}', '\u{feff}', '\u{202a}', '\u{202c}'],
                "",
            )
            .replace(['\u{202f}', '\u{a0}'], " ");
        let Some(c) = ios.captures(&line).or_else(|| android.captures(&line)) else {
            if let (true, Some(last)) = (open, lines.last_mut()) {
                last.body.push('\n');
                last.body.push_str(&line);
            }
            continue;
        };
        let n = |i: usize| {
            c.get(i)
                .and_then(|m| m.as_str().parse().ok())
                .unwrap_or(0u32)
        };
        // Notices such as "Alex joined" have no sender.
        let Some((author, body)) = c[8]
            .split_once(": ")
            .or_else(|| c[8].strip_suffix(':').map(|a| (a, "")))
        else {
            open = false;
            continue;
        };
        open = true;
        lines.push(Line {
            parts: [n(1), n(2), n(3)],
            time: [n(4), n(5), n(6)],
            half: c.get(7).map(|m| m.as_str().eq_ignore_ascii_case("p")),
            raw: line[..line.len() - c[8].len()].to_owned(),
            author: author.trim_start_matches("~ ").trim().to_owned(),
            body: body.to_owned(),
        });
    }
    if lines.is_empty() {
        return Err("format");
    }
    let year_first = lines[0].parts[0] > 31;
    let month_first = lines.iter().any(|l| l.parts[1] > 12)
        || (lines.iter().all(|l| l.parts[0] <= 12) && lines[0].half.is_some());
    let title = chat_name(file, archive);
    let senders: HashSet<_> = lines.iter().map(|l| l.author.as_str()).collect();
    let person = if senders.len() <= 2 && senders.contains(title.as_str()) {
        title.clone()
    } else {
        String::new()
    };
    let mut seen: HashMap<String, usize> = HashMap::new();
    for l in &lines {
        let [a, b, c] = l.parts;
        let (y, m, d) = if year_first {
            (a, b, c)
        } else if month_first {
            (c, a, b)
        } else {
            (c, b, a)
        };
        let y = if y < 100 { y + 2000 } else { y };
        let hour = match l.half {
            Some(pm) => l.time[0] % 12 + if pm { 12 } else { 0 },
            None => l.time[0],
        };
        let local = format!(
            "{y:04}-{m:02}-{d:02} {hour:02}:{:02}:{:02}",
            l.time[1], l.time[2]
        );
        // The file holds phone time. Read it in the time zone of this computer.
        let utc: Option<String> = job
            .db
            .prepare_cached("SELECT strftime('%Y-%m-%dT%H:%M:%SZ', ?, 'utc')")
            .and_then(|mut s| s.query_row([&local], |r| r.get(0)))
            .map_err(|_| "database")?;
        let file = attached
            .captures(&l.body)
            .and_then(|c| c.get(1).or(c.get(2)))
            .map(|m| m.as_str().to_owned());
        let key = mark(&[&title, &l.raw, &l.author, &l.body]);
        let nth = seen.entry(key.clone()).or_default();
        *nth += 1;
        job.keep(
            &format!("{key}:{nth}"),
            &Value::from(utc),
            Entry {
                source: "WhatsApp".into(),
                thread: title.clone(),
                title: title.clone(),
                author: l.author.clone(),
                person: person.clone(),
                body: if file.is_some() {
                    String::new()
                } else {
                    l.body.trim_end().to_owned()
                },
                attachments: file.unwrap_or_default(),
                ..Default::default()
            },
        )?;
    }
    Ok(())
}
