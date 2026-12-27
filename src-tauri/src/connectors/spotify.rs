use super::*;
pub(super) fn parse(v: Value, job: &mut Import) -> Result<()> {
    let title = field(
        &v,
        &[
            "master_metadata_track_name",
            "trackName",
            "episode_name",
            "episodeName",
            "audiobook_title",
        ],
    );
    let author = field(
        &v,
        &[
            "master_metadata_album_artist_name",
            "artistName",
            "episode_show_name",
            "showName",
            "audiobook_chapter_title",
        ],
    );
    let date = date(if v["ts"].is_null() {
        &v["endTime"]
    } else {
        &v["ts"]
    })?;
    let ms = v["ms_played"]
        .as_i64()
        .or_else(|| v["msPlayed"].as_i64())
        .filter(|n| (0..=86400000).contains(n))
        .ok_or("format")?;
    if title.is_empty() {
        job.progress.skipped += 1;
        return Ok(());
    }
    let uid = serde_json::json!([date, author, title, ms]).to_string();
    job.save(
        &uid,
        Entry {
            source: "Spotify".into(),
            kind: "play".into(),
            thread: if author.is_empty() {
                title.clone()
            } else {
                author.clone()
            },
            title,
            author,
            date,
            ms: Some(ms),
            ..Default::default()
        },
    )
}
