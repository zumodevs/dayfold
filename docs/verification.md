# Local verification · 0.4.0 preview

Test inputs were entirely synthetic. The application was not connected to a personal platform account.

| Area | Observed result |
| --- | --- |
| Rust release tests | Seventeen tests passed. They cover every connector with invented files, detection by name and content, the upgrade of an older vault, people, the secret scan and CSV export. They also exercise a file-backed SQLCipher vault, key rejection, JSON, CSV, mixed ZIP, FTS5, date ranges, pagination, context, index deletion, rollback, unsafe paths and high expansion. |
| Streaming | A generated ZIP with 25,000 messages in one channel produced intermediate byte counts and 25,000 rows. The next import added one row and skipped one duplicate. This is a regression test, not a general performance guarantee. |
| Frontend | Five Vitest tests passed. Production TypeScript and Vite compilation passed. |
| Browser | Chromium exercised year and month selection, search, context, PNG dimensions, guide selection, dark theme, French and mobile layouts. The static site and inline demo opened from local files, with no HTTP requests observed by the page test. |
| Windows | The 0.4.0 application was exercised under WebView2 in a build with a separate identifier, so that no existing vault was touched: frameless window, maximize, restore, double-click on the title area, close button, first run, mixed ZIP, duplicates, search and context, people, secret scan, CSV and PNG export, lock, wrong-key rejection, detection in a fictional folder with a renamed file and an HTML export, selection, the import summary, the notice after unlocking, full deletion and the demo. Silent setup, the installed app and the uninstaller were last tested with 0.2.0. |
| Dependency advisories | npm audit reported no known vulnerabilities for 0.4.0. cargo-audit 0.23.0 reported none either, without the check for yanked versions. |
| Distribution | Built an unsigned x64 NSIS installer. Inspected its payload for the application, WebView2Loader.dll and third-party notices. |

## Still to verify before broad distribution

- Installing 0.4.0 over 0.2.0, dropping files with a real mouse, and real exports for the twelve connectors added in 0.3.0.
- A full install and uninstall in a clean VM, including a system without WebView2. Authenticode signing, macOS notarization and independent security review are outstanding.
- The MSVC, macOS and Linux workflows on actual GitHub runners. Remote workflows and deployment have not been triggered.
- Voluntarily provided representative exports across platform revisions and account languages. Do not send private archives through public issues.
- Long-running watch sessions and interrupted downloads, comprehensive assistive technology coverage, low-memory machines and multi-gigabyte inputs. The current import limits remain intentional.
- Independent reproduction of hashes from a clean build. See [release notes](release.md).
