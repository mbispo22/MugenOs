mod database;
mod export;
mod terminal;

use tauri::webview::PageLoadEvent;
use tauri::{Manager, RunEvent};
use terminal::Terminals;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(database::plugin())
        .manage(Terminals::default())
        .invoke_handler(tauri::generate_handler![
            export::export_markdown,
            export::export_pdf,
            terminal::terminal_list,
            terminal::terminal_create,
            terminal::terminal_attach,
            terminal::terminal_write,
            terminal::terminal_resize,
            terminal::terminal_close
        ])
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
