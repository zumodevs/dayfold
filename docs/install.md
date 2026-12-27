# Install and verify

## Windows x64

Dayfold ships as one setup file. It installs for the current user, without administrator rights, and adds a Start menu entry. Setting up a newer version over an older one keeps the vault.

Use Windows 10 or 11 with the WebView2 runtime. This preview is unsigned. Obtain the installer from a trusted source, compare the SHA-256 digest with the intended build’s published checksum, and follow your operating system’s security guidance. Do not disable protective settings to run it.

```powershell
Get-FileHash -Algorithm SHA256 .\Dayfold-Setup.exe
```

A matching hash detects file changes. Establish publisher identity separately. Run the per-user NSIS installer. If WebView2 is absent the installation bootstrapper may download it from Microsoft. The application itself does not require network access.

The Windows vault normally lives at `%LOCALAPPDATA%\org.ownhistory.desktop\history.db`. Privacy shows the resolved path. Close Dayfold completely before copying a vault. Keep an encrypted backup and its passphrase separately. To restore, close the app and copy a known-good database to the same location after preserving any existing database. Recovery of a lost passphrase is unavailable.

## Build from source

Use the repository root, an up-to-date Rust stable toolchain, Node 24 LTS or newer, npm and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). Keep both lockfiles. The first dependency installation and packaging may require network access.

- Windows contributors should use the MSVC Rust host, Visual Studio Build Tools with Desktop development with C++, the Windows SDK, Strawberry Perl and NASM on PATH for the vendored OpenSSL build. The local preview was built with MinGW instead. See [build notes](release.md).
- macOS needs Xcode Command Line Tools and Perl. Use `--bundles dmg`.
- On Ubuntu 24.04 install build-essential, pkg-config, Perl, libwebkit2gtk-4.1-dev, libayatana-appindicator3-dev, librsvg2-dev, libxdo-dev, libssl-dev and patchelf. Use `--bundles deb`.

```sh
npm ci
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml --features vendored
npm run tauri dev -- --features vendored
```

Stop the dev session before packaging. On Windows run `npm run tauri build -- --features vendored --bundles nsis`. Look under `src-tauri/target/release/bundle/nsis/`. The feature builds the OpenSSL provider from source. Without it, supply compatible native headers and libraries through OPENSSL_DIR on Windows.

For a PowerShell shortcut use `./scripts/windows.ps1 test`, `./scripts/windows.ps1 dev` or `./scripts/windows.ps1 build`. The default uses your installed toolchain. On the original development machine only, set `$env:DAYFOLD_TOOLCHAIN = (Resolve-Path .tools).Path` first to reuse the private GNU toolchain described in the release notes. Do not point this variable at an untrusted folder.

## First import

You can test with the three loose JSON files in [fixtures](../fixtures) one at a time, or put them in a ZIP. They contain five events in 2025. All are fictional. Use a separate test vault if you plan to import personal records later. Opening the built-in demo never modifies a real vault.

A rejected archive leaves the previous database unchanged. Check [accepted filenames](connectors.md) and request a smaller export where possible. Avoid editing private archives with online tools.
