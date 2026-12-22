#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use plix_server::{ServerConfig, bind, serve};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let (base, config) = if cfg!(debug_assertions) {
                let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
                (root.clone(), root)
            } else {
                (app.path().resource_dir()?, app.path().app_config_dir()?)
            };
            if !base.join("dist/index.html").is_file() || !base.join("dist/plix_bg.wasm").is_file()
            {
                return Err("Plix web bundle missing. Run cargo run -p xtask first.".into());
            }
            let cfg = ServerConfig::load(base, &config, true)?;
            let (listener, router) = tauri::async_runtime::block_on(bind(&cfg))?;
            let url = format!("http://{}/", listener.local_addr()?).parse()?;
            tauri::async_runtime::spawn(async move {
                if let Err(e) = serve(listener, router).await {
                    eprintln!("Plix server: {e}");
                }
            });
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("Plix")
                .inner_size(1400., 900.)
                .min_inner_size(900., 600.)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Unable to start Plix");
}
