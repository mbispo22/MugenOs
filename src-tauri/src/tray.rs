//! Ícone ao lado do relógio do Windows. O X da janela só a esconde, para os alarmes
//! e o backup das 23h continuarem. O app fecha de verdade por "Fechar", no menu do ícone.

use std::fs;
use std::path::PathBuf;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager, Window, WindowEvent};

/// O Windows abre o app com este argumento ao ligar o computador: só o ícone aparece.
pub const HIDDEN: &str = "--oculto";
/// Fecha o app que já está aberto, como o "Fechar" do ícone.
const QUIT: &str = "--fechar";

pub fn setup(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Abrir MugenOs", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Fechar", true, None::<&str>)?;
    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("MugenOs")
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;

    let reopening = fs::remove_file(marker(app.handle())?).is_ok();
    if reopening || !std::env::args().any(|arg| arg == HIDDEN) {
        show(app.handle());
    }
    Ok(())
}

pub fn show(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else { return };
    // Abrir pelo ícone vale como abrir o app: a página inicial mostra outra passagem.
    let opened = match window.is_visible() {
        Ok(false) => app.emit("window-opened", ()),
        _ => Ok(()),
    };
    for result in [window.show(), window.unminimize(), window.set_focus(), opened] {
        if let Err(error) = result {
            eprintln!("Não foi possível mostrar a janela: {error}");
        }
    }
}

/// Se a janela está escondida ou minimizada, para poder voltar a ficar assim.
pub fn away(app: &AppHandle) -> Option<&'static str> {
    let window = app.get_webview_window("main")?;
    if !window.is_visible().unwrap_or(true) {
        Some("hidden")
    } else if window.is_minimized().unwrap_or(false) {
        Some("minimized")
    } else {
        None
    }
}

/// Quem abriu o campo de busca de outro programa e desistiu volta para ele.
#[tauri::command]
pub fn window_put_back(window: Window, minimized: bool) -> Result<(), String> {
    if minimized { window.minimize() } else { hide(&window) }.map_err(|error| error.to_string())
}

fn hide(window: &Window) -> tauri::Result<()> {
    window.hide()?;
    // Sem o foco, a janela se esconde sem nenhum outro aviso para a página.
    if let Err(error) = window.emit("window-hidden", ()) {
        eprintln!("Não foi possível avisar que a janela se escondeu: {error}");
    }
    Ok(())
}

pub fn on_second_launch(app: &AppHandle, args: &[String]) {
    let has = |name: &str| args.iter().any(|arg| arg == name);
    if has(QUIT) {
        app.exit(0);
    } else if !has(HIDDEN) {
        show(app);
    }
}

pub fn hide_on_close(window: &Window, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = event {
        // Se não der para esconder, fechar é melhor que um X que não faz nada.
        if hide(window).is_ok() {
            api.prevent_close();
        }
    }
}

fn marker(app: &AppHandle) -> tauri::Result<PathBuf> {
    Ok(app.path().app_config_dir()?.join("abrir-janela"))
}

/// Atualizar e restaurar abrem o app de novo com os mesmos argumentos. Sem esta marca,
/// quem o ligou junto com o Windows ficaria sem a janela depois de clicar no botão.
#[tauri::command]
pub fn reopen_visible(app: AppHandle) -> Result<(), String> {
    let path = marker(&app).map_err(|error| error.to_string())?;
    fs::write(path, "").map_err(|error| error.to_string())
}
