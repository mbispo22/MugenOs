//! Shells abertos pelo app. Eles vivem aqui, e não na página, para continuarem
//! rodando quando a pessoa vai para Projetos ou para o Editor e volta.

use std::collections::BTreeMap;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;

use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager, State};

const MAX_HISTORY: usize = 256 * 1024;
const MAX_TERMINALS: usize = 20;

/// Saída em bytes puros; o fim do shell chega como o JSON `"exit"`.
type Output = Channel<InvokeResponseBody>;

#[derive(Clone, Serialize)]
pub struct TerminalInfo {
    id: u32,
    title: String,
}

/// O que a thread de leitura e a página dividem.
struct Screen {
    history: Vec<u8>,
    output: Option<Output>,
}

impl Screen {
    fn push(&mut self, bytes: &[u8]) {
        self.history.extend_from_slice(bytes);
        // Corta só ao dobrar o limite, para não mover a memória a cada leitura.
        if self.history.len() > MAX_HISTORY * 2 {
            let cut = self.history.len() - MAX_HISTORY;
            // Começa numa linha inteira, para não partir um código de cor.
            let line = self.history[cut..].iter().position(|&b| b == b'\n');
            self.history.drain(..cut + line.map_or(0, |at| at + 1));
        }
        if let Some(output) = &self.output {
            let _ = output.send(InvokeResponseBody::Raw(bytes.to_vec()));
        }
    }
}

struct Terminal {
    title: String,
    master: Box<dyn MasterPty + Send>,
    writer: Arc<Mutex<Box<dyn Write + Send>>>,
    killer: Box<dyn ChildKiller + Send + Sync>,
    screen: Arc<Mutex<Screen>>,
}

#[derive(Default)]
struct Registry {
    last_id: u32,
    open: BTreeMap<u32, Terminal>,
}

#[derive(Clone, Default)]
pub struct Terminals(Arc<Mutex<Registry>>);

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        cols: cols.max(2),
        rows: rows.max(1),
        pixel_width: 0,
        pixel_height: 0,
    }
}

impl Terminals {
    fn list(&self) -> Vec<TerminalInfo> {
        let registry = lock(&self.0);
        let info = |(&id, terminal): (&u32, &Terminal)| TerminalInfo {
            id,
            title: terminal.title.clone(),
        };
        registry.open.iter().map(info).collect()
    }

    fn create(&self, cwd: PathBuf, cols: u16, rows: u16, output: Output) -> Result<TerminalInfo, String> {
        let mut registry = lock(&self.0);
        if registry.open.len() >= MAX_TERMINALS {
            return Err(format!("Limite de {MAX_TERMINALS} terminais abertos."));
        }

        let pair = native_pty_system().openpty(size(cols, rows)).map_err(text)?;
        let (shell, title) = default_shell();
        let mut command = CommandBuilder::new(shell);
        command.cwd(cwd);
        command.env("TERM_PROGRAM", "MugenOs");
        command.env("COLORTERM", "truecolor");
        #[cfg(not(windows))]
        command.env("TERM", "xterm-256color");

        let mut reader = pair.master.try_clone_reader().map_err(text)?;
        let writer = pair.master.take_writer().map_err(text)?;
        let mut child = pair.slave.spawn_command(command).map_err(text)?;
        drop(pair.slave);

        registry.last_id += 1;
        let id = registry.last_id;
        let screen = Arc::new(Mutex::new(Screen {
            history: Vec::new(),
            output: Some(output),
        }));
        registry.open.insert(
            id,
            Terminal {
                title: title.clone(),
                master: pair.master,
                writer: Arc::new(Mutex::new(writer)),
                killer: child.clone_killer(),
                screen: screen.clone(),
            },
        );
        drop(registry);

        let reading = screen.clone();
        thread::spawn(move || {
            let mut buffer = [0; 16 * 1024];
            while let Ok(count @ 1..) = reader.read(&mut buffer) {
                lock(&reading).push(&buffer[..count]);
            }
        });

        // No Windows a leitura só termina quando o terminal é descartado, então
        // quem percebe o fim do shell é esta espera.
        let terminals = self.clone();
        thread::spawn(move || {
            let _ = child.wait();
            let finished = lock(&terminals.0).open.remove(&id);
            drop(finished);
            if let Some(output) = lock(&screen).output.take() {
                let _ = output.send(InvokeResponseBody::Json("\"exit\"".into()));
            }
        });

        Ok(TerminalInfo { id, title })
    }

    /// Liga uma página nova a um shell aberto. A primeira mensagem é o histórico.
    fn attach(&self, id: u32, output: Output) -> Result<(), String> {
        let registry = lock(&self.0);
        let terminal = registry.open.get(&id).ok_or("Este terminal já foi fechado.")?;
        let mut screen = lock(&terminal.screen);
        output
            .send(InvokeResponseBody::Raw(screen.history.clone()))
            .map_err(text)?;
        screen.output = Some(output);
        Ok(())
    }

    pub fn detach_all(&self) {
        for terminal in lock(&self.0).open.values() {
            lock(&terminal.screen).output = None;
        }
    }

    fn write(&self, id: u32, data: &str) -> Result<(), String> {
        // Solta a lista antes de escrever: um shell ocupado não trava os outros.
        let Some(writer) = lock(&self.0).open.get(&id).map(|t| t.writer.clone()) else {
            return Ok(());
        };
        let mut writer = lock(&writer);
        writer.write_all(data.as_bytes()).and_then(|()| writer.flush()).map_err(text)
    }

