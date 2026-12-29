//! Exporta o arquivo aberto no Editor para a pasta Downloads, em .md ou em .pdf.
//! A tela só escolhe o nome: a pasta e a extensão são sempre estas.

use std::fs::{File, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager, WebviewWindow};

const MAX_NAME: usize = 120;

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

/// Tira do nome o que o Windows não aceita, inclusive barras, que mudariam a pasta.
fn safe_name(name: &str) -> String {
    let clean: String = name
        .chars()
        .map(|c| if c.is_control() || r#"<>:"/\|?*"#.contains(c) { '-' } else { c })
        .take(MAX_NAME)
        .collect();
    let clean = clean.trim_matches(|c: char| c == '.' || c.is_whitespace());
    let stem = clean.split('.').next().unwrap_or_default().trim_end().to_uppercase();
    let is_port = (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.chars().count() == 4;
    if clean.is_empty() {
        "arquivo".into()
    } else if is_port || ["CON", "PRN", "AUX", "NUL"].contains(&stem.as_str()) {
        format!("_{clean}")
    } else {
        clean.into()
    }
}

/// Cria "nome.ext" ou, se já existir, "nome (2).ext". Nunca escreve por cima.
fn create(folder: &Path, name: &str, extension: &str) -> Result<(File, PathBuf), String> {
    let name = safe_name(name);
    for number in 1.. {
        let suffix = if number == 1 { String::new() } else { format!(" ({number})") };
        let path = folder.join(format!("{name}{suffix}.{extension}"));
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(file) => return Ok((file, path)),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(text(error)),
        }
    }
    unreachable!()
}

fn file_name(path: &Path) -> String {
    path.file_name().unwrap_or_default().to_string_lossy().into_owned()
}

/// Devolve o nome do arquivo criado.
#[tauri::command(async)]
pub fn export_markdown(app: AppHandle, name: String, content: String) -> Result<String, String> {
    let folder = app.path().download_dir().map_err(text)?;
    let (mut file, path) = create(&folder, &name, "md")?;
    file.write_all(content.as_bytes()).map_err(text)?;
    Ok(file_name(&path))
}

/// Imprime a página atual em PDF. O print.css deixa nela só o arquivo aberto.
#[tauri::command(async)]
pub fn export_pdf(window: WebviewWindow, name: String) -> Result<String, String> {
    let folder = window.path().download_dir().map_err(text)?;
    let (file, path) = create(&folder, &name, "pdf")?;
    drop(file);
    match print(&window, &path) {
        Ok(()) => Ok(file_name(&path)),
        Err(error) => {
            // Não deixa um PDF vazio na pasta.
            let _ = std::fs::remove_file(&path);
            Err(error)
        }
    }
}

#[cfg(windows)]
fn print(window: &WebviewWindow, path: &Path) -> Result<(), String> {
    use std::sync::mpsc::{channel, Sender};
    use std::time::Duration;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2_2, ICoreWebView2_7,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows_core::{Interface, HSTRING};

    let (sender, receiver) = channel::<Result<(), String>>();
    let path = HSTRING::from(path);
    window
        .with_webview(move |webview| {
            let start = |sender: Sender<Result<(), String>>| -> windows_core::Result<()> {
                unsafe {
                    let page = webview.controller().CoreWebView2()?;
                    let environment = page.cast::<ICoreWebView2_2>()?.Environment()?;
                    let settings = environment.cast::<ICoreWebView2Environment6>()?.CreatePrintSettings()?;
                    // Folha A4, em polegadas.
                    settings.SetPageWidth(8.27)?;
                    settings.SetPageHeight(11.69)?;
                    settings.SetMarginTop(0.7)?;
                    settings.SetMarginBottom(0.7)?;
                    settings.SetMarginLeft(0.7)?;
                    settings.SetMarginRight(0.7)?;
                    settings.SetShouldPrintBackgrounds(true)?;
                    let done = PrintToPdfCompletedHandler::create(Box::new(move |result, success| {
                        let _ = sender.send(match result {
                            Ok(()) if success => Ok(()),
                            Ok(()) => Err("O WebView2 não gerou o PDF.".into()),
                            Err(error) => Err(text(error)),
                        });
                        Ok(())
                    }));
                    page.cast::<ICoreWebView2_7>()?.PrintToPdf(&path, &settings, &done)
                }
            };
            if let Err(error) = start(sender.clone()) {
                let _ = sender.send(Err(text(error)));
            }
        })
        .map_err(text)?;
    receiver
        .recv_timeout(Duration::from_secs(60))
        .map_err(|_| "O PDF demorou demais.".to_string())?
}

#[cfg(not(windows))]
fn print(_window: &WebviewWindow, _path: &Path) -> Result<(), String> {
    Err("Exportar em PDF só funciona no Windows.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn name_cannot_leave_the_folder() {
        assert_eq!(safe_name(r"..\..\Startup/x"), "-..-Startup-x");
        assert_eq!(safe_name("24/12: ideias?"), "24-12- ideias-");
        assert_eq!(safe_name(" .. "), "arquivo");
        assert_eq!(safe_name("con"), "_con");
        assert_eq!(safe_name("Reunião de março"), "Reunião de março");
    }

    #[test]
    fn existing_file_is_kept() {
        let folder = std::env::temp_dir().join(format!("mugenos-export-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let (mut first, _) = create(&folder, "nota", "md").unwrap();
        first.write_all(b"antiga").unwrap();
        let (_, second) = create(&folder, "nota", "md").unwrap();
        assert_eq!(file_name(&second), "nota (2).md");
        assert_eq!(std::fs::read(folder.join("nota.md")).unwrap(), b"antiga");
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
