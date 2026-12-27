# Security and privacy

Support currently targets the latest 0.4.x preview. No independent audit or security certification is claimed.

## Reporting

Use **Security → Report a vulnerability** in the project repository when private reporting is enabled. If it is unavailable, ask the maintainer to enable private reporting without posting details. Before publishing a fork, enable a monitored private channel. Supply the app version, platform, impact and minimal synthetic reproduction. Keep real exports, names, credentials and vaults out of issues and reports.

## Boundaries

- The desktop host opens the files you select, drop or confirm. If you turn detection on, it also reads the beginning of ZIP, JSON, CSV and JS files, and of WhatsApp text files, in Downloads, Desktop, Documents and an optional extra folder, to recognize exports. The choice is remembered outside the vault and can be turned off in Privacy. Results stay in memory until you lock. No OAuth grant is made.
- SQLCipher protects the main database and its FTS5 index at rest. The host passes the local secret through the SQLCipher key API, checks for a cipher provider and uses memory-backed temporary storage. See the [SQLCipher API](https://www.zetetic.net/sqlcipher/sqlcipher-api/). A Rust wrapper clears the submitted secret when opening completes. Neither the JavaScript runtime nor the OS guarantees removal of every memory copy. The open database holds key material until closed.
- The application stores theme and language preferences separately. It has no password reset, built-in recovery key, telemetry, cloud sync, updater or automatic upload. The OS, WebView runtime, download provider and hosting service have separate privacy policies. A system file picker can show recent files. Avoid synced or network folders if you require fully local storage.
- The app renders imported strings as text. It never follows imported URLs, extracts arbitrary files to disk or displays imported HTML. The bundled webview has a restrictive content policy, a narrow native command surface and no generic shell or filesystem plugin. Parsing limits and supported archives are documented in [connectors](docs/connectors.md).
- CSV exports are plain, unencrypted files that you save outside the vault. The sensitive data check runs locally, stores nothing and recognizes common patterns only. It can miss secrets and flag harmless text.
- Deleting a platform removes its records and search entries. Deleting the vault closes and removes its main database. Source files, PNGs, backups, OS caches, storage remnants and snapshots require separate management. No guarantee of forensic erasure is possible.
- A compromised device, malicious software running as the same user, a weak passphrase, screen capture, swap, crash dumps, unlocked sessions and unencrypted source archives are outside the protection of this vault. Lock manually before leaving. The release is unsigned. Prefer audited builds and review dependencies before handling sensitive exports.

Use `npm audit` and `cargo audit --file src-tauri/Cargo.lock` regularly. A clean advisory scan is not an independent security audit.