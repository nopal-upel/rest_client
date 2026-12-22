use plix_server::{ServerConfig, bind, serve};
use tracing_subscriber::{EnvFilter, fmt};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let command = std::env::args().nth(1);
    if command.as_deref() == Some("hash-password") {
        let mut line = String::new();
        std::io::stdin().read_line(&mut line)?;
        let password = line.trim_end_matches(['\n', '\r']);
        if password.is_empty() {
            return Err("Password cannot be empty".into());
        }
        println!("{}", plix_server::auth::hash_password(password));
        return Ok(());
    }
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    fmt().json().with_env_filter(filter).init();
    let root = std::env::current_dir()?;
    let mut cfg = ServerConfig::load(root.clone(), &root, false)?;
    cfg.dev = command.as_deref() == Some("--dev");
    let (listener, app) = bind(&cfg).await?;
    serve(listener, app).await?;
    Ok(())
}
