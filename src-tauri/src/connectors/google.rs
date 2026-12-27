//! Google Takeout: YouTube watch history and the Gemini part of My Activity.
use super::*;
const WATCHED: [&str; 6] = [
    "Watched ",
    "Vous avez regardé ",
    "Has visto ",
    "Hai guardato ",
    "Listened to ",
    "Vous avez écouté ",
];
const PROMPTED: [&str; 4] = [
    "Prompted ",
    "Vous avez envoyé la requête ",
    "A envoyé la requête ",
    "Said ",
];
fn strip<'a>(s: &'a str, prefixes: &[&str]) -> &'a str {
    prefixes
        .iter()
        .find_map(|p| s.strip_prefix(p))
        .unwrap_or(s)
        .trim()
}
fn plain(html: &str) -> String {
    let mut out = String::new();
    let mut tag: Option<String> = None;
    for c in html.chars() {
        match (&mut tag, c) {
            (None, '<') => tag = Some(String::new()),
            (None, c) => out.push(c),
            (Some(name), '>') => {
                let name = name.trim_start_matches('/').to_ascii_lowercase();
                if ["p", "br", "li", "h1", "h2", "h3", "pre", "tr", "div"]
                    .contains(&name.split([' ', '/']).next().unwrap_or(""))
                    && !out.ends_with('\n')
                {
                    out.push('\n')
                }
                tag = None
            }
            (Some(name), c) => name.push(c),
        }
    }
    for (a, b) in [
        ("&lt;", "<"),
        ("&gt;", ">"),
        ("&quot;", "\""),
        ("&#39;", "'"),
        ("&nbsp;", " "),
        ("&amp;", "&"),
    ] {
        out = out.replace(a, b)
    }
    out.trim().to_owned()
}
pub(super) fn parse(v: Value, job: &mut Import) -> Result<()> {
    let header = field(&v, &["header"]);
    let raw = field(&v, &["title"]);
    let time = field(&v, &["time"]);
    if header.starts_with("Gemini") || header.starts_with("Bard") {
        let prompt = strip(&raw, &PROMPTED).to_owned();
        // Activity records are independent. There is no conversation identifier.
        let thread = mark(&[&time, &raw]);
        let title: String = prompt.chars().take(90).collect();
        for (author, body) in [
            ("user", prompt),
            (
                "assistant",
                plain(&list(&v["safeHtmlItem"], |i| field(i, &["html"]))),
            ),
        ] {
            if !body.is_empty() {
                job.keep(
                    &format!("{thread}:{author}"),
                    &v["time"],
                    Entry {
                        source: "Gemini".into(),
                        thread: thread.clone(),
                        title: title.clone(),
                        author: author.into(),
                        body,
                        ..Default::default()
                    },
                )?;
            }
        }
        return Ok(());
    }
    let url = field(&v, &["titleUrl"]);
    let watched = url.contains("/watch?") || url.contains("/shorts/");
    if !header.starts_with("YouTube") || !watched {
        job.progress.skipped += 1;
        return Ok(());
    }
    let title = strip(&raw, &WATCHED)
        .trim_end_matches(" regardé")
        .to_owned();
    let author = field(&v["subtitles"][0], &["name"]);
    job.keep(
        &mark(&[&time, &url]),
        &v["time"],
        Entry {
            source: "YouTube".into(),
            kind: "watch".into(),
            thread: if author.is_empty() {
                "YouTube".into()
            } else {
                author.clone()
            },
            title,
            author,
            body: url,
            ..Default::default()
        },
    )
}
