# Release checklist

## Local preview

The local Windows x64 build used Node 26.15.1, npm 11.21.3, Rust 1.101.0 for x86_64-pc-windows-gnu, the npm Tauri CLI, w64devkit 2.12.1 and MSYS2 mingw64 static libcrypto 4.1.1-3. OpenSSL headers and static libraries were supplied through OPENSSL_DIR. For this GNU toolchain the GCC exception symbols are part of libgcc.a, also made available as libgcc_eh.a. The linker resolves the Windows libcrypto name via liblibcrypto.a. The NSIS recipe includes WebView2Loader.dll and NOTICES.txt. These compiler tools are local build inputs and are not shipped with the source archive.

The packaging workflow for contributors uses the vendored OpenSSL feature. It is a different toolchain. A local GNU artifact and a CI MSVC artifact need separate checksums.

## Verification

1. Review the intended revision, package version, Cargo.lock, package-lock.json and third-party notices. Record the OS image and exact compiler and CLI versions. Use a fresh checkout. Run `npm ci`, `npm audit`, the tests in the README and RustSec. CI uses current hosted images. Toolchain changes, installers, timestamps and archive ordering can affect bytes.
2. Build the installer twice in equivalent environments. Calculate SHA-256 on each output. Investigate differences before claiming reproducibility. No claim of byte-for-byte reproducibility is made.
3. Install on a clean Windows x64 VM. Confirm WebView2 handling, location of the vault, unlock and wrong-key behavior, synthetic import, rollback, PNG, folder stop, full deletion, restart and uninstall. Repeat equivalent checks on macOS and Linux before offering those binaries.
4. Verify the notices for the chosen dependency set, review platform branding, enable private vulnerability reporting and arrange signing and notarization as appropriate. Clearly mark unsigned files.
5. Run the manually dispatched build workflow to collect artifacts. It does not create releases or push tags. Review artifacts before posting them and publish verification hashes from a trusted account only with the owner's explicit authorization.

## GitHub Releases

The repository README is the project home. The Windows build job packages the application as a single NSIS installer. Extract the workflow artifact and attach the setup and its matching SHA256SUMS.txt to a reviewed GitHub Release when authorized. Never upload a vault, export, user profile or private screenshot. The workflows have read-only repository permissions and do not publish anything automatically.

The optional presentation and fictional browser demo can be generated with `npm run site` and opened from `site-dist/index.html` on your machine. No hosting or custom domain is needed. The desktop app and release workflow are independent of this preview.
