use std::env;
use std::fs;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use corto_solver::io::html_export::generate_solution;
use corto_solver::optimization::config::Config;
use corto_solver::session::Session;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = env::args().skip(1);
    let input_path = args.next().ok_or("Falta la ruta de la instancia.")?;
    let config_path = args.next().ok_or("Falta la ruta de la configuración.")?;
    let json_path = args.next();
    let html_path = args.next();

    let instance = serde_json::from_str(&fs::read_to_string(input_path)?)?;
    let mut config: Config = serde_json::from_str(&fs::read_to_string(&config_path)?)?;
    config.max_run_time.get_or_insert(600);
    let mut session = Session::new(instance, config)?;

    let running = Arc::new(AtomicBool::new(true));
    let signal = Arc::clone(&running);
    ctrlc::set_handler(move || signal.store(false, Ordering::Relaxed))?;

    while running.load(Ordering::Relaxed) && !session.step(50.0).done {}

    let solution = session.best(&config_path);
    if let Some(path) = json_path {
        fs::write(path, serde_json::to_string_pretty(&solution)?)?;
    }
    if let Some(path) = html_path {
        fs::write(path, generate_solution(&solution))?;
    }
    Ok(())
}