    fn resize(&self, id: u32, cols: u16, rows: u16) -> Result<(), String> {
        match lock(&self.0).open.get(&id) {
            Some(terminal) => terminal.master.resize(size(cols, rows)).map_err(text),
            None => Ok(()),
        }
    }

    fn close(&self, id: u32) {
        if let Some(terminal) = lock(&self.0).open.get_mut(&id) {
            let _ = terminal.killer.kill();
        }
    }

    pub fn close_all(&self) {
        for terminal in lock(&self.0).open.values_mut() {
            let _ = terminal.killer.kill();
        }
    }
}

#[cfg(windows)]
fn default_shell() -> (PathBuf, String) {
    // PowerShell 7, se instalado; senão, o que já vem com o Windows.
    let path = std::env::var_os("PATH").unwrap_or_default();
    let shell = std::env::split_paths(&path)
        .map(|folder| folder.join("pwsh.exe"))
        .find(|candidate| candidate.exists())
        .unwrap_or_else(|| "powershell.exe".into());
    (shell, "PowerShell".into())
}

#[cfg(not(windows))]
fn default_shell() -> (PathBuf, String) {
    let shell = PathBuf::from(std::env::var_os("SHELL").unwrap_or_else(|| "/bin/bash".into()));
    let title = shell.file_name().unwrap_or_default().to_string_lossy().into_owned();
    (shell, title)
}

#[tauri::command]
pub fn terminal_list(terminals: State<'_, Terminals>) -> Vec<TerminalInfo> {
    terminals.list()
}

#[tauri::command(async)]
pub fn terminal_create(
    app: AppHandle,
    terminals: State<'_, Terminals>,
    cols: u16,
    rows: u16,
    output: Output,
) -> Result<TerminalInfo, String> {
    let home = app.path().home_dir().map_err(text)?;
    terminals.create(home, cols, rows, output)
}

#[tauri::command]
pub fn terminal_attach(terminals: State<'_, Terminals>, id: u32, output: Output) -> Result<(), String> {
    terminals.attach(id, output)
}

// Síncrono de propósito: as teclas precisam chegar ao shell na ordem digitada.
#[tauri::command]
pub fn terminal_write(terminals: State<'_, Terminals>, id: u32, data: String) -> Result<(), String> {
    terminals.write(id, &data)
}

#[tauri::command]
pub fn terminal_resize(terminals: State<'_, Terminals>, id: u32, cols: u16, rows: u16) -> Result<(), String> {
    terminals.resize(id, cols, rows)
}

#[tauri::command]
pub fn terminal_close(terminals: State<'_, Terminals>, id: u32) {
    terminals.close(id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::{channel, Receiver};
    use std::time::Duration;

    fn listen() -> (Output, Receiver<Vec<u8>>) {
        let (sender, receiver) = channel();
        let output = Channel::new(move |body| {
            let _ = sender.send(match body {
                InvokeResponseBody::Raw(bytes) => bytes,
                InvokeResponseBody::Json(json) => json.into_bytes(),
            });
            Ok(())
        });
        (output, receiver)
    }

    fn read_until(receiver: &Receiver<Vec<u8>>, expected: &str) {
        read_answering(receiver, expected, |_| {});
    }

    /// Lê até achar o texto, entregando cada trecho a quem precisa responder ao shell.
    fn read_answering(receiver: &Receiver<Vec<u8>>, expected: &str, answer: impl Fn(&str)) {
        let mut seen = String::new();
        while !seen.contains(expected) {
            let bytes = receiver
                .recv_timeout(Duration::from_secs(30))
                .unwrap_or_else(|_| panic!("não achei {expected:?} em {seen:?}"));
            let chunk = String::from_utf8_lossy(&bytes);
            answer(&chunk);
            seen.push_str(&chunk);
        }
    }

    #[test]
    fn shell_survives_page_change_and_reports_exit() {
        let terminals = Terminals::default();
        let (output, receiver) = listen();
        let id = terminals.create(std::env::temp_dir(), 80, 24, output).unwrap().id;

        // O resultado (42) não aparece no comando digitado, então prova que ele rodou.
        terminals.write(id, "echo \"mugen$(40+2)\"\r".replace("40+2", sum()).as_str()).unwrap();
        // O ConPTY pergunta a posição do cursor ao abrir. No histórico a pergunta se
        // repete, mas responder de novo viraria texto digitado no shell.
        read_answering(&receiver, "mugen42", |chunk| {
            if chunk.contains("\x1b[6n") {
                terminals.write(id, "\x1b[1;1R").unwrap();
            }
        });

        terminals.detach_all();
        let (output, receiver) = listen();
        terminals.attach(id, output).unwrap();
        read_until(&receiver, "mugen42");

        terminals.resize(id, 100, 30).unwrap();
        terminals.write(id, "exit\r").unwrap();
        read_until(&receiver, "\"exit\"");
        assert!(terminals.list().is_empty());
    }

    #[test]
    fn close_ends_the_shell() {
        let terminals = Terminals::default();
        let (output, receiver) = listen();
        let id = terminals.create(std::env::temp_dir(), 80, 24, output).unwrap().id;
        terminals.close(id);
        read_until(&receiver, "\"exit\"");
        assert!(terminals.list().is_empty());
    }

    #[test]
    fn history_is_limited() {
        let mut screen = Screen { history: Vec::new(), output: None };
        for _ in 0..MAX_HISTORY {
            screen.push(b"linha\r\n");
        }
        assert!(screen.history.len() <= MAX_HISTORY * 2);
        assert!(screen.history.starts_with(b"linha"));
    }

    fn sum() -> &'static str {
        if cfg!(windows) {
            "40+2"
        } else {
            "expr 40 + 2"
        }
    }
}
