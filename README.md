<img src="assets/icon.svg" width="64" alt="">

# Dayfold

**Your digital life belongs to you.**

<a href="https://github.com/zumodevs/dayfold/releases/latest/download/Dayfold-Setup.exe"><img src="docs/download-en.png" height="92" alt="Download Dayfold for Windows"></a>

**Click the blue button, open the downloaded file, and you are done.** No GitHub account needed.

[Watch the trailer with sound](docs/trailer/dayfold-trailer-en.mp4) · [Français](docs/fr.md) · [All versions](https://github.com/zumodevs/dayfold/releases)

[![Dayfold trailer. Real interface, fictional data.](docs/trailer/preview.webp)](docs/trailer/dayfold-trailer-en.mp4)

Dayfold is a local desktop app that brings 15 apps into one private archive. Find any message, see who you lost touch with, spot passwords and card numbers left in old chats, and take everything back out as CSV. Your archive and search index stay encrypted on your computer. No server, domain, account or subscription is required.

[Install and verify](docs/install.md) · [Supported files](docs/connectors.md) · [Security](SECURITY.md) · [Contribute](CONTRIBUTING.md)

## Windows quick start

[**Download Dayfold-Setup.exe**](https://github.com/zumodevs/dayfold/releases/latest/download/Dayfold-Setup.exe), then open it from your Downloads folder.

1. This preview is unsigned, so Windows may show a warning. Compare the SHA-256 with SHA256SUMS.txt in the [same release](https://github.com/zumodevs/dayfold/releases/latest).
2. Run the setup and open Dayfold from the Start menu. Windows 10 or 11 with WebView2 is required.
3. Try the built-in demo or create your own local vault. GitHub only distributes the software. You can disconnect before importing personal files.

![Dayfold overview with fictional activity](docs/screenshots/overview.png)

[Design and artwork](docs/art-direction.md) · [First launch](docs/screenshots/welcome.png) · [Automatic detection](docs/screenshots/detection.png)

## Build your archive

1. Request an export in the settings of each app. **Import data** explains where to find it.
2. Create a local vault using a unique passphrase of at least 12 characters. Save it somewhere safe. There is no password reset.
3. Select **Import data**, then **Search this computer**. Dayfold recognizes exports in Downloads, Desktop and Documents, and you confirm what to import. You can also choose or drop a file. The app reads compatible files directly and indexes them together. A failed or cancelled import is rolled back.
4. Press **Ctrl K** to search. Select an entry to read its archived context. Move over the year to magnify it, click a day or drag across a period to open it.
5. In **Digital Wrapped**, choose a year and control the visible figures before saving a PNG. The app never publishes it.

**0.4.2 is a Windows-first preview.** Local builds are unsigned. The Linux package is built by GitHub Actions and nobody has tried it yet. There is no macOS package for now. Fixture-based tests do not establish coverage of every account, language or archive revision. No independent audit has taken place.

## What is it for?

- **Find anything.** Ctrl K searches every imported app at once, offline.
- **See people, not apps.** People merges direct chats that share a name and shows who went silent.
- **Clean up.** Sensitive data lists messages that look like a password, bank card, IBAN or access key, so you can delete them at the source.
- **Leave with your data.** Any search or conversation exports to one CSV layout, whatever the platform.

## What gets imported?

| Source | Supported data | Boundaries |
| --- | --- | --- |
| Discord | Sent messages in JSON or legacy CSV, channel labels, available attachment references | Received messages are absent from personal message exports. Contact labels depend on metadata. |
| ChatGPT | Exported conversation mappings, timestamped user and assistant text, attachment names | Branches appear together in time order. Non-text parts and hidden messages are omitted. |
| Claude | Conversations with text and attachment names | Artifacts and projects are omitted. |
| Gemini, YouTube | Google Takeout activity in JSON | Gemini prompts are separate records. Only watched videos are read for YouTube. |
| WhatsApp | Chats exported from the phone as text | Times use this computer’s time zone. |
| Instagram, Messenger, Telegram, Snapchat, TikTok | Message history in JSON (JSON or TXT for TikTok), TikTok watch history and comments | Media files are referenced by name. |
| Netflix, Reddit, X | Viewing activity, posts, comments and messages | X identifies people in messages by number only. |
| Spotify | Standard and extended audio history, play duration, artist or show | A play is a row in the export, including short plays. No audio files are downloaded. |

**The 12 connectors added in 0.3.0 were written from public descriptions of these formats and tested on invented files.** They have not been checked against real exports yet. Reports without personal data are welcome.

Statistics refer to imported events in UTC. Your week uses local time. One activity means one message or one play. Metrics without data are hidden. Counts of conversations exclude unidentifiable channels. Comparisons refer to available records in two calendar years, which can have different coverage. See [field mapping and limits](docs/connectors.md).

## Develop locally

Use Node 24 LTS or later and npm. The optional browser preview works without Rust and only uses fictional data.

```sh
npm ci
npm run dev
```

For the desktop app, install [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), Rust stable and the [OpenSSL build tools](docs/install.md).

```sh
npm run tauri dev -- --features vendored
npm run tauri build -- --features vendored --bundles nsis
```

| Command | Purpose |
| --- | --- |
| `npm test` | Synthetic repository and data contracts |
| `npm run build` | Strict TypeScript check and production bundle |
| `npx playwright install chromium --only-shell` | One-time browser test prerequisite |
| `npm run test:browser` | Exercise the production web demo and refresh screenshots |
| `cargo test --locked --manifest-path src-tauri/Cargo.toml --features vendored` | Encryption, connectors, search, rollback and hostile fixtures |

[Verification report](docs/verification.md) · [Architecture](docs/architecture.md) · [Connector guide](docs/connectors.md) · [Release checklist](docs/release.md) · [Changelog](CHANGELOG.md)

![A customizable annual PNG preview with fictional figures](docs/screenshots/wrapped.png)

## License

Dayfold code and original artwork are [MIT licensed](LICENSE). Product names and marks belong to their owners. No affiliation or endorsement is implied. [Third-party notices](src-tauri/NOTICES.txt) accompany the Windows build.
