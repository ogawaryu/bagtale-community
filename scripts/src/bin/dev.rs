//! Local development: checks that PostgreSQL and Redis are up (`docker compose up -d postgres redis`),
//! then runs the backend and the frontend on the host.
//!
//! Run from the repository root with `yarn dev`, i.e.
//! `cargo run --manifest-path scripts/Cargo.toml --bin dev`.

use adventure_scripts::read_env_file;
use anyhow::{Context, Result, bail};
use std::net::{SocketAddr, TcpStream};
use std::path::Path;
use std::process::{Command, ExitCode};
use std::time::Duration;

/// The apps need these before they start. They run from compose.yml.
const DATABASES: [(&str, u16); 2] = [("PostgreSQL", 5432), ("Redis", 6379)];

/// The optional local model (LLM_URL): only "Gerar com IA" needs it.
const MODEL_PORT: u16 = 8081;

/// Every app runs through `concurrently`, which prefixes and colors their logs.
const APPS: [(&str, &str, &str); 2] = [
    ("backend", "blue", "npm --prefix backend run start:dev"),
    ("frontend", "magenta", "npm --prefix frontend run dev"),
];

fn main() -> ExitCode {
    match run() {
        Ok(code) => code,
        Err(error) => {
            eprintln!("{error:#}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<ExitCode> {
    let env_file = Path::new(".env");
    if !env_file.exists() {
        bail!("Missing .env — run `cp .env.example .env` first.");
    }
    // Ctrl+C reaches the whole process group: let the children exit.
    ctrlc::set_handler(|| {}).context("installing the Ctrl+C handler")?;

    // Like dotenv, variables already set in the shell win over the file.
    let mut vars: Vec<_> = read_env_file(env_file)?
        .into_iter()
        .filter(|(name, _)| std::env::var_os(name).is_none())
        .collect();
    // The apps run on the host, so they reach the containers through the published ports.
    vars.push(("DATABASE_HOST".into(), "localhost".into()));

    for (name, port) in DATABASES {
        if !answers(port) {
            bail!(
                "{name} isn't answering on localhost:{port}. Start it first: \
                 `docker compose up -d postgres redis`."
            );
        }
    }
    if !answers(MODEL_PORT) {
        println!(
            "No local model on localhost:{MODEL_PORT}: \"Gerar com IA\" stays off until \
             `docker compose --profile ai up -d llm`."
        );
    }

    let names = APPS.map(|(name, ..)| name).join(",");
    let colors = APPS.map(|(_, color, _)| color).join(",");
    let status = Command::new("npx")
        .args(["concurrently", "-k", "-n", &names, "-c", &colors])
        .args(APPS.map(|(.., command)| command))
        .envs(vars)
        .status()
        .context("running concurrently")?;
    Ok(exit_code(status.code()))
}

/// Whether something listens on that port of this machine.
fn answers(port: u16) -> bool {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&address, Duration::from_secs(2)).is_ok()
}

fn exit_code(code: Option<i32>) -> ExitCode {
    // No code means a signal ended the process, e.g. Ctrl+C.
    ExitCode::from(code.map_or(0, |code| u8::try_from(code).unwrap_or(1)))
}
