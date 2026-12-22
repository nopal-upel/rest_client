//! Build the browser bundle without a JS bundler.
use std::{env, error::Error, fs, path::Path, process::Command};

fn run(cmd: &mut Command) -> Result<(), Box<dyn Error>> {
    let status = cmd.status().map_err(|e| format!("{cmd:?}: {e}"))?;
    if !status.success() {
        return Err(format!("{cmd:?} failed with {status}").into());
    }
    Ok(())
}

fn copy_dir(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let dest = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &dest)?;
        } else {
            fs::copy(entry.path(), dest)?;
        }
    }
    Ok(())
}

// The prebuilt output keeps Vercel hosting optional. The API runs on Axum.
fn vercel_output(origin: &str) -> Result<(), Box<dyn Error>> {
    let host = origin
        .trim_end_matches('/')
        .strip_prefix("https://")
        .filter(|s| {
            !s.is_empty()
                && s.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'))
        })
        .ok_or("Expected an HTTPS origin, e.g. https://api.example.org")?;
    let out = Path::new(".vercel/output");
    copy_dir(Path::new("dist"), &out.join("static"))?;
    let config = r#"{
  "version": 3,
  "routes": [
    {"src": "/api/(.*)", "dest": "https://__HOST__/api/$1"},
    {"src": "/health", "dest": "https://__HOST__/health"},
    {"handle": "filesystem"},
    {"src": "/(.*)", "dest": "/index.html"}
  ]
}"#;
    fs::write(out.join("config.json"), config.replace("__HOST__", host))?;
    Ok(())
}

fn main() -> Result<(), Box<dyn Error>> {
    env::set_current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap())?;
    if env::args().nth(1).as_deref() == Some("desktop") {
        let local = Path::new("target/tools/tauri/node_modules/.bin/tauri");
        let mut command = if local.is_file() {
            Command::new(local)
        } else {
            let mut cargo = Command::new(env!("CARGO"));
            cargo.arg("tauri");
            cargo
        };
        return run(command.arg("build").args(env::args().skip(2)));
    }
    let target = env::var_os("CARGO_TARGET_DIR").unwrap_or_else(|| "target".into());
    let target = Path::new(&target);
    let bindgen = target
        .join("tools")
        .join(format!("wasm-bindgen{}", env::consts::EXE_SUFFIX));
    let hls = Path::new("node_modules/hls.js/dist/hls.min.js");
    if !hls.exists() {
        return Err("Install hls.js with pnpm install --frozen-lockfile first".into());
    }
    run(Command::new(env!("CARGO")).args([
        "build",
        "--locked",
        "-p",
        "plix-web",
        "--target",
        "wasm32-unknown-unknown",
        "--release",
    ]))?;
    let mut cmd = Command::new(if bindgen.is_file() {
        &bindgen
    } else {
        Path::new("wasm-bindgen")
    });
    run(cmd
        .args([
            "--target",
            "web",
            "--no-typescript",
            "--out-dir",
            "dist",
            "--out-name",
            "plix",
        ])
        .arg(target.join("wasm32-unknown-unknown/release/plix_web.wasm")))?;
    copy_dir(Path::new("public"), Path::new("dist"))?;
    fs::copy("index.html", "dist/index.html")?;
    fs::copy("plix-web/style.css", "dist/style.css")?;
    fs::copy(hls, "dist/hls.min.js")?;
    fs::copy("node_modules/hls.js/LICENSE", "dist/hls.LICENSE.txt")?;
    use std::hash::{DefaultHasher, Hasher};
    let mut version = DefaultHasher::new();
    for path in [
        "index.html",
        "boot.js",
        "plix.js",
        "plix_bg.wasm",
        "style.css",
        "hls.min.js",
        "sw.js",
        "manifest.webmanifest",
    ] {
        version.write(&fs::read(Path::new("dist").join(path))?);
    }
    let worker = fs::read_to_string("public/sw.js")?;
    fs::write(
        "dist/sw.js",
        worker.replace("__BUNDLE__", &format!("{:x}", version.finish())),
    )?;
    if env::args().nth(1).as_deref() == Some("vercel") {
        vercel_output(
            &env::args()
                .nth(2)
                .ok_or("Pass the HTTPS origin of the Plix server")?,
        )?;
    }
    Ok(())
}
