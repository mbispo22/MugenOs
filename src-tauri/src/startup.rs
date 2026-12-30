//! "Iniciar com o Windows", nas Configurações. O próprio Windows guarda a escolha.

use auto_launch::{AutoLaunch, AutoLaunchBuilder, WindowsEnableMode};

use crate::tray::HIDDEN;

/// Vale só para o usuário atual, mesmo com o app aberto como administrador. Uma entrada para
/// todos os usuários não poderia ser desligada depois sem ser administrador.
fn entry() -> Result<AutoLaunch, String> {
    let app = std::env::current_exe().map_err(|error| error.to_string())?;
    AutoLaunchBuilder::new()
        .set_app_name("MugenOs")
        .set_app_path(&app.display().to_string())
        .set_args(&[HIDDEN])
        .set_windows_enable_mode(WindowsEnableMode::CurrentUser)
        .build()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn startup_enabled() -> Result<bool, String> {
    entry()?.is_enabled().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn startup_set(on: bool) -> Result<(), String> {
    let entry = entry()?;
    if on { entry.enable() } else { entry.disable() }.map_err(|error| error.to_string())
}
