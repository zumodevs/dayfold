# Contribute to Dayfold

Start with the [build guide](docs/install.md), [design notes](docs/architecture.md) and [code of conduct](CODE_OF_CONDUCT.md). Small improvements to translations, keyboard access, export compatibility and tests are welcome.

1. Reproduce the problem with the built-in demo or a tiny, entirely fictional fixture.
2. Keep the change focused. Avoid network calls, extra permissions and raw diagnostic output. Explain the effect on previously imported data and give a migration plan for schema changes.
3. Add a regression test. Follow the [connector guide](docs/connectors.md) for new sources. For a locale, extend Lang and the selector, add translations to the useText resolver keyed by English source strings and test date, number and plural conventions. Keep English as fallback.
4. Run `npm run format`, `cargo fmt --manifest-path src-tauri/Cargo.toml`, the tests in the README and both dependency scans. Include screenshots for visual changes, using only the demo.
5. Explain the observed behavior, intended behavior, limitations and checks in your pull request. Never attach a real ZIP, vault, token, private screenshot or a path containing a username.

Contributions are distributed under the project MIT license. Report sensitive problems privately using [SECURITY.md](SECURITY.md).