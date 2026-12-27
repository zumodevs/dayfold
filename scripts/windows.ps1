# Run in a new PowerShell process from the project root.
param([ValidateSet("build","test","dev")][string]$Action="build")
$ErrorActionPreference="Stop"
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$features=@("--features","vendored")
if ($env:DAYFOLD_TOOLCHAIN) {
    $local=(Resolve-Path -LiteralPath $env:DAYFOLD_TOOLCHAIN).Path
    $env:CARGO_HOME=Join-Path $local "cargo"
    $env:RUSTUP_HOME=Join-Path $local "rustup"
    $env:OPENSSL_DIR=Join-Path $local "mingw64"
    $env:Path="$local\cargo\bin;$local\w64devkit\bin;$env:Path"
    $features=@()
}
if (!(Test-Path -LiteralPath node_modules)) {
    npm.cmd ci
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
switch ($Action) {
    "dev" { npm.cmd run tauri dev -- @features }
    "test" {
        npm.cmd test
        if ($LASTEXITCODE) { exit $LASTEXITCODE }
        npm.cmd run build
        if ($LASTEXITCODE) { exit $LASTEXITCODE }
        cargo test --release --locked --manifest-path src-tauri/Cargo.toml @features
    }
    "build" { npm.cmd run tauri build -- --bundles nsis @features }
}
exit $LASTEXITCODE