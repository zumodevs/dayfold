use super::*;
pub(super) fn parse(row: &Row, job: &mut Import) -> Result<()> {
    let title = row.get("Title");
    // Trailers and previews carry a supplemental type.
    if title.is_empty() || !row.get("Supplemental Video Type").is_empty() {
        job.progress.skipped += 1;
        return Ok(());
    }
    let ms = row
        .get("Duration")
        .split(':')
        .try_fold(0i64, |n, p| p.parse::<i64>().ok().map(|v| n * 60 + v))
        .map(|s| s * 1000)
        .filter(|n| (0..=86_400_000).contains(n));
    let show = title.split(": ").next().unwrap_or(title).to_owned();
    let start = row.get("Start Time");
    job.keep(
        &mark(&[start, row.get("Profile Name"), title]),
        &Value::from(start),
        Entry {
            source: "Netflix".into(),
            kind: "watch".into(),
            thread: show.clone(),
            title: title.into(),
            author: show,
            ms,
            ..Default::default()
        },
    )
}
