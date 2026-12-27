use super::*;
use std::io::Write;
use store::Query;
use zip::{write::SimpleFileOptions, ZipWriter};
fn db() -> rusqlite::Connection {
    store::open(std::path::Path::new(":memory:"), "only for tests 123").unwrap()
}
fn archive(name: &str, items: &[(&str, &str)]) -> PathBuf {
    let path = std::env::temp_dir().join(format!("dayfold-{}-{name}.zip", std::process::id()));
    let mut w = ZipWriter::new(fs::File::create(&path).unwrap());
    for (path, body) in items {
        w.start_file(*path, SimpleFileOptions::default()).unwrap();
        w.write_all(body.as_bytes()).unwrap();
    }
    w.finish().unwrap();
    path
}
fn ingest(db: &mut rusqlite::Connection, path: &std::path::Path) -> Result<Progress> {
    connectors::run(db, path, &AtomicBool::new(false), &|_| {})
}
const DISCORD: &str = include_str!("../../fixtures/messages.json");
const CHAT: &str = include_str!("../../fixtures/conversations.json");
const MUSIC: &str = include_str!("../../fixtures/StreamingHistory_music_0.json");
#[test]
fn import_search_duplicate_delete() {
    let mut db = db();
    let path = archive(
        "good",
        &[
            (
                "Messages/c12/channel.json",
                r#"{"id":"12","recipients":[{"username":"Camille"}]}"#,
            ),
            ("Messages/c12/messages.json", DISCORD),
            ("conversations-000.json", CHAT),
            ("Spotify/StreamingHistory_music_0.json", MUSIC),
        ],
    );
    assert_eq!(ingest(&mut db, &path).unwrap().added, 5);
    assert_eq!(ingest(&mut db, &path).unwrap().duplicates, 5);
    let rows = |s: &str| {
        store::search(
            &db,
            Query {
                q: s.into(),
                ..Default::default()
            },
            0,
        )
        .unwrap()
        .rows
    };
    assert_eq!(rows("cafe").len(), 1);
    assert_eq!(rows("Camille").len(), 1);
    assert_eq!(rows("2025").len(), 5);
    assert_eq!(rows("sunrise").len(), 1);
    assert_eq!(rows("Nova").len(), 2);
    assert_eq!(
        store::search(
            &db,
            Query {
                kind: "link".into(),
                ..Default::default()
            },
            0
        )
        .unwrap()
        .rows
        .len(),
        1
    );
    assert!(store::summary(&db, "2025".into()).unwrap().first.is_some());
    let mut csv = vec![];
    assert_eq!(store::export(&db, Query::default(), &mut csv).unwrap(), 5);
    assert!(String::from_utf8(csv).unwrap().contains("Un café ?"));
    db.execute("DELETE FROM events WHERE source='Discord'", [])
        .unwrap();
    assert!(rows("Camille").is_empty());
    fs::remove_file(path).unwrap()
}
#[test]
fn unsafe_cancel_and_rollback() {
    let mut db = db();
    for (i, (file, contents)) in [
        ("../messages.json", DISCORD),
        ("conversations.json", "[{}]"),
        ("messages.json", "[{}"),
        ("messages.json", "[] trailing"),
    ]
    .iter()
    .enumerate()
    {
        let path = archive(
            &format!("bad{i}"),
            &[("ok/messages.json", DISCORD), (file, contents)],
        );
        assert!(ingest(&mut db, &path).is_err());
        assert!(store::summary(&db, "".into()).unwrap().first.is_none());
        assert_eq!(
            connectors::run(&mut db, &path, &AtomicBool::new(true), &|_| {}).unwrap_err(),
            "cancelled"
        );
        fs::remove_file(path).unwrap()
    }
}
#[test]
fn cipher_on_disk() {
    let file = std::env::temp_dir().join(format!("dayfold-test-{}.db", std::process::id()));
    let db = store::open(&file, "testing local passphrase").unwrap();
    db.execute_batch("CREATE TABLE secrets AS SELECT 'test_canary_483'")
        .unwrap();
    drop(db);
    assert!(!String::from_utf8_lossy(&fs::read(&file).unwrap()).contains("test_canary_483"));
    assert!(store::open(&file, "this is the wrong passphrase").is_err());
    assert!(store::open(&file, "testing local passphrase").is_ok());
    fs::remove_file(file).unwrap()
}
#[test]
fn cancel_after_first_member_and_read_index() {
    let mut db = db();
    let path = archive(
        "cancel",
        &[
            ("Messages/index.json", r#"{"12":"Direct Message with Vic"}"#),
            ("Messages/c12/messages.json", DISCORD),
            ("conversations.json", CHAT),
        ],
    );
    let stop = AtomicBool::new(false);
    let result = connectors::run(&mut db, &path, &stop, &|_| {
        stop.store(true, Ordering::Relaxed)
    });
    assert_eq!(result.unwrap_err(), "cancelled");
    assert!(store::summary(&db, "".into()).unwrap().first.is_none());
    assert_eq!(ingest(&mut db, &path).unwrap().added, 3);
    let result = store::search(
        &db,
        Query {
            q: "Vic".into(),
            ..Default::default()
        },
        0,
    )
    .unwrap();
    assert_eq!(result.rows[0].author, "Vic");
    fs::remove_file(path).unwrap()
}
#[test]
fn expansion_limit() {
    let mut db = db();
    let path = archive("ratio", &[("messages.json", &"0".repeat(4_000_000))]);
    assert_eq!(ingest(&mut db, &path).unwrap_err(), "limit");
    fs::remove_file(path).unwrap()
}
#[test]
fn pagination_and_anchor() {
    let db = db();
    for i in 0..68 {
        store::Entry {
            date: format!("2025-01-01T10:00:00.{i:03}Z"),
            thread: "one".into(),
            source: "Discord".into(),
            body: "day".into(),
            ..Default::default()
        }
        .save(&db, &i.to_string())
        .unwrap();
    }
    let page = store::search(
        &db,
        Query {
            source: "Discord".into(),
            thread: "one".into(),
            ..Default::default()
        },
        2,
    )
    .unwrap();
    assert_eq!(page.page, 2);
    assert_eq!(page.rows.len(), 8);
    assert!(!page.more);
    let page = store::search(
        &db,
        Query {
            to: "2024-12-31".into(),
            ..Default::default()
        },
        0,
    )
    .unwrap();
    assert!(page.rows.is_empty())
}
#[test]
fn streaming_progress_and_incremental_import() {
    use std::cell::Cell;
    let mut db = db();
    let mut items = String::from("[");
    for id in 0..25000 {
        if id != 0 {
            items.push(',')
        }
        items.push_str(&format!(
            r#"{{"ID":"test{id}","Timestamp":"2025-01-03T11:00:00+01:00","Contents":"row {id}"}}"#
        ));
    }
    items.push(']');
    let path = archive("volume", &[("Messages/c123/messages.json", &items)]);
    let last = Cell::new(0);
    let partial = Cell::new(false);
    let result = connectors::run(&mut db, &path, &AtomicBool::new(false), &|p| {
        assert!(p.bytes >= last.get() && p.bytes <= p.total);
        if p.bytes < p.total && p.added > 0 {
            partial.set(true)
        }
        last.set(p.bytes)
    })
    .unwrap();
    assert!(partial.get());
    assert_eq!(result.added, 25000);
    assert_eq!(result.bytes, result.total);
    let page = store::search(
        &db,
        Query {
            q: "24999".into(),
            ..Default::default()
        },
        0,
    )
    .unwrap();
    assert_eq!(page.rows[0].date, "2025-01-03T10:00:00.000Z");
    fs::remove_file(path).unwrap();
    let incremental = archive(
        "incremental",
        &[(
            "Messages/c123/messages.json",
            r#"[{"ID":"test6","Timestamp":"2025-01-03 10:00:00","Contents":"row 6"},{"ID":"new","Timestamp":"2025-01-04 10:00:00","Contents":"new entry"}]"#,
        )],
    );
    let result = ingest(&mut db, &incremental).unwrap();
    assert_eq!((result.added, result.duplicates), (1, 1));
    fs::remove_file(incremental).unwrap();
}
#[test]
fn legacy_csv() {
    let mut db = db();
    let path = archive(
        "csv",
        &[(
            "messages/c1/messages.csv",
            "ID,Timestamp,Contents,Attachments\n123,2025-01-03 12:00:00,hi,\n",
        )],
    );
    assert_eq!(ingest(&mut db, &path).unwrap().added, 1);
    fs::remove_file(path).unwrap()
}

fn load(items: &[(&str, &str)], name: &str) -> (rusqlite::Connection, Progress) {
    let mut db = db();
    let path = archive(name, items);
    let first = ingest(&mut db, &path).unwrap();
    let again = ingest(&mut db, &path).unwrap();
    assert_eq!(
        (again.added, again.duplicates),
        (0, first.added + first.duplicates),
        "{name}"
    );
    fs::remove_file(path).unwrap();
    (db, first)
}
fn all(db: &rusqlite::Connection) -> Vec<store::Entry> {
    let mut rows = store::search(db, Query::default(), 0).unwrap().rows;
    rows.reverse();
    rows
}
#[test]
fn claude_and_chatgpt_share_a_name() {
    let (db, p) = load(
        &[
            ("chatgpt/conversations.json", CHAT),
            (
                "claude/conversations.json",
                r#"[{"uuid":"c1","name":"Trip","chat_messages":[
                {"uuid":"m1","text":"Where to?","sender":"human","created_at":"2025-04-01T10:00:00.123456Z","attachments":[{"file_name":"map.pdf"}],"files":[]},
                {"uuid":"m2","text":"","content":[{"type":"text","text":"Lisbon"}],"sender":"assistant","created_at":"2025-04-01T10:00:05Z"}]}]"#,
            ),
        ],
        "claude",
    );
    assert_eq!(p.added, 4);
    let rows = all(&db);
    assert_eq!(
        (rows[2].source.as_str(), rows[2].attachments.as_str()),
        ("Claude", "map.pdf")
    );
    assert_eq!(
        (rows[3].author.as_str(), rows[3].body.as_str()),
        ("assistant", "Lisbon")
    );
}
#[test]
fn meta_text_and_people() {
    let thread = |path: &str| {
        format!(
            r#"{{"participants":[{{"name":"Zo\u00c3\u00ab"}},{{"name":"Me"}}],"title":"Zo\u00c3\u00ab","thread_path":"inbox/{path}","messages":[
            {{"sender_name":"Me","timestamp_ms":1741453001000,"content":"\u00c3\u00a0 demain"}},
            {{"sender_name":"Zo\u00c3\u00ab","timestamp_ms":1741453000000,"photos":[{{"uri":"p.jpg"}}]}}]}}"#
        )
    };
    let (db, p) = load(
        &[
            (
                "your_instagram_activity/messages/inbox/z/message_1.json",
                &thread("i"),
            ),
            (
                "your_facebook_activity/messages/inbox/z/message_1.json",
                &thread("f"),
            ),
        ],
        "meta",
    );
    assert_eq!(p.added, 4);
    assert!(all(&db)
        .iter()
        .any(|r| r.body == "à demain" && r.person == "Zoë"));
    let people = store::people(&db).unwrap();
    assert_eq!(people.len(), 1);
    assert_eq!(
        (people[0].n, people[0].theirs, people[0].sources.len()),
        (4, 2, 2)
    );
}
#[test]
fn whatsapp_styles() {
    let (db, p) = load(
        &[
            (
                "Discussion WhatsApp avec Camille.txt",
                "12/01/2025 à 10:30 - Les messages sont chiffrés.\n12/01/2025 à 10:30 - Camille: Salut\nça va ?\n12/01/2025 à 10:31 - Karl: ok\n12/01/2025 à 10:31 - Karl: ok\n13/01/2025 à 09:00 - Camille: IMG-1.jpg (fichier joint)\n",
            ),
            (
                "WhatsApp Chat with Trip.txt",
                "1/2/25, 9:05\u{202f}PM - Ann: hi\n1/2/25, 9:06\u{202f}PM - Bob: hey\n1/2/25, 9:07\u{202f}PM - Cy: yo\n",
            ),
            (
                "ios/_chat.txt",
                "[25/12/2024, 08:00:01] Ann: Merry\n\u{200e}[25/12/2024, 08:00:02] Ann: \u{200e}<attached: 1-PHOTO.jpg>\n",
            ),
        ],
        "whatsapp",
    );
    assert_eq!(p.added, 9);
    let local = |r: &store::Entry| -> String {
        db.query_row(
            "SELECT strftime('%Y-%m-%d %H:%M',?,'localtime')",
            [&r.date],
            |r| r.get(0),
        )
        .unwrap()
    };
    let rows = all(&db);
    assert_eq!(local(&rows[0]), "2024-12-25 08:00");
    assert_eq!(rows[1].attachments, "1-PHOTO.jpg");
    assert_eq!(local(&rows[2]), "2025-01-02 21:05");
    let camille = rows.iter().find(|r| r.person == "Camille").unwrap();
    assert_eq!(
        (camille.body.as_str(), local(camille).as_str()),
        ("Salut\nça va ?", "2025-01-12 10:30")
    );
    assert_eq!(rows.last().unwrap().attachments, "IMG-1.jpg");
}
#[test]
fn telegram_snapchat_tiktok() {
    let chat = r#"{"name":"Lina","type":"personal_chat","id":7,"messages":[
      {"id":1,"type":"service","date":"2025-01-01T10:00:00"},
      {"id":2,"type":"message","date":"2025-01-01T10:00:00","date_unixtime":"1735725600","from":"Lina","text":["see ",{"type":"link","text":"https://example.org"}]}]}"#;
    let (db, p) = load(
        &[
            ("one/result.json", chat),
            (
                "all/result.json",
                &format!(r#"{{"about":"","chats":{{"about":"","list":[{chat}]}}}}"#),
            ),
            (
                "json/chat_history.json",
                r#"{"lina_p":[{"From":"me","Media Type":"TEXT","Created":"2025-02-01 10:00:00 UTC","Content":"hey","Conversation Title":null,"IsSender":true},
                {"From":"lina_p","Media Type":"MEDIA","Created":"2025-02-01 10:01:00 UTC","Content":"","Conversation Title":null,"IsSender":false}]}"#,
            ),
            (
                "user_data_tiktok.json",
                r#"{"Your Activity":{"Watch History":{"VideoList":[{"Date":"2025-03-01 10:00:00","Link":"https://www.tiktokv.com/share/video/1/"}]},"Like List":{"ItemFavoriteList":[{"date":"2025-03-01 10:00:00","link":"x"}]}},
                "Direct Message":{"Direct Messages":{"ChatHistory":{"Chat History with noa:":[{"Date":"2025-03-02 10:00:00","From":"noa","Content":"lol"}]}}},
                "Comment":{"Comments":{"CommentsList":[{"date":"2025-03-03 10:00:00","comment":"nice"}]}}}"#,
            ),
        ],
        "chats",
    );
    // The same Telegram message in both layouts is one record.
    assert_eq!((p.added, p.duplicates), (6, 1));
    let rows = all(&db);
    assert_eq!(rows[0].body, "see https://example.org");
    assert_eq!(
        (rows[1].author.as_str(), rows[1].person.as_str()),
        ("user", "lina_p")
    );
    assert_eq!(rows[2].attachments, "MEDIA");
    assert_eq!(
        rows.iter().map(|r| r.kind.as_str()).collect::<Vec<_>>()[3..],
        ["watch", "message", "post"]
    );
}
#[test]
fn google_netflix_reddit_x() {
    let (db, p) = load(
        &[
            (
                "Takeout/YouTube/history/watch-history.json",
                r#"[{"header":"YouTube","title":"Vous avez regardé Jazz live","titleUrl":"https://www.youtube.com/watch?v=1","subtitles":[{"name":"Blue Room"}],"time":"2025-01-01T10:00:00.000Z"},
                {"header":"YouTube","title":"Viewed a post","titleUrl":"https://www.youtube.com/post/1","time":"2025-01-01T10:00:00.000Z"}]"#,
            ),
            (
                "Takeout/My Activity/Gemini Apps/MyActivity.json",
                r#"[{"header":"Gemini Apps","title":"Prompted explain tides","time":"2025-01-02T10:00:00.000Z","safeHtmlItem":[{"html":"<p>The <b>moon</b> &amp; sun</p>"}]}]"#,
            ),
            (
                "CONTENT_INTERACTION/ViewingActivity.csv",
                "Profile Name,Start Time,Duration,Attributes,Title,Supplemental Video Type,Device Type,Bookmark,Latest Bookmark,Country\nK,2025-01-03 20:00:00,00:41:10,,\"Orbit: Season 1: Pilot\",,TV,,,FR\nK,2025-01-03 19:00:00,00:00:10,,Trailer,TRAILER,TV,,,FR\n",
            ),
            ("reddit/comments.csv", "id,permalink,date,ip,subreddit,gildings,link,parent,body,media\nab,u,2025-01-04 10:00:00 UTC,,rust,0,l,,Great crate,\n"),
            ("reddit/messages.csv", "id,permalink,thread_id,date,ip,from,to,subject,body\npm,u,t1,2025-01-05 10:00:00 UTC,,ann,me,Hi,Hello\n"),
            (
                "data/tweets.js",
                r#"window.YTD.tweets.part0 = [{"tweet":{"id_str":"9","full_text":"first post","created_at":"Mon Jan 06 10:00:00 +0000 2025"}}]"#,
            ),
            (
                "data/direct-messages.js",
                r#"window.YTD.direct_messages.part0 = [{"dmConversation":{"conversationId":"1-2","messages":[{"messageCreate":{"id":"5","senderId":"1","text":"yo","createdAt":"2025-01-07T10:00:00.000Z","mediaUrls":[]}}]}}]"#,
            ),
        ],
        "feeds",
    );
    assert_eq!((p.added, p.skipped), (8, 2));
    let rows = all(&db);
    let got: Vec<_> = rows
        .iter()
        .map(|r| (r.source.as_str(), r.kind.as_str(), r.body.as_str()))
        .collect();
    assert_eq!(
        got,
        [
            ("YouTube", "watch", "https://www.youtube.com/watch?v=1"),
            ("Gemini", "message", "explain tides"),
            ("Gemini", "message", "The moon & sun"),
            ("Netflix", "watch", ""),
            ("Reddit", "post", "Great crate"),
            ("Reddit", "message", "Hello"),
            ("X", "post", "first post"),
            ("X", "message", "yo"),
        ]
    );
    assert_eq!(
        (rows[0].title.as_str(), rows[0].author.as_str()),
        ("Jazz live", "Blue Room")
    );
    assert_eq!(
        (rows[3].author.as_str(), rows[3].ms),
        ("Orbit", Some(2_470_000))
    );
}
#[test]
fn scan_finds_secrets_and_ignores_lookalikes() {
    let db = db();
    for (i, body) in [
        "carte 4242 4242 4242 4242 exp 12/28",
        "virement sur FR76 3000 6000 0112 3456 7890 189 merci",
        "le mot de passe est hibou-42!",
        "token ghp_abcdefghijklmnopqrstuvwxyz0123456789",
        "order 1234567890123456 shipped",
        "I forgot my password again",
        "call 4242 4242 4242 4241",
    ]
    .iter()
    .enumerate()
    {
        store::Entry {
            date: format!("2025-01-01T10:00:0{}.000Z", 9 - i),
            thread: "t".into(),
            source: "Discord".into(),
            body: (*body).into(),
            ..Default::default()
        }
        .save(&db, &i.to_string())
        .unwrap();
    }
    let found = store::scan(&db).unwrap();
    assert_eq!(
        found.iter().map(|f| f.kind).collect::<Vec<_>>(),
        ["card", "iban", "password", "key"]
    );
    assert_eq!(found[0].hint, "•••• 4242");
    assert!(!found[2].hint.contains("hibou"));
}
#[test]
fn upgrades_an_older_vault() {
    let file = std::env::temp_dir().join(format!("dayfold-old-{}.db", std::process::id()));
    let db = store::open(&file, "testing local passphrase").unwrap();
    db.execute_batch(
        "DROP INDEX people; ALTER TABLE events DROP COLUMN kind; ALTER TABLE events DROP COLUMN person;
         INSERT INTO events(source,uid,thread,title,author,body,attachments,date) VALUES
          ('Discord','1','1','Vic','Vic','hi','','2025-01-01T10:00:00.000Z'),
          ('Spotify','2','Nova','Song','Nova','','','2025-01-02T10:00:00.000Z');
         PRAGMA user_version=0;",
    )
    .unwrap();
    drop(db);
    let db = store::open(&file, "testing local passphrase").unwrap();
    let rows = all(&db);
    assert_eq!(
        (rows[0].kind.as_str(), rows[0].person.as_str()),
        ("message", "Vic")
    );
    assert_eq!(rows[1].kind, "play");
    drop(db);
    fs::remove_file(file).unwrap()
}
#[test]
fn finds_exports_by_name_and_content() {
    let dir = std::env::temp_dir().join(format!("dayfold-find-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(dir.join("old/phone")).unwrap();
    fs::create_dir_all(dir.join("code/.git")).unwrap();
    let put = |name: &str, body: &str| fs::write(dir.join(name), body).unwrap();
    let pack = |name: &str, items: &[(&str, &str)]| {
        let from = archive("find", items);
        fs::copy(&from, dir.join(name)).unwrap();
        fs::remove_file(from).unwrap();
    };
    // An empty first channel must not hide the platform.
    pack(
        "renamed.zip",
        &[
            ("Messages/c1/messages.json", "[]"),
            ("Messages/c12/messages.json", DISCORD),
            ("conversations.json", CHAT),
        ],
    );
    pack(
        "facebook-me.zip",
        &[("inbox/a/message_1.html", "<html></html>")],
    );
    pack(
        "website.zip",
        &[("i18n/messages.json", r#"{"hello":"hi"}"#)],
    );
    put("StreamingHistory_music_0 (1).json", MUSIC);
    put("old/phone/my music.json", MUSIC);
    put("old/result.json", r#"{"score": 12, "passed": true}"#);
    put("messages.json", DISCORD);
    put("notes.txt", "01/02/2025, 10:00 - Vic: hello");
    put("code/conversations.json", CHAT);
    put("broken.zip", "PK this is not an archive at all");
    let mut seen = find::Seen::new();
    let pass = |seen: &mut find::Seen| {
        let mut out = vec![];
        find::walk(
            &[("downloads".into(), dir.clone())],
            &AtomicBool::new(false),
            seen,
            &|_, _| (),
            &mut |path, f| {
                out.push((f.folder.clone(), f.name.clone(), f.sources.clone(), f.html));
                assert!(find::stamp(path).is_some());
                Ok(())
            },
        )
        .unwrap();
        out.sort();
        out
    };
    let found = pass(&mut seen);
    let entry = |folder: &str, name: &str, sources: &[&'static str], html| {
        (folder.to_owned(), name.to_owned(), sources.to_vec(), html)
    };
    assert_eq!(
        found,
        [
            entry(
                "downloads",
                "StreamingHistory_music_0 (1).json",
                &["Spotify"],
                None
            ),
            entry("downloads", "facebook-me.zip", &[], Some("Messenger")),
            entry("downloads", "renamed.zip", &["Discord", "ChatGPT"], None),
            entry("downloads/old/phone", "my music.json", &["Spotify"], None),
        ]
    );
    assert_eq!(pass(&mut seen), found);
    let mut db = db();
    let done = ingest(&mut db, &dir.join("old/phone/my music.json")).unwrap();
    assert_eq!(done.counts.get("Spotify"), Some(&done.added));
    assert!(!done.first.is_empty() && done.first <= done.last);
    let stop = find::walk(
        &[("downloads".into(), dir.clone())],
        &AtomicBool::new(true),
        &mut seen,
        &|_, _| (),
        &mut |_, _| Ok(()),
    );
    assert_eq!(stop, Err("cancelled"));
    fs::remove_dir_all(dir).unwrap()
}
#[test]
fn deleting_a_platform_forgets_its_files() {
    let mut db = db();
    store::remember(&db, "a").unwrap();
    store::remember(&db, "a").unwrap();
    assert!(store::imported(&db, "a").unwrap());
    store::erase(&mut db, "Discord").unwrap();
    assert!(!store::imported(&db, "a").unwrap());
}
