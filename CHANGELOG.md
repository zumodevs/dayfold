# Changelog

## 0.4.2

- Large archives open at once. The figures of the overview are computed in one pass and kept inside the encrypted vault. With about 500,000 records, they took 7 seconds at each opening. They now take less than a second the first time, then a few milliseconds.
- Imports of large files take about half the time.
- Loading screens, buttons and the import bar keep moving while Dayfold works, even when animations are turned off in Windows. The import bar also says when records are being saved.
- New setting to turn animations on or off, whatever the system says.
- TikTok: the TXT export is now read, in a ZIP or gathered in one JSON file. It brings direct messages, group chats, comments and watch history.
- TikTok: a conversation without a name no longer cancels the whole import.
- TikTok: files up to 256 MB, with progress during long imports.

## 0.4.0

- New logo: three stacked sheets forming a D. The first screen shows it as glass in the window and it flies into the app.
- Automatic detection of exports in Downloads, Desktop and Documents, on request, including renamed files. HTML exports are flagged.
- Imports run in one go, with live counts per app and a summary: period, closest contact, sensitive data.
- A notice appears when a new export is found after unlocking or returning to the window.
- The list of folder ZIPs is replaced by an extra folder for detection. Choosing platforms on first run is no longer needed.
- Fixed the search palette selecting a result under a mouse that had not moved.

## 0.3.0 · Unreleased preview

- Added 12 apps: WhatsApp, Instagram, Messenger, Telegram, Snapchat, Claude, Gemini, YouTube, Netflix, TikTok, Reddit and X.
- Added People, Sensitive data, CSV export and drag-and-drop import.
- Added a central search palette on Ctrl K, across every app and command.
- Replaced the charts with a daily view of the year that has a lens and range selection, a weekly rhythm and per-platform highlights.
- Added a translucent window on Windows 11 and reworked motion.
- Older vaults are upgraded on first unlock. A 0.2.0 app can no longer add records to an upgraded vault correctly, so keep a backup before testing both.

## 0.2.0 · Unreleased preview

- Replaced the native Windows title bar with window controls drawn by the app. Drag any empty part of the top bar, double-click it to maximize.
- Rebuilt the layout around a single sheet, with a chart that switches between messages, conversations, plays and hours and marks the previous year on each month.
- Added motion to navigation, figures, charts, dialogs, first run and the theme switch. The system reduced motion setting turns it off.
- Redesigned first run and the setup artwork. Windows distribution is now one setup file. The no-install ZIP is discontinued.

## 0.1.0 · Unreleased preview

- Renamed OwnHistory to Dayfold. The native application identifier and vault location are unchanged. The new installer may create a separate entry in Windows. Close the old version before opening Dayfold.

- Added English and French onboarding, a separate fictional archive, a local SQLCipher vault and manual locking.
- Added read-only Discord, ChatGPT and Spotify importers with bounded ZIP reading, transactional deduplication, cancellation and a session-scoped folder list.
- Added FTS5 search, chronological context, monthly and yearly summaries, rankings and a configurable local Wrapped PNG.
- Added per-platform and full-vault deletion, keyboard shortcuts, dark mode and static site generation.
- Built an unsigned Windows x64 installer and a no-install ZIP. GitHub Releases can distribute both directly. The optional local presentation has no deployment workflow.
