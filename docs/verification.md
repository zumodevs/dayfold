# Local verification · 0.4.2 preview

Test inputs were synthetic, except for the large archive below. The application was not connected to a personal platform account.

| Area | Observed result |
| --- | --- |
| Rust release tests | Nineteen tests passed. They cover every connector with invented files, detection by name and content, the upgrade of an older vault, people, the secret scan and CSV export. They also exercise a file-backed SQLCipher vault, key rejection, JSON, CSV, mixed ZIP, FTS5, date ranges, pagination, context, index deletion, rollback, unsafe paths and high expansion. |
| Streaming | A generated ZIP with 25,000 messages in one channel produced intermediate byte counts and 25,000 rows. The next import added one row and skipped one duplicate. This is a regression test, not a general performance guarantee. |
| Large archive | A real TikTok TXT export, used with the consent of its owner, gave 512,110 records. The counts match the source file. On one computer, the figures of the overview went from 7 seconds at each opening to under 1 second the first time and a few milliseconds afterwards. They are identical to those of the previous SQL queries. The import went from 44 to 22 seconds. |
| Loading states | In Chromium, with a slow stand-in for the native side, the unlock button, the overview placeholder and the import bar kept moving with animations turned off in the system. |
| Frontend | Five Vitest tests passed. Production TypeScript and Vite compilation passed. |
| Browser | Chromium exercised year and month selection, search, context, PNG dimensions, guide selection, dark theme, French and mobile layouts. The static site and inline demo opened from local files, with no HTTP requests observed by the page test. |
| Windows | The 0.4.0 application was exercised under WebView2 in a build with a separate identifier, so that no existing vault was touched: frameless window, maximize, restore, double-click on the title area, close button, first run, mixed ZIP, duplicates, search and context, people, secret scan, CSV and PNG export, lock, wrong-key rejection, detection in a fictional folder with a renamed file and an HTML export, selection, the import summary, the notice after unlocking, full deletion and the demo. Silent setup, the installed app and the uninstaller were last tested with 0.2.0. |
| Dependency advisories | For 0.4.0, npm audit reported no known vulnerabilities. cargo-audit 0.23.0 reported none either, without the check for yanked versions. |
| Distribution | Built an unsigned x64 NSIS installer. Inspected its payload for the application, WebView2Loader.dll and third-party notices. |

## Still to verify before broad distribution

- Installing 0.4.2 over an older version, dropping files with a real mouse, and real exports for the twelve connectors added in 0.3.0.
- A full install and uninstall in a clean VM, including a system without WebView2. Authenticode signing, macOS notarization and independent security review are outstanding.
- The MSVC, macOS and Linux workflows on actual GitHub runners. Remote workflows and deployment have not been triggered.
- Voluntarily provided representative exports across platform revisions and account languages. Do not send private archives through public issues.
- Long-running watch sessions and interrupted downloads, comprehensive assistive technology coverage, low-memory machines and multi-gigabyte inputs. The current import limits remain intentional.
- Independent reproduction of hashes from a clean build. See [release notes](release.md).
