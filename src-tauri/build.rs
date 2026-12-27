fn main() {
    if std::env::var("TARGET").unwrap().ends_with("windows-gnu") {
        for lib in ["ws2_32", "crypt32", "bcrypt", "advapi32", "user32"] {
            println!("cargo:rustc-link-arg=-l{lib}");
        }
    }
    tauri_build::build()
}
