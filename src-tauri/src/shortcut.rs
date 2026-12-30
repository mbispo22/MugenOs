//! Ctrl+Alt+K em qualquer programa do Windows: mostra a janela já no campo de buscar ou criar.
//! Só Ctrl+K tiraria esse atalho de outros programas, como o VS Code e o navegador.

use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Emitter, Wry};
use tauri_plugin_global_shortcut::{Builder, Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::tray;

fn shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyK)
}

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new()
        .with_handler(|app, _, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            let before = tray::away(app);
            tray::show(app);
            if let Err(error) = app.emit("open-palette", before) {
                eprintln!("Não foi possível abrir o campo de busca: {error}");
            }
        })
        .build()
}

/// A página chama ao abrir e nas Configurações, porque a escolha fica no banco.
#[tauri::command]
pub fn shortcut_set(app: AppHandle, on: bool) -> Result<(), String> {
    let shortcuts = app.global_shortcut();
    if shortcuts.is_registered(shortcut()) == on {
        return Ok(());
    }
    if on { shortcuts.register(shortcut()) } else { shortcuts.unregister(shortcut()) }.map_err(|error| error.to_string())
}
