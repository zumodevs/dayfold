# Connectors

Dayfold reads manual portability exports. No platform login, OAuth grant, session cookie, scraping, password or paid API is used. Each connector receives only the current bounded input and a transaction sink. Imports are limited by the host to files selected through the native picker, dropped on the window, or recognized by detection and confirmed by the user. All are read-only with respect to the source files.

| Module | Compatible input and provenance | Limits and tests |
| --- | --- | --- |
| [Discord](../src-tauri/src/connectors/discord.rs) | [Discord data package](https://support.discord.com/hc/en-us/articles/360004957991-Your-Discord-Data-Package). Messages/cID/messages.json arrays or legacy messages.csv with ID, Timestamp, Contents and Attachments. Reads sibling channel.json and optional Messages/index.json. | Sent messages only. Names depend on metadata. Only a single available recipient name or an explicit English DM label is ranked. No reliable thread for loose files. Tests cover legacy CSV, channel labels, links, diacritics and references. |
| [ChatGPT](../src-tauri/src/connectors/chatgpt.rs) | [Account export](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data). conversations.json, conversations-*.json or conversations_*.json. Each array entry has an ID and a mapping of nodes. | User and assistant text parts with timestamps, plus attachment names. Hidden and system nodes are excluded. Alternatives share the same thread, without reconstructing the branch tree. No chat.html or media parsing. Tested with paired messages and malformed mappings. |
| [Spotify](../src-tauri/src/connectors/spotify.rs) | [Standard or extended data](https://support.spotify.com/us/article/understanding-your-data/). StreamingHistory*.json, Streaming_History_Audio*.json and endsong*.json arrays. Standard endTime and msPlayed or extended ts and ms_played. | Audio titles and duration, including short plays. Podcasts use show labels. Unknown titles are skipped. No playback. Tests use both field sets. |
| [Claude](../src-tauri/src/connectors/claude.rs) | conversations.json with chat_messages. Shares its name with ChatGPT, so each object is identified by its fields. | Human and assistant text and file names. |
| [Google](../src-tauri/src/connectors/google.rs) | Takeout watch-history.json (YouTube) and MyActivity.json or MonActivité.json (Gemini Apps), JSON format only. | HTML answers become plain text. Titles lose the English, French, Spanish or Italian activity prefix. Other activity is skipped. |
| [Meta](../src-tauri/src/connectors/meta.rs) | message_N.json for Instagram and Messenger, with the double-encoded text repaired. | A path or ZIP name containing “instagram” selects Instagram. Otherwise the source is Messenger. |
| [WhatsApp](../src-tauri/src/connectors/whatsapp.rs) | _chat.txt from iOS, or a .txt with “WhatsApp” in its name from Android. | Day and month order is inferred per file. When every date is ambiguous, 12-hour files are read month first and others day first. Notices without a sender are ignored. |
| [Telegram](../src-tauri/src/connectors/telegram.rs) | result.json, full account or single chat. | Service messages are ignored. |
| [Snapchat](../src-tauri/src/connectors/snapchat.rs) | json/chat_history.json, current and older layouts. | Saved chats only. |
| [TikTok](../src-tauri/src/connectors/tiktok.rs) | user_data_tiktok.json or user_data.json, with lists located by key. Also the TXT export: Direct Messages.txt, Group Chat.txt, Comments.txt and Watch History.txt, in a ZIP or gathered in one JSON file. | Direct messages, group chats (TXT only), watch history and comments. |
| [Netflix](../src-tauri/src/connectors/netflix.rs) | ViewingActivity.csv from the full data request. | All profiles together. Trailers are skipped. |
| [Reddit](../src-tauri/src/connectors/reddit.rs) | comments.csv, posts.csv, messages.csv, messages_archive.csv, chat_history.csv. | Votes and saved items are omitted. |
| [X](../src-tauri/src/connectors/x.rs) | tweets.js, tweet.js, direct-messages.js, direct-messages-group.js and their numbered parts. | Members are numbers in the archive. |

**Evidence.** Discord, ChatGPT and Spotify follow the providers' documentation. The other formats are not officially specified. Field names come from community descriptions and are covered by synthetic tests only.

The parser recognizes original base names case-insensitively even inside subfolders. Date-only search uses filters. Native FTS5 tokenizes Unicode and matches all requested word prefixes. It does not interpret raw FTS expressions. Attachments and links are inert text.

## Safety envelope

Classic, single-disk ZIP with stored or deflated members. No ZIP64, encryption, recursion, symlinks, overlapping payloads, duplicate paths or traversal. No files are extracted to disk. The compressed input and total declared expanded content each have a 2 GiB ceiling. There are limits of 25,000 members, 32 MiB for the directory, 512 MiB per member and a per-member expansion budget of 250 times the compressed size plus 1 MiB. A large unrelated media file can reject the entire ZIP. Loose JSON files are subject to the same member limit.

CSV and single-document formats are limited to 64 MiB, Telegram to 256 MiB. UTF-8 arrays are framed one object at a time, up to 12 MiB and 96 levels deep. A single message body is limited to 2,000,000 bytes. Other text fields have smaller bounds. Invalid structure, unsupported timestamps, corrupted payloads and cancellation abort the transaction. Progress measures supported member bytes, not elapsed time. Scanning metadata and committing can take additional time.

## Add a connector

1. Define a module under `src-tauri/src/connectors`. Specify the export flow, precise base names, versions, permissions, omissions and timestamp semantics in this table. Keep the module independent of Tauri, network access and filesystem paths.
2. Register the format in `Format`, `detect` and `process`. Reuse the bounded reader. Return stable error codes only. Never log rows or include user values in errors.
3. Normalize UTC dates, source, stable identity, thread, title, author or counterpart, body, attachment references and optional duration. Use `job.save` so cancellation and transactional deduplication apply. Count skipped records explicitly.
4. Update the source union, labels, icon, palette, icon, color and export guide in `src/platforms.ts`. Set `kind` to message, play, watch or post, and `person` only for a direct chat. Add a deterministic synthetic example. Inspect English and French layouts in both themes.
5. Add anonymized-by-construction fixtures and Rust tests for valid, empty, malformed, duplicate, cancelled and mixed archives. Check search, grouping and deletion. Never commit an edited export from a real account.

Discord identity is the message ID. ChatGPT uses conversation plus mapping key. Spotify uses timestamp, author, title and duration. Identical Spotify rows collapse. Different timestamp precision between standard and extended exports can double count plays. Prefer a single history format per period. Incremental import appends unseen identities. A later edit to an already stored ID does not overwrite it. Delete the platform and reimport to rebuild from a fresh snapshot.