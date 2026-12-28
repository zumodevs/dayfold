//! Figures for the overview. They are computed in one pass over the records, then kept inside
//! the encrypted vault, so that opening a large archive does not read all of it again.
use super::store::{Checked, Entry, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Day {
    pub day: String,
    pub source: String,
    pub kind: String,
    pub n: i64,
    /// Listening time, when every record of the group has one.
    pub ms: Option<i64>,
    pub threads: i64,
}
#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Rank {
    pub name: String,
    pub n: i64,
}
#[derive(Serialize, Deserialize, Default, Debug)]
pub struct Summary {
    pub years: Vec<String>,
    pub days: Vec<Day>,
    /// Weekday from Sunday, hour, count. Local time of this computer.
    pub hours: Vec<(i64, i64, i64)>,
    pub threads: i64,
    pub artists: Vec<Rank>,
    pub channels: Vec<Rank>,
    pub first: Option<Entry>,
}
/// Changes with the records and with the time zone of the computer.
fn stamp(db: &Connection) -> Result<String> {
    db.query_row(
        "SELECT ifnull(max(id),0) || strftime(' %H','2025-01-01 12:00','localtime')
            || strftime(' %H:%M','2025-07-01 12:00','localtime') FROM events",
        [],
        |r| r.get(0),
    )
    .db()
}
/// Forget the figures. Every change to the records must call this in its transaction.
pub fn forget(db: &Connection) -> Result<()> {
    db.execute("DELETE FROM figures", []).db()?;
    Ok(())
}
/// Compute the figures of every year and keep them.
pub fn prepare(db: &Connection) -> Result<BTreeMap<String, Summary>> {
    let all = compute(db)?;
    let stamp = stamp(db)?;
    // A savepoint also works inside the transaction of an import.
    db.execute_batch("SAVEPOINT figures").db()?;
    let kept = forget(db).and_then(|_| {
        let mut add = db
            .prepare("INSERT INTO figures(year,stamp,body) VALUES(?,?,?)")
            .db()?;
        for (year, s) in &all {
            let body = serde_json::to_string(s).map_err(|_| "internal")?;
            add.execute(params![year, stamp, body]).db()?;
        }
        Ok(())
    });
    if kept.is_err() {
        db.execute_batch("ROLLBACK TO figures").db()?;
    }
    db.execute_batch("RELEASE figures").db()?;
    Ok(all)
}
pub fn summary(db: &Connection, year: String) -> Result<Summary> {
    let stamp = stamp(db)?;
    let load = |year: &str| -> Result<Option<Summary>> {
        let body: Option<String> = db
            .query_row(
                "SELECT body FROM figures WHERE year=? AND stamp=?",
                [year, &stamp],
                |r| r.get(0),
            )
            .optional()
            .db()?;
        Ok(body.and_then(|b| serde_json::from_str(&b).ok()))
    };
    if let Some(s) = load(&year)? {
        return Ok(s);
    }
    // A year without records has no figures of its own.
    if let Some(all) = load("")? {
        if !all.years.contains(&year) {
            return Ok(Summary {
                years: all.years,
                ..Default::default()
            });
        }
    }
    let mut all = prepare(db)?;
    let years = all.get("").map(|s| s.years.clone()).unwrap_or_default();
    Ok(all.remove(&year).unwrap_or(Summary {
        years,
        ..Default::default()
    }))
}
/// Small numbers in place of repeated text.
#[derive(Default)]
struct Names(HashMap<String, u32>, Vec<String>);
impl Names {
    fn id(&mut self, s: &str) -> u32 {
        if let Some(id) = self.0.get(s) {
            return *id;
        }
        let id = self.1.len() as u32;
        self.0.insert(s.into(), id);
        self.1.push(s.into());
        id
    }
}
#[derive(Default)]
struct Group {
    n: i64,
    ms: i64,
    timed: i64,
    threads: HashSet<u32>,
}
#[derive(Default)]
struct Year {
    hours: BTreeMap<(i64, i64), i64>,
    threads: HashSet<(u32, u32)>,
    ranks: HashMap<(u32, u32), i64>,
    first: Option<(String, i64)>,
}
fn compute(db: &Connection) -> Result<BTreeMap<String, Summary>> {
    let mut names = Names::default();
    let (message, play, watch) = (names.id("message"), names.id("play"), names.id("watch"));
    let mut days: BTreeMap<String, HashMap<(u32, u32), Group>> = BTreeMap::new();
    let mut years: BTreeMap<String, Year> = BTreeMap::new();
    years.entry(String::new()).or_default();
    // Time zones move by quarters of an hour at the finest.
    let mut clock: HashMap<String, (i64, i64)> = HashMap::new();
    let mut local = db
        .prepare(
            "SELECT CAST(strftime('%w',?1,'localtime') AS INTEGER),
                CAST(strftime('%H',?1,'localtime') AS INTEGER)",
        )
        .db()?;
    let mut stmt = db
        .prepare("SELECT id,date,source,kind,ms,thread,author FROM events")
        .db()?;
    let mut rows = stmt.query([]).db()?;
    while let Some(r) = rows.next().db()? {
        let text = |i: usize| {
            r.get_ref(i)
                .ok()
                .and_then(|v| v.as_str().ok())
                .ok_or("database")
        };
        let id: i64 = r.get(0).db()?;
        let date = text(1)?;
        let ms: Option<i64> = r.get(4).db()?;
        let (Some(day), Some(hour), Some(minute)) = (
            date.get(..10),
            date.get(..14),
            date.get(14..16).and_then(|m| m.parse::<u32>().ok()),
        ) else {
            return Err("database");
        };
        let (source, kind) = (names.id(text(2)?), names.id(text(3)?));
        let thread = text(5)?;
        let thread = (kind == message && !thread.starts_with("loose-")).then(|| names.id(thread));
        let author = text(6)?;
        let author =
            ((kind == play || kind == watch) && !author.is_empty()).then(|| names.id(author));
        let quarter = format!("{hour}{:02}:00Z", minute / 15 * 15);
        let slot = if let Some(s) = clock.get(&quarter) {
            *s
        } else {
            let s = local
                .query_row([&quarter], |r| Ok((r.get(0)?, r.get(1)?)))
                .db()?;
            clock.insert(quarter, s);
            s
        };
        if !days.contains_key(day) {
            days.insert(day.into(), HashMap::new());
        }
        let group = days
            .get_mut(day)
            .ok_or("internal")?
            .entry((source, kind))
            .or_default();
        group.n += 1;
        if let Some(ms) = ms {
            group.ms += ms;
            group.timed += 1;
        }
        group.threads.extend(thread);
        for name in ["", &day[..4]] {
            if !years.contains_key(name) {
                years.insert(name.into(), Year::default());
            }
            let y = years.get_mut(name).ok_or("internal")?;
            *y.hours.entry(slot).or_default() += 1;
            if let Some(t) = thread {
                y.threads.insert((source, t));
            }
            if let Some(a) = author {
                *y.ranks.entry((kind, a)).or_default() += 1;
            }
            if y.first
                .as_ref()
                .is_none_or(|(d, i)| (date, id) < (d.as_str(), *i))
            {
                y.first = Some((date.into(), id));
            }
        }
    }
    let list: Vec<String> = years
        .keys()
        .filter(|y| !y.is_empty())
        .rev()
        .cloned()
        .collect();
    let mut out = BTreeMap::new();
    for (year, y) in years {
        let rank = |kind: u32| {
            let mut all: Vec<_> = y
                .ranks
                .iter()
                .filter(|((k, _), _)| *k == kind)
                .map(|((_, a), n)| (std::cmp::Reverse(*n), names.1[*a as usize].as_str()))
                .collect();
            all.sort_unstable();
            all.into_iter()
                .take(5)
                .map(|(n, name)| Rank {
                    name: name.into(),
                    n: n.0,
                })
                .collect::<Vec<_>>()
        };
        let mut figures = vec![];
        for (day, groups) in days.iter().filter(|(d, _)| d.starts_with(&year)) {
            let start = figures.len();
            figures.extend(groups.iter().map(|((source, kind), g)| Day {
                day: day.clone(),
                source: names.1[*source as usize].clone(),
                kind: names.1[*kind as usize].clone(),
                n: g.n,
                ms: (g.timed == g.n).then_some(g.ms),
                threads: g.threads.len() as i64,
            }));
            figures[start..].sort_by(|a, b| (&a.source, &a.kind).cmp(&(&b.source, &b.kind)));
        }
        let first = match &y.first {
            Some((_, id)) => db
                .query_row("SELECT * FROM events WHERE id=?", [id], Entry::read)
                .optional()
                .db()?,
            None => None,
        };
        let (artists, channels) = (rank(play), rank(watch));
        out.insert(
            year,
            Summary {
                years: list.clone(),
                days: figures,
                hours: y.hours.iter().map(|((d, h), n)| (*d, *h, *n)).collect(),
                threads: y.threads.len() as i64,
                artists,
                channels,
                first,
            },
        );
    }
    Ok(out)
}
