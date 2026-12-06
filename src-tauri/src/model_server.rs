use serde::Serialize;
use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    net::{Ipv4Addr, TcpListener},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
};
use tauri::State;

const HOST: Ipv4Addr = Ipv4Addr::LOCALHOST;
const PORT: u16 = 18080;
const MODEL_NAME: &str = "qwen3.5-9b-Q4_K_M.gguf";
pub const MODEL_ALIAS: &str = "stas-qwen";

pub fn server_url(route: &str) -> String {
    format!("http://{HOST}:{PORT}{route}")
}

#[derive(Clone, Default)]
pub struct ModelServer(Arc<Mutex<Option<ServerProcess>>>);

struct ServerProcess {
    child: Child,
    log: File,
}

impl Drop for ServerProcess {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl ModelServer {
    pub fn stop(&self) -> Result<(), String> {
        let mut process = self.0.lock().map_err(|e| e.to_string())?;
        *process = None;
        Ok(())
    }

    fn start(&self, executable: &Path, model: &Path) -> Result<(), String> {
        let executable = if executable == Path::new("llama-server") {
            default_executable()
        } else {
            executable.to_owned()
        };
        let mut running = self.0.lock().map_err(|e| e.to_string())?;
        if let Some(process) = running.as_mut()
            && process
                .child
                .try_wait()
                .map_err(|e| e.to_string())?
                .is_none()
        {
            return Ok(());
        }
        *running = None;
        if model.file_name().is_none_or(|name| name != MODEL_NAME) || !model.is_file() {
            return Err(format!("Select {MODEL_NAME}."));
        }
        if executable != Path::new("llama-server")
            && (!executable.is_absolute() || !executable.is_file())
        {
            return Err("Select the llama-server executable.".into());
        }
        let port = TcpListener::bind((HOST, PORT))
            .map_err(|e| format!("Port {PORT} is unavailable ({e})."))?;
        drop(port);
        let log = tempfile::tempfile().map_err(|e| e.to_string())?;
        let stdout = log.try_clone().map_err(|e| e.to_string())?;
        let stderr = log.try_clone().map_err(|e| e.to_string())?;
        let child = Command::new(&executable)
            .arg("--model")
            .arg(model)
            .args([
                "--alias",
                MODEL_ALIAS,
                "--host",
                &HOST.to_string(),
                "--port",
                &PORT.to_string(),
                "--ctx-size",
                "16384",
                "--parallel",
                "1",
            ])
            .stdin(Stdio::null())
            .stdout(stdout)
            .stderr(stderr)
            .spawn()
            .map_err(|e| {
                if e.kind() == std::io::ErrorKind::NotFound {
                    format!("Could not find {}. Install llama.cpp or select its llama-server executable with Browse.", executable.display())
                } else {
                    format!("Could not start {} ({e}).", executable.display())
                }
            })?;
        *running = Some(ServerProcess { child, log });
        Ok(())
    }

    fn status(&self) -> Result<ServerStatus, String> {
        let mut running = self.0.lock().map_err(|e| e.to_string())?;
        let Some(process) = running.as_mut() else {
            return Ok(ServerStatus::Stopped);
        };
        if let Some(exit) = process.child.try_wait().map_err(|e| e.to_string())? {
            let log = &mut process.log;
            let size = log.metadata().map_err(|e| e.to_string())?.len();
            log.seek(SeekFrom::Start(size.saturating_sub(8 * 1024)))
                .map_err(|e| e.to_string())?;
            let mut tail = Vec::new();
            log.read_to_end(&mut tail).map_err(|e| e.to_string())?;
            return Ok(ServerStatus::Failed {
                detail: format!("{exit}\n{}", String::from_utf8_lossy(&tail)),
            });
        }
        let ready = Command::new("curl")
            .args([
                "--disable",
                "--silent",
                "--fail",
                "--noproxy",
                "*",
                "--max-time",
                "1",
            ])
            .arg(server_url("/health"))
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|e| format!("Could not start curl ({e})."))?
            .success();
        Ok(if ready {
            ServerStatus::Ready
        } else {
            ServerStatus::Starting
        })
    }
}

#[derive(Serialize)]
pub struct ServerDefaults {
    executable: PathBuf,
    model: Option<PathBuf>,
}

#[derive(Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum ServerStatus {
    Stopped,
    Starting,
    Ready,
    Failed { detail: String },
}

fn find_project_file(relative_path: &Path) -> Option<PathBuf> {
    std::env::current_dir()
        .ok()
        .into_iter()
        .chain(std::env::current_exe().ok())
        .find_map(|path| {
            path.ancestors()
                .map(|dir| dir.join(relative_path))
                .find(|file| file.is_file())
        })
}

fn default_executable() -> PathBuf {
    find_project_file(Path::new("runtime.local/llama-server"))
        .or_else(|| {
            [
                "/opt/homebrew/bin/llama-server",
                "/usr/local/bin/llama-server",
            ]
            .into_iter()
            .map(PathBuf::from)
            .find(|path| path.is_file())
        })
        .unwrap_or_else(|| PathBuf::from("llama-server"))
}

#[tauri::command]
pub fn model_server_defaults() -> ServerDefaults {
    ServerDefaults {
        executable: default_executable(),
        model: find_project_file(&Path::new("models").join(MODEL_NAME)),
    }
}

#[tauri::command]
pub async fn start_model_server(
    server: State<'_, ModelServer>,
    executable: PathBuf,
    model: PathBuf,
) -> Result<(), String> {
    let server = server.inner().clone();
    crate::worker(move || server.start(&executable, &model)).await
}

#[tauri::command]
pub async fn stop_model_server(server: State<'_, ModelServer>) -> Result<(), String> {
    let server = server.inner().clone();
    crate::worker(move || server.stop()).await
}

#[tauri::command]
pub async fn model_server_status(server: State<'_, ModelServer>) -> Result<ServerStatus, String> {
    let server = server.inner().clone();
    crate::worker(move || server.status()).await
}
