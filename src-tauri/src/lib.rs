mod backup;
mod cloud;
mod database;
mod export;
mod terminal;
mod tray;

use tauri::webview::PageLoadEvent;
use tauri::{Manager, RunEvent};
use tauri_plugin_autostart::MacosLauncher;
use terminal::Terminals;

pub fn run() {
    tauri::Builder::default()
        // Precisa ser o primeiro: uma segunda cópia do app só avisa a que já está aberta e sai.
        .plugin(tauri_plugin_single_instance::init(|app, args, _| tray::on_second_launch(app, &args)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![tray::HIDDEN])))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(database::plugin())
        .plugin(tauri_plugin_dialog::init())
        .manage(Terminals::default())
        .manage(backup::Busy::default())
        .invoke_handler(tauri::generate_handler![
            tray::reopen_visible,
            export::export_markdown,
            export::export_pdf,
            terminal::terminal_list,
            terminal::terminal_create,
            terminal::terminal_attach,
            terminal::terminal_write,
            terminal::terminal_resize,
            terminal::terminal_close,
            backup::backup_list,
            backup::backup_pick,
            backup::backup_reveal,
            backup::backup_restore,
            cloud::cloud_status,
            cloud::cloud_open_page,
            cloud::cloud_connect,
            cloud::cloud_disconnect,
            cloud::backup_create,
            cloud::cloud_list,
            cloud::cloud_download
        ])
        .setup(|app| Ok(tray::setup(app)?))
        .on_window_event(tray::hide_on_close)
        .on_page_load(|webview, payload| {
            // Ao trocar de página os shells continuam, mas a tela antiga já não existe.
            if payload.event() == PageLoadEvent::Started {
                webview.state::<Terminals>().detach_all();
            }
        })
        .build(tauri::generate_context!())
        .expect("não foi possível iniciar o MugenOs")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.state::<Terminals>().close_all();
            }
        });
}
