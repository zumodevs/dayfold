# Dayfold architecture

The desktop app has two layers. The React renderer presents the archive, manages transient navigation and renders PNGs. The Rust host owns native dialogs, the selected directory, parsing, SQLCipher and FTS5. Tauri capability rules allow event subscription and basic window controls. No general shell, network or filesystem plugin is granted to the frontend.

## Data flow

```mermaid
flowchart LR
  A[Native file selection] --> B[Archive checks]
  B --> C[15 connectors]
  C --> D[UTC events]
  D --> E[(SQLCipher + FTS5)]
  E --> F[Search pages and summaries]
  F --> G[React views]
  H[In-memory synthetic fixtures] --> G
  G --> I[Selected numeric fields]
  I --> J[Local PNG]
```

- **Host** — `src-tauri/src/main.rs` limits calls to application-specific commands. The vault is a shared optional connection behind a mutex. Work that can touch disk or wait on SQLite runs on blocking workers. A separate atomic cancellation flag can be set without waiting for the database lock.
- **Import** — `connectors/mod.rs` validates the ZIP directory, checks names and expansion bounds, selects known files and streams JSON arrays. Only one normalized record at a time reaches the transaction. Progress is a tuple of counts and bytes. Repeated identities are ignored. Uncommitted work rolls back on early return.
- **Storage** — `store.rs` checks SQLCipher availability, enables memory-backed temporary storage, uses secure deletion for SQLite and FTS and keeps the index synchronized with insertion and deletion triggers. UTC ISO timestamps sort lexically. SQL parameters carry user values. A schema version upgrades older vaults in one transaction. `scan` matches cards (Luhn), IBANs (mod 97), access keys and password phrases, and returns masked hints. `export` streams CSV to a file chosen in a native dialog. Queries return at most 30 records plus a continuation flag. A stable date and row ID tie-break lets context open on the page containing a specific hit.
- **Views** — `src/model.ts` defines the common contract. The synthetic implementation is loaded on demand from `src/demo.ts`. Native aggregation stays in SQL. Dashboard and Wrapped share the same month and metric functions. The year selector uses the most recent imported year by default. Local preference storage holds only language and theme.
- **Sharing** — `src/wrapped.tsx` draws a new canvas from selected totals, chart values, a year and static labels. It does not capture the interface. PNG export never sends a network request. The browser build uses a normal download. The native build prompts for a PNG path.

## Tradeoffs

A single writer keeps import and index updates atomic. Queries can queue during imports and a very large offset or term match can take time. Date and source filters narrow scans. JSON framing bounds object size and depth. Memory still depends on the largest conversation and SQL work. There is no fuzzy semantic search or remote fetch.

Detection starts only after the user asks for it, then repeats after unlocking and when the window regains focus. `connectors/find.rs` walks Downloads, Desktop and Documents, plus one optional folder that is forgotten on lock, four levels deep. Hidden folders, links, source code projects and files kept only in the cloud are left alone. ZIP directories are read with the import limits. Candidates are confirmed from their first 64 KiB, so a renamed file can be recognized and an unrelated `messages.json` is ignored. Results stay in memory. The interface receives a position in the native list and cannot name a path to import. The vault keeps a hash of the name, size and date of imported files to mark them as done. Deleting a platform clears that list.

## Development order

Define typed contracts and design tokens, then validate the navigation and fictional repository. Secure the database before adding connectors. Exercise malformed archives, search, context and derived statistics. Validate the share card and privacy controls. Finally build the Windows package, check its extracted payload and generate Pages from verified screenshots.