mod chatgpt;
mod claude;
mod discord;
pub mod find;
mod google;
mod meta;
mod netflix;
mod reddit;
mod snapchat;
mod spotify;
mod telegram;
mod tiktok;
mod whatsapp;
mod x;
use super::store::{Entry, Result};
use rusqlite::Connection;
use serde::Serialize;
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs::File,
    io::{BufReader, Read, Seek, SeekFrom},
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};
use time::{
    format_description::well_known::Rfc3339, macros::format_description, OffsetDateTime, UtcOffset,
};
use zip::ZipArchive;

const MIB: u64 = 1024 * 1024;
const MAX_MEMBER: u64 = 512 * MIB;
const MAX_TOTAL: u64 = 2 * 1024 * MIB;

#[derive(Default, Serialize, Clone, Debug)]
pub struct Progress {
    pub bytes: u64,
    pub total: u64,
    pub added: usize,
    pub duplicates: usize,
    pub skipped: usize,
    /// New records by platform.
    pub counts: BTreeMap<String, usize>,
    /// Dates of the oldest and newest new records.
    pub first: String,
    pub last: String,
}
struct Import<'a> {
    db: &'a Connection,
    progress: Progress,
    rows: usize,
    cancel: &'a AtomicBool,
    notify: &'a dyn Fn(Progress),
}
impl Import<'_> {
    fn check(&self) -> Result<()> {
        if self.cancel.load(Ordering::Relaxed) {
            Err("cancelled")
        } else {
            Ok(())
        }
    }
    fn save(&mut self, uid: &str, row: Entry) -> Result<()> {
        self.check()?;
        self.rows += 1;
        if self.rows % 2000 == 0 {
            (self.notify)(self.progress.clone())
        }
        if row.save(self.db, uid)? == 1 {
            let p = &mut self.progress;
            p.added += 1;
            if let Some(n) = p.counts.get_mut(&row.source) {
                *n += 1
            } else {
                p.counts.insert(row.source, 1);
            }
            if p.first.is_empty() || row.date < p.first {
                p.first.clone_from(&row.date)
            }
            if row.date > p.last {
                p.last = row.date
            }
        } else {
            self.progress.duplicates += 1
        }
        Ok(())
    }
    /// Save a record, or count it as skipped when it is empty or has no usable date.
    fn keep(&mut self, uid: &str, stamp: &Value, mut row: Entry) -> Result<()> {
        match date(stamp) {
            Ok(date)
                if !(row.body.is_empty() && row.attachments.is_empty() && row.title.is_empty()) =>
            {
                row.date = date;
                self.save(uid, row)
            }
            _ => {
                self.progress.skipped += 1;
                Ok(())
            }
        }
    }
}
fn field(v: &Value, keys: &[&str]) -> String {
    keys.iter()
        .find_map(|k| match &v[*k] {
            Value::String(s) if !s.is_empty() => Some(s.clone()),
            Value::Number(n) => Some(n.to_string()),
            _ => None,
        })
        .unwrap_or_default()
}
fn list(v: &Value, f: impl Fn(&Value) -> String) -> String {
    v.as_array()
        .into_iter()
        .flatten()
        .map(f)
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}
/// Stable identity for formats without one. 128-bit FNV-1a over length-prefixed parts.
fn mark(parts: &[&str]) -> String {
    let mut h = 0x6c62272e07bb014262b821756295c58d_u128;
    for p in parts {
        for b in (p.len() as u64).to_le_bytes().iter().chain(p.as_bytes()) {
            h = (h ^ u128::from(*b)).wrapping_mul(0x0000000001000000000000000000013b);
        }
    }
    format!("{h:032x}")
}
fn date(v: &Value) -> Result<String> {
    let ts = if let Some(sec) = v.as_f64() {
        OffsetDateTime::from_unix_timestamp_nanos((sec * 1_000_000_000.) as i128)
            .map_err(|_| "format")?
    } else {
        let s = v.as_str().ok_or("format")?.trim();
        if let Ok(ts) = OffsetDateTime::parse(
            s,
            format_description!("[weekday repr:short] [month repr:short] [day] [hour]:[minute]:[second] [offset_hour sign:mandatory][offset_minute] [year]"),
        ) {
            return date(&Value::from(ts.unix_timestamp()));
        }
        let mut s = s.trim_end_matches(" UTC").to_owned();
        if s.len() == 16 {
            s.push_str(":00")
        }
        if s.as_bytes().get(10) == Some(&b' ') {
            s.replace_range(10..11, "T")
        }
        if !s.ends_with(['Z', 'z']) && !s.get(19..).is_some_and(|tail| tail.contains(['+', '-'])) {
            s.push('Z')
        }
        OffsetDateTime::parse(&s, &Rfc3339)
            .map_err(|_| "format")?
            .to_offset(UtcOffset::UTC)
    };
    if ts.unix_timestamp() < 0
        || ts.unix_timestamp() > OffsetDateTime::now_utc().unix_timestamp() + 86400
    {
        return Err("format");
    }
    ts.format(format_description!(
        "[year]-[month]-[day]T[hour]:[minute]:[second].[subsecond digits:3]Z"
    ))
    .map_err(|_| "format")
}
#[derive(Clone, Copy)]
enum Format {
    Discord(bool),
    /// ChatGPT and Claude use the same file name. Each object tells them apart.
    Chat,
    Spotify,
    Meta(&'static str),
    Whatsapp,
    Telegram,
    Snapchat,
    Tiktok,
    Google,
    Reddit,
    Netflix,
    X,
}
fn detect(name: &str, archive: &str) -> Option<Format> {
    let mut file = name.rsplit('/').next()?.to_lowercase();
    // Browsers add a counter to repeated downloads: result (1).json
    if let Some((stem, ext)) = file.rsplit_once('.') {
        if let Some((base, n)) = stem.strip_suffix(')').and_then(|s| s.rsplit_once('(')) {
            if !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) {
                file = format!("{}.{ext}", base.trim_end())
            }
        }
    }
    let numbered = |s: &str, stem: &str, ext: &str| {
        s.strip_prefix(stem)
            .and_then(|s| s.strip_suffix(ext))
            .is_some_and(|n| {
                n.trim_start_matches("-part")
                    .bytes()
                    .all(|b| b.is_ascii_digit())
            })
    };
    match file.as_str() {
        "messages.json" => Some(Format::Discord(false)),
        "messages.csv" => Some(Format::Discord(true)),
        s if s.ends_with(".json")
            && (s == "conversations.json"
                || s.starts_with("conversations-")
                || s.starts_with("conversations_")) =>
        {
            Some(Format::Chat)
        }
        s if numbered(s, "message_", ".json") => Some(Format::Meta(
            if format!("{archive}/{name}")
                .to_lowercase()
                .contains("instagram")
            {
                "Instagram"
            } else {
                "Messenger"
            },
        )),
        s if s == "_chat.txt" || (s.ends_with(".txt") && s.contains("whatsapp")) => {
            Some(Format::Whatsapp)
        }
        "result.json" => Some(Format::Telegram),
        "chat_history.json" => Some(Format::Snapchat),
        "user_data_tiktok.json" | "user_data.json" => Some(Format::Tiktok),
        s if tiktok::is_text(s) => Some(Format::Tiktok),
        "watch-history.json" | "myactivity.json" => Some(Format::Google),
        s if s.starts_with("monactivit") && s.ends_with(".json") => Some(Format::Google),
        "comments.csv" | "posts.csv" | "chat_history.csv" | "messages_archive.csv" => {
            Some(Format::Reddit)
        }
        "viewingactivity.csv" => Some(Format::Netflix),
        s if [
            "tweet",
            "tweets",
            "direct-messages",
            "direct-messages-group",
        ]
        .iter()
        .any(|stem| numbered(s, stem, ".js")) =>
        {
            Some(Format::X)
        }
        s if s.ends_with(".json")
            && (s.starts_with("streaminghistory")
                || s.starts_with("streaming_history_audio")
                || s.starts_with("endsong")) =>
        {
            Some(Format::Spotify)
        }
        _ => None,
    }
}
// Frame one top-level object at a time, then let serde validate the entire object.
// A malformed array, bad CRC or cancellation aborts the transaction.
fn objects(
    input: impl Read,
    job: &mut Import,
    mut parse: impl FnMut(Value, &mut Import) -> Result<()>,
) -> Result<()> {
    let mut buf = Vec::new();
    let (mut depth, mut quoted, mut escape, mut state) = (0u32, false, false, 0);
    for b in BufReader::with_capacity(65536, input).bytes() {
        let b = b.map_err(|_| "archive")?;
        job.progress.bytes += 1;
        if job.progress.bytes % 65536 == 0 {
            job.check()?;
            if job.progress.bytes % 524288 == 0 {
                (job.notify)(job.progress.clone())
            }
        }
        if depth == 0 {
            if b.is_ascii_whitespace() {
                continue;
            }
            match (state, b) {
                (0, b'[') => state = 1,
                (1 | 3, b'{') => {
                    depth = 1;
                    buf.push(b)
                }
                (2, b',') => state = 3,
                (1 | 2, b']') => state = 4,
                _ => return Err("format"),
            }
            continue;
        }
        if buf.len() >= 12 * 1024 * 1024 {
            return Err("limit");
        }
        buf.push(b);
        if quoted {
            if escape {
                escape = false
            } else if b == b'\\' {
                escape = true
            } else if b == b'"' {
                quoted = false
            }
        } else {
            match b {
                b'"' => quoted = true,
                b'{' | b'[' => depth += 1,
                b'}' | b']' => depth -= 1,
                _ => (),
            }
        }
        if depth > 96 {
            return Err("limit");
        }
        if depth == 0 {
            let value = serde_json::from_slice(&buf).map_err(|_| "format")?;
            parse(value, job)?;
            buf.clear();
            state = 2;
        }
    }
    if state != 4 {
        return Err("format");
    }
    Ok(())
}
/// Read one bounded member into memory. Used by formats that are a single document.
fn load(mut input: impl Read, limit: u64, size: u64, job: &mut Import) -> Result<Vec<u8>> {
    if size > limit {
        return Err("limit");
    }
    let mut out = Vec::new();
    let mut buf = vec![0; 1 << 18];
    loop {
        job.check()?;
        let n = input.read(&mut buf).map_err(|_| "archive")?;
        if n == 0 {
            return Ok(out);
        }
        out.extend_from_slice(&buf[..n]);
        job.progress.bytes += n as u64;
        (job.notify)(job.progress.clone());
    }
}
struct Row<'a>(&'a csv::StringRecord, &'a csv::StringRecord);
impl Row<'_> {
    fn has(&self, key: &str) -> bool {
        self.0.iter().any(|k| k == key)
    }
    fn get(&self, key: &str) -> &str {
        self.0
            .iter()
            .position(|k| k == key)
            .and_then(|i| self.1.get(i))
            .unwrap_or_default()
    }
    fn first(&self, keys: &[&str]) -> &str {
        keys.iter()
            .map(|k| self.get(k))
            .find(|s| !s.is_empty())
            .unwrap_or_default()
    }
}
fn table(
    bytes: &[u8],
    job: &mut Import,
    parse: impl Fn(&Row, &mut Import) -> Result<()>,
) -> Result<()> {
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
    let mut reader = csv::Reader::from_reader(bytes);
    let keys = reader.headers().map_err(|_| "format")?.clone();
    for row in reader.records() {
        parse(&Row(&keys, &row.map_err(|_| "format")?), job)?;
    }
    Ok(())
}
fn process(
    reader: impl Read,
    name: &str,
    archive: &str,
    kind: Format,
    meta: Value,
    job: &mut Import,
    size: u64,
) -> Result<()> {
    let start = job.progress.bytes;
    if matches!(kind, Format::Discord(true)) && size > 64 * MIB {
        return Err("limit");
    }
    let reader = reader.take(size + 1);
    match kind {
        Format::Discord(csv) => discord::read(reader, csv, meta, job)?,
        Format::Chat => objects(reader, job, |v, job| {
            if v["chat_messages"].is_array() {
                claude::parse(v, job)
            } else {
                chatgpt::parse(v, job)
            }
        })?,
        Format::Google => objects(reader, job, google::parse)?,
        Format::Meta(source) => {
            let b = load(reader, 64 * MIB, size, job)?;
            meta::parse(json(&b)?, source, job)?
        }
        Format::Snapchat => {
            let b = load(reader, 64 * MIB, size, job)?;
            snapchat::parse(json(&b)?, job)?
        }
        Format::Tiktok => {
            let b = load(reader, 256 * MIB, size, job)?;
            if name.to_ascii_lowercase().ends_with(".txt") {
                tiktok::text(name, &String::from_utf8_lossy(&b), job)?
            } else {
                tiktok::read(&json(&b)?, job)?
            }
        }
        Format::Telegram => telegram::parse(&load(reader, 256 * MIB, size, job)?, job)?,
        Format::X => x::parse(&load(reader, 64 * MIB, size, job)?, job)?,
        Format::Whatsapp => {
            whatsapp::parse(&load(reader, 64 * MIB, size, job)?, name, archive, job)?
        }
        Format::Reddit => table(&load(reader, 64 * MIB, size, job)?, job, reddit::parse)?,
        Format::Netflix => table(&load(reader, 64 * MIB, size, job)?, job, netflix::parse)?,
        Format::Spotify => objects(reader, job, spotify::parse)?,
    }
    if job.progress.bytes - start != size {
        return Err("archive");
    }
    Ok(())
}
fn json(bytes: &[u8]) -> Result<Value> {
    serde_json::from_slice(bytes).map_err(|_| "format")
}
// Bound the directory before the ZIP library allocates entry metadata.
// This release accepts ordinary single-disk archives, including data descriptors.
fn directory<R: Read + Seek>(input: &mut R) -> Result<usize> {
    let len = input.seek(SeekFrom::End(0)).map_err(|_| "archive")?;
    let n = len.min(65535 + 22 + 20) as usize;
    let mut tail = vec![0; n];
    input
        .seek(SeekFrom::End(-(n as i64)))
        .map_err(|_| "archive")?;
    input.read_exact(&mut tail).map_err(|_| "archive")?;
    let pos = tail
        .windows(4)
        .rposition(|w| w == b"PK\x05\x06")
        .ok_or("archive")?;
    let end = &tail[pos..];
    if end.len() < 22 || end.len() != 22 + u16::from_le_bytes([end[20], end[21]]) as usize {
        return Err("archive");
    }
    let count = u16::from_le_bytes([end[10], end[11]]) as usize;
    let bytes = u32::from_le_bytes(end[12..16].try_into().unwrap()) as u64;
    if count > 25_000
        || bytes > 32 * MIB
        || (pos >= 20 && &tail[pos - 20..pos - 16] == b"PK\x06\x07")
    {
        return Err("limit");
    }
    if bytes < (count * 46) as u64 || end[4..8] != [0; 4] || end[8..10] != end[10..12] {
        return Err("archive");
    }
    Ok(count)
}
fn unpack<R: Read + Seek>(mut input: R, archive: &str, job: &mut Import) -> Result<()> {
    let count = directory(&mut input)?;
    let mut zip = ZipArchive::new(input).map_err(|_| "archive")?;
    if zip.len() != count {
        return Err("archive");
    }
    let mut total = 0u64;
    let mut indexes = std::collections::HashMap::new();
    let mut files = vec![];
    let mut ranges = vec![];
    let mut channels = std::collections::HashMap::new();
    for i in 0..zip.len() {
        job.check()?;
        let f = zip.by_index_raw(i).map_err(|_| "archive")?;
        let name = f.name().map_err(|_| "archive")?;
        if f.enclosed_name().is_none()
            || name.contains(['\\', ':', '\0'])
            || name.split('/').any(|p| p == "..")
            || f.is_symlink()
            || f.encrypted()
        {
            return Err("archive");
        }
        total = total.checked_add(f.size()).ok_or("limit")?;
        if total > MAX_TOTAL {
            return Err("limit");
        }
        if f.is_dir() {
            continue;
        }
        if f.size() > MAX_MEMBER
            || f.size() > f.compressed_size().saturating_mul(250).saturating_add(MIB)
        {
            return Err("limit");
        }
        if f.compressed_size() > 0 {
            let start = f.data_start().ok_or("archive")?;
            ranges.push((
                start,
                start.checked_add(f.compressed_size()).ok_or("archive")?,
            ));
        }
        let parent = name.rsplit_once('/').map_or("", |p| p.0).to_owned();
        if name
            .rsplit('/')
            .next()
            .unwrap_or("")
            .eq_ignore_ascii_case("channel.json")
        {
            channels.insert(parent.clone(), i);
        }
        if name.to_ascii_lowercase().ends_with("messages/index.json") && f.size() <= 4 * MIB {
            indexes.insert(parent.clone(), i);
        }
        if let Some(kind) = detect(&name, archive) {
            job.progress.total += f.size();
            files.push((i, kind, parent, f.size(), name.to_string()));
        }
    }
    ranges.sort_unstable();
    if ranges.windows(2).any(|p| p[0].1 > p[1].0) {
        return Err("archive");
    }
    let mut index_cache: Option<(String, Value)> = None;
    for (index, kind, parent, size, name) in files {
        job.check()?;
        let mut meta = Value::Null;
        if matches!(kind, Format::Discord(_)) {
            if let Some(i) = channels.get(&parent) {
                let f = zip.by_index(*i).map_err(|_| "archive")?;
                if f.size() > MIB {
                    return Err("limit");
                }
                meta = serde_json::from_reader(f.take(MIB + 1)).map_err(|_| "format")?;
                if !meta.is_object() {
                    return Err("format");
                }
            }
            if field(&meta, &["id"]).is_empty() {
                let id = parent
                    .rsplit('/')
                    .next()
                    .unwrap_or("")
                    .trim_start_matches('c');
                if !id.is_empty() && id.bytes().all(|c| c.is_ascii_digit()) {
                    meta["id"] = Value::from(id)
                }
            }
            let id = field(&meta, &["id", "ID"]);
            if let Some((dir, _)) = parent.rsplit_once('/') {
                if let Some(i) = indexes.get(dir) {
                    if index_cache.as_ref().is_none_or(|(key, _)| key != dir) {
                        let f = zip.by_index(*i).map_err(|_| "archive")?;
                        let labels =
                            serde_json::from_reader(f.take(4 * MIB + 1)).map_err(|_| "format")?;
                        index_cache = Some((dir.into(), labels));
                    }
                    if !id.is_empty() && field(&meta, &["name"]).is_empty() {
                        if let Some(label) = index_cache.as_ref().and_then(|(_, m)| m[&id].as_str())
                        {
                            meta["name"] = Value::from(label);
                        }
                    }
                }
            }
        }
        process(
            zip.by_index(index).map_err(|_| "archive")?,
            &name,
            archive,
            kind,
            meta,
            job,
            size,
        )?;
        (job.notify)(job.progress.clone());
    }
    Ok(())
}
pub fn run(
    db: &mut Connection,
    path: &Path,
    cancel: &AtomicBool,
    notify: &dyn Fn(Progress),
) -> Result<Progress> {
    let file = File::open(path).map_err(|_| "file")?;
    let size = file.metadata().map_err(|_| "file")?.len();
    if size > MAX_TOTAL {
        return Err("limit");
    }
    let tx = db.transaction().map_err(|_| "database")?;
    let mut job = Import {
        db: &tx,
        progress: Progress::default(),
        rows: 0,
        cancel,
        notify,
    };
    let name = path.file_name().and_then(|v| v.to_str()).ok_or("file")?;
    if name.to_ascii_lowercase().ends_with(".zip") {
        unpack(file, name, &mut job)?
    } else {
        if size > MAX_MEMBER {
            return Err("limit");
        }
        job.progress.total = size;
        process(
            file,
            name,
            "",
            detect(name, "")
                .or_else(|| find::guess(path))
                .ok_or("format")?,
            Value::Null,
            &mut job,
            size,
        )?;
    }
    job.check()?;
    if job.progress.added + job.progress.duplicates == 0 {
        return Err("empty");
    }
    if job.progress.added > 0 {
        super::summary::prepare(&tx)?;
        job.check()?;
    }
    let result = job.progress;
    tx.commit().map_err(|_| "database")?;
    Ok(result)
}
