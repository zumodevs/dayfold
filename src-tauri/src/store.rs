use rusqlite::{ffi, params, Connection, Row};
use serde::{Deserialize, Serialize};
use std::path::Path;
pub type Result<T> = std::result::Result<T, &'static str>;
pub trait Checked<T> {
    fn db(self) -> Result<T>;
}
impl<T> Checked<T> for rusqlite::Result<T> {
    fn db(self) -> Result<T> {
        self.map_err(|_| "database")
    }
}
pub fn open(path: &Path, key: &str) -> Result<Connection> {
    if key.chars().count() < 12 || key.len() > 1024 {
        return Err("key");
    }
    let db = Connection::open(path).db()?;
    // SQLCipher copies the bytes during this call. No SQL string contains the passphrase.
    let rc = unsafe { ffi::sqlite3_key(db.handle(), key.as_ptr().cast(), key.len() as i32) };
    if rc != ffi::SQLITE_OK {
        return Err("key");
    }
    let _: String = db
        .query_row("PRAGMA cipher_version", [], |row| row.get(0))
        .db()?;
    db.execute_batch(
        "PRAGMA temp_store=MEMORY; PRAGMA secure_delete=ON; PRAGMA journal_mode=DELETE;
 SELECT count(*) FROM sqlite_master;",
    )
    .map_err(|_| "key")?;
    db.execute_batch("BEGIN;
 CREATE TABLE IF NOT EXISTS events(
 id INTEGER PRIMARY KEY, source TEXT NOT NULL, uid TEXT NOT NULL, thread TEXT NOT NULL,
 title TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, attachments TEXT NOT NULL,
 date TEXT NOT NULL, ms INTEGER, UNIQUE(source,uid));
 CREATE INDEX IF NOT EXISTS chronological ON events(date DESC,id DESC);
 CREATE INDEX IF NOT EXISTS context ON events(source,thread,date DESC,id DESC);
 CREATE VIRTUAL TABLE IF NOT EXISTS words USING fts5(title,author,body,attachments,date,tokenize='unicode61 remove_diacritics 2');
 INSERT INTO words(words,rank) VALUES('secure-delete',1);
 CREATE TRIGGER IF NOT EXISTS add_words AFTER INSERT ON events BEGIN
 INSERT INTO words(rowid,title,author,body,attachments,date) VALUES(new.id,new.title,new.author,new.body,new.attachments,new.date); END;
 CREATE TRIGGER IF NOT EXISTS remove_words AFTER DELETE ON events BEGIN
 DELETE FROM words WHERE rowid=old.id; END;
 COMMIT;").db()?;
    // Version 1 adds the type of record and the other person in a direct chat.
    let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0)).db()?;
    if version < 1 {
        db.execute_batch(
            "BEGIN;
 ALTER TABLE events ADD COLUMN kind TEXT NOT NULL DEFAULT 'message';
 ALTER TABLE events ADD COLUMN person TEXT NOT NULL DEFAULT '';
 UPDATE events SET kind='play' WHERE source='Spotify';
 UPDATE events SET person=author WHERE source='Discord';
 CREATE INDEX people ON events(person,date) WHERE person<>'';
 PRAGMA user_version=1;
 COMMIT;",
        )
        .db()?;
    }
    // Version 2 remembers which files were imported.
    if version < 2 {
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS imports(mark TEXT PRIMARY KEY); PRAGMA user_version=2;",
        )
        .db()?;
    }
    Ok(db)
}
pub fn imported(db: &Connection, mark: &str) -> Result<bool> {
    db.query_row("SELECT count(*) FROM imports WHERE mark=?", [mark], |r| {
        r.get(0)
    })
    .db()
}
pub fn remember(db: &Connection, mark: &str) -> Result<()> {
    db.execute("INSERT OR IGNORE INTO imports VALUES(?)", [mark])
        .db()?;
    Ok(())
}
/// Delete one platform. The list of files is cleared too, so they can be imported again.
pub fn erase(db: &mut Connection, source: &str) -> Result<()> {
    let tx = db.transaction().db()?;
    tx.execute("DELETE FROM events WHERE source=?", [source])
        .db()?;
    tx.execute("DELETE FROM imports", []).db()?;
    tx.commit().db()
}
#[derive(Default, Serialize, Debug)]
pub struct Entry {
    pub id: i64,
    pub source: String,
    pub thread: String,
    pub title: String,
    pub author: String,
    pub body: String,
    pub attachments: String,
    pub date: String,
    pub ms: Option<i64>,
    /// message, play, watch or post. Empty means message.
    pub kind: String,
    /// The other person in a direct chat. Empty for groups and other records.
    pub person: String,
}
impl Entry {
    fn read(row: &Row) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            source: row.get(1)?,
            thread: row.get(3)?,
            title: row.get(4)?,
            author: row.get(5)?,
            body: row.get(6)?,
            attachments: row.get(7)?,
            date: row.get(8)?,
            ms: row.get(9)?,
            kind: row.get(10)?,
            person: row.get(11)?,
        })
    }
    pub fn save(&self, db: &Connection, uid: &str) -> Result<usize> {
        if self.body.len() > 2_000_000
            || self.attachments.len() > 65536
            || self.title.len() > 8192
            || self.author.len() > 8192
            || self.person.len() > 8192
            || uid.len() > 65536
            || self.thread.is_empty()
            || self.thread.len() > 8192
            || uid.is_empty()
        {
            return Err("limit");
        }
        db.prepare_cached(
            "INSERT INTO events(source,uid,thread,title,author,body,attachments,date,ms,kind,person)
 VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(source,uid) DO NOTHING",
        )
        .db()?
        .execute(params![
            self.source,
            uid,
            self.thread,
            self.title,
            self.author,
            self.body,
            self.attachments,
            self.date,
            self.ms,
            if self.kind.is_empty() { "message" } else { &self.kind },
            self.person
        ])
        .db()
    }
}
#[derive(Default, Deserialize)]
#[serde(default)]
pub struct Query {
    pub q: String,
    pub from: String,
    pub to: String,
    pub source: String,
    pub kind: String,
    pub thread: String,
    pub person: String,
    pub page: u32,
}
#[derive(Serialize)]
pub struct Page {
    pub rows: Vec<Entry>,
    pub page: u32,
    pub more: bool,
}
/// Build the WHERE clause and its values. None means that nothing can match.
fn filter(q: &Query) -> Result<Option<(String, Vec<String>)>> {
    let mut filters = Vec::new();
    let mut args = Vec::<String>::new();
    if !q.q.trim().is_empty() {
        if q.q.len() > 1024 {
            return Err("limit");
        }
        let tokens =
            q.q.split(|c: char| !c.is_alphanumeric())
                .filter(|s| !s.is_empty())
                .map(|s| format!("\"{s}\"*"))
                .collect::<Vec<_>>();
        if tokens.is_empty() {
            return Ok(None);
        }
        filters.push("id IN (SELECT rowid FROM words WHERE words MATCH ?)");
        args.push(tokens.join(" AND "));
    }
    for (field, val) in [
        ("source = ?", &q.source),
        ("thread = ?", &q.thread),
        ("person = ?", &q.person),
        ("date >= ?", &q.from),
    ] {
        if !val.is_empty() {
            filters.push(field);
            args.push(val.clone());
        }
    }
    if !q.to.is_empty() {
        filters.push("date < ?");
        args.push(format!("{}~", q.to));
    }
    match q.kind.as_str() {
        "link" => filters.push("(body LIKE '%http://%' OR body LIKE '%https://%' OR attachments LIKE '%https://%' OR attachments LIKE '%http://%')"),
        "file" => filters.push("attachments <> ''"),
        "play" | "message" | "watch" | "post" => {
            filters.push("kind = ?");
            args.push(q.kind.clone());
        }
        _ => (),
    }
    Ok(Some((
        if filters.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", filters.join(" AND "))
        },
        args,
    )))
}
pub fn search(db: &Connection, q: Query, anchor: i64) -> Result<Page> {
    const SIZE: u32 = 30;
    let Some((clause, args)) = filter(&q)? else {
        return Ok(Page {
            page: 0,
            more: false,
            rows: vec![],
        });
    };
    let page = if anchor > 0 {
        db.query_row("SELECT count(*) FROM events WHERE source=?1 AND thread=?2 AND (date,id) > (SELECT date,id FROM events WHERE id=?3)",params![q.source,q.thread,anchor],|r|r.get::<_,u32>(0)).db()?/SIZE
    } else {
        q.page
    };
    let sql = format!(
        "SELECT * FROM events {clause} ORDER BY date DESC,id DESC LIMIT 31 OFFSET {}",
        u64::from(page) * 30
    );
    let mut rows = collect(db, &sql, rusqlite::params_from_iter(args), Entry::read)?;
    let more = rows.len() > 30;
    rows.truncate(30);
    Ok(Page { rows, page, more })
}
fn collect<T>(
    db: &Connection,
    sql: &str,
    args: impl rusqlite::Params,
    read: impl FnMut(&Row) -> rusqlite::Result<T>,
) -> Result<Vec<T>> {
    db.prepare(sql)
        .db()?
        .query_map(args, read)
        .db()?
        .collect::<rusqlite::Result<Vec<_>>>()
        .db()
}
/// Write every matching record as CSV, oldest first. Returns the number of rows.
pub fn export(db: &Connection, q: Query, out: impl std::io::Write) -> Result<usize> {
    let mut csv = csv::Writer::from_writer(out);
    csv.write_record([
        "date_utc",
        "platform",
        "type",
        "conversation",
        "author",
        "text",
        "attachments",
        "duration_ms",
    ])
    .map_err(|_| "file")?;
    let Some((clause, args)) = filter(&q)? else {
        return Err("empty");
    };
    // Spreadsheets run cells that begin with these characters as formulas.
    let safe = |s: String| {
        if s.starts_with(['=', '+', '-', '@', '\t', '\r']) {
            format!("'{s}")
        } else {
            s
        }
    };
    let mut stmt = db
        .prepare(&format!("SELECT * FROM events {clause} ORDER BY date,id"))
        .db()?;
    let mut rows = stmt.query(rusqlite::params_from_iter(args)).db()?;
    let mut n = 0;
    while let Some(row) = rows.next().db()? {
        let e = Entry::read(row).db()?;
        let ms = e.ms.map(|n| n.to_string()).unwrap_or_default();
        csv.write_record([
            e.date,
            e.source,
            e.kind,
            safe(e.title),
            safe(e.author),
            safe(e.body),
            safe(e.attachments),
            ms,
        ])
        .map_err(|_| "file")?;
        n += 1;
    }
    csv.flush().map_err(|_| "file")?;
    if n == 0 {
        return Err("empty");
    }
    Ok(n)
}
#[derive(Serialize)]
struct Day {
    day: String,
    source: String,
    kind: String,
    n: i64,
    ms: Option<i64>,
    threads: i64,
}
#[derive(Serialize)]
struct Rank {
    name: String,
    n: i64,
}
#[derive(Serialize)]
pub struct Summary {
    years: Vec<String>,
    days: Vec<Day>,
    /// Weekday from Sunday, hour, count. Local time of this computer.
    hours: Vec<(i64, i64, i64)>,
    pub threads: i64,
    artists: Vec<Rank>,
    channels: Vec<Rank>,
    pub first: Option<Entry>,
}
pub fn summary(db: &Connection, year: String) -> Result<Summary> {
    use rusqlite::OptionalExtension;
    let years = collect(
        db,
        "SELECT DISTINCT substr(date,1,4) FROM events ORDER BY 1 DESC",
        [],
        |r| r.get(0),
    )?;
    let end = format!("{year}~");
    let days = collect(
        db,
        "SELECT substr(date,1,10), source, kind, count(*),
            CASE WHEN count(ms)=count(*) THEN sum(ms) END,
            count(DISTINCT CASE WHEN kind='message' AND thread NOT LIKE 'loose-%' THEN thread END)
         FROM events WHERE date>=? AND date<? GROUP BY 1,2,3 ORDER BY 1",
        params![year, end],
        |r| {
            Ok(Day {
                day: r.get(0)?,
                source: r.get(1)?,
                kind: r.get(2)?,
                n: r.get(3)?,
                ms: r.get(4)?,
                threads: r.get(5)?,
            })
        },
    )?;
    let hours = collect(
        db,
        "SELECT CAST(strftime('%w',date,'localtime') AS INTEGER),
            CAST(strftime('%H',date,'localtime') AS INTEGER), count(*)
         FROM events WHERE date>=? AND date<? GROUP BY 1,2",
        params![year, end],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )?;
    // A conversation can span days, so daily totals cannot be summed.
    let threads = db
        .query_row(
            "SELECT count(*) FROM (SELECT DISTINCT source,thread FROM events
          WHERE date>=? AND date<? AND kind='message' AND thread NOT LIKE 'loose-%')",
            params![year, end],
            |r| r.get(0),
        )
        .db()?;
    let rank = |kind: &str| {
        collect(
            db,
            "SELECT author,count(*) FROM events
         WHERE kind=? AND date>=? AND date<? AND author!=''
         GROUP BY author ORDER BY 2 DESC,1 LIMIT 5",
            params![kind, year, end],
            |r| {
                Ok(Rank {
                    name: r.get(0)?,
                    n: r.get(1)?,
                })
            },
        )
    };
    let first = db
        .query_row(
            "SELECT * FROM events WHERE date>=? AND date<? ORDER BY date,id LIMIT 1",
            params![year, end],
            Entry::read,
        )
        .optional()
        .db()?;
    Ok(Summary {
        years,
        days,
        hours,
        threads,
        artists: rank("play")?,
        channels: rank("watch")?,
        first,
    })
}
#[derive(Serialize)]
pub struct Person {
    pub name: String,
    pub n: i64,
    /// Records written by the other person.
    pub theirs: i64,
    pub first: String,
    pub last: String,
    pub sources: Vec<String>,
    pub months: Vec<(String, i64)>,
}
/// Direct chats grouped by exact name. The same name on two platforms counts as one person.
pub fn people(db: &Connection) -> Result<Vec<Person>> {
    let mut list = collect(
        db,
        "SELECT person, count(*), sum(author=person AND source<>'Discord'), min(date), max(date),
            group_concat(DISTINCT source)
         FROM events WHERE person<>'' GROUP BY person ORDER BY 2 DESC, 1 LIMIT 300",
        [],
        |r| {
            Ok(Person {
                name: r.get(0)?,
                n: r.get(1)?,
                theirs: r.get(2)?,
                first: r.get(3)?,
                last: r.get(4)?,
                sources: r
                    .get::<_, String>(5)?
                    .split(',')
                    .map(str::to_owned)
                    .collect(),
                months: vec![],
            })
        },
    )?;
    let mut stmt = db
        .prepare("SELECT substr(date,1,7), count(*) FROM events WHERE person=? AND person<>'' GROUP BY 1 ORDER BY 1")
        .db()?;
    for p in &mut list {
        p.months = stmt
            .query_map([&p.name], |r| Ok((r.get(0)?, r.get(1)?)))
            .db()?
            .collect::<rusqlite::Result<_>>()
            .db()?;
    }
    Ok(list)
}
#[derive(Serialize)]
pub struct Finding {
    pub kind: &'static str,
    /// Masked. The full value stays in the entry.
    pub hint: String,
    pub entry: Entry,
}
fn luhn(digits: &str) -> bool {
    let sum: u32 = digits
        .bytes()
        .rev()
        .enumerate()
        .map(|(i, b)| {
            let d = u32::from(b - b'0') * if i % 2 == 1 { 2 } else { 1 };
            if d > 9 {
                d - 9
            } else {
                d
            }
        })
        .sum();
    sum % 10 == 0 && digits.bytes().any(|b| b != digits.as_bytes()[0])
}
fn iban(s: &str) -> bool {
    let s = s.as_bytes();
    if !(15..=34).contains(&s.len()) {
        return false;
    }
    s[4..].iter().chain(&s[..4]).fold(0u32, |m, b| {
        if b.is_ascii_digit() {
            (m * 10 + u32::from(b - b'0')) % 97
        } else {
            (m * 100 + u32::from(b - b'A') + 10) % 97
        }
    }) == 1
}
/// Look for secrets left in messages. Everything runs on this computer.
pub fn scan(db: &Connection) -> Result<Vec<Finding>> {
    use regex::Regex;
    let re = |s: &str| Regex::new(s).unwrap();
    let card = re(r"\b\d(?:[ -]?\d){12,18}\b");
    let bank = re(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b");
    let pass = re(
        r"(?i)\b(?:mot de passe|mdp|password|passwd|passcode|pwd|code pin|pin code|digicode)\b[^\S\n]*(?:is|est|c'est|:|=)+[^\S\n]*(\S{4,64})",
    );
    let key = re(
        r"\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35}|xox[abpr]-[A-Za-z0-9-]{10,})|-----BEGIN [A-Z ]*PRIVATE KEY-----",
    );
    let mask = |s: &str| {
        let c: Vec<char> = s.chars().collect();
        let keep = if c.len() > 11 { 4 } else { 1 };
        format!("•••• {}", c[c.len() - keep..].iter().collect::<String>())
    };
    let mut out = vec![];
    let mut stmt = db
        .prepare("SELECT * FROM events WHERE kind IN ('message','post') AND body<>'' ORDER BY date DESC,id DESC")
        .db()?;
    let mut rows = stmt.query([]).db()?;
    while let Some(row) = rows.next().db()? {
        let body = row.get_ref(6).db()?.as_str().map_err(|_| "database")?;
        let found = if let Some(m) = card.find_iter(body).find_map(|m| {
            let d: String = m.as_str().chars().filter(char::is_ascii_digit).collect();
            // Payment networks start with 2 to 6. This leaves out most identifiers.
            (d.len() <= 16 && ('2'..='6').contains(&d.chars().next()?) && luhn(&d)).then_some(d)
        }) {
            Some(("card", mask(&m)))
        } else if let Some(m) = bank.find_iter(body).find_map(|m| {
            let s = m.as_str().replace(' ', "");
            iban(&s).then_some(s)
        }) {
            Some(("iban", mask(&m)))
        } else if let Some(m) = key.find(body) {
            Some(("key", mask(m.as_str())))
        } else {
            pass.captures(body).map(|c| ("password", mask(&c[1])))
        };
        if let Some((kind, hint)) = found {
            out.push(Finding {
                kind,
                hint,
                entry: Entry::read(row).db()?,
            });
            if out.len() == 500 {
                break;
            }
        }
    }
    Ok(out)
}
