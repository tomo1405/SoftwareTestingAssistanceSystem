import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useState } from "react";

export type ServerStatus = { state: "stopped" | "starting" | "ready" } | { state: "failed"; detail: string };

const labels = { stopped: "Stopped", starting: "Loading model…", ready: "Ready", failed: "Startup failed" };

export function ModelServer({ status, setStatus, busy }: {
  status: ServerStatus;
  setStatus: (status: ServerStatus) => void;
  busy: boolean;
}) {
  const [executable, setExecutable] = useState(() => localStorage.getItem("llama-executable") ?? "");
  const [model, setModel] = useState(() => localStorage.getItem("llama-model") ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const running = status.state === "starting" || status.state === "ready";

  useEffect(() => {
    invoke<{ executable: string; model: string | null }>("model_server_defaults").then((defaults) => {
      setExecutable((value) => value && value !== "llama-server" ? value : defaults.executable);
      setModel((value) => value || defaults.model || "");
    }).catch((failure) => setError(String(failure)));
  }, []);

  useEffect(() => {
    if (!running || pending) return;
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const next = await invoke<ServerStatus>("model_server_status");
        if (!active) return;
        setStatus(next);
        if (next.state === "starting" || next.state === "ready") {
          timer = window.setTimeout(refresh, 1500);
        }
      } catch (failure) {
        if (active) setError(String(failure));
      }
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [pending, running, setStatus]);

  async function choose(isModel: boolean) {
    setError("");
    try {
      const path = await open({
        title: isModel ? "Select the Qwen3.5 9B Q4_K_M GGUF" : "Select the llama-server executable",
        filters: isModel ? [{ name: "GGUF", extensions: ["gguf"] }] : undefined,
        multiple: false,
      });
      if (path) {
        if (isModel) setModel(path);
        else setExecutable(path);
      }
    } catch (failure) {
      setError(String(failure));
    }
  }

  async function toggle() {
    setPending(true);
    setError("");
    try {
      if (running) {
        await invoke("stop_model_server");
        setStatus({ state: "stopped" });
      } else {
        await invoke("start_model_server", { executable: executable.trim(), model: model.trim() });
        setStatus({ state: "starting" });
        localStorage.setItem("llama-executable", executable.trim());
        localStorage.setItem("llama-model", model.trim());
      }
    } catch (failure) {
      setError(String(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="model-settings" aria-labelledby="model-title">
      <div className="panel-heading">
        <h2 id="model-title">llama-server</h2>
        <span role="status">{labels[status.state]}</span>
        <button className={running ? "remove" : "primary"} onClick={toggle}
          disabled={busy || pending || (!running && (!executable.trim() || !model.trim()))}>
          {running ? "Stop" : "Start"}
        </button>
      </div>
      <div className="setting">
        <label htmlFor="llama-executable">Executable</label>
        <div className="input-row">
          <input id="llama-executable" value={executable} disabled={busy || running || pending}
            onChange={(event) => setExecutable(event.target.value)} />
          <button onClick={() => choose(false)} disabled={busy || running || pending}>Browse</button>
        </div>
      </div>
      <div className="setting">
        <label htmlFor="gguf">Model</label>
        <div className="input-row">
          <input id="gguf" value={model} placeholder="qwen3.5-9b-Q4_K_M.gguf" disabled={busy || running || pending}
            onChange={(event) => setModel(event.target.value)} />
          <button onClick={() => choose(true)} disabled={busy || running || pending}>Browse</button>
        </div>
      </div>
      {error && <pre className="error" role="alert">{error}</pre>}
      {status.state === "failed" && <pre className="log" role="alert">{status.detail}</pre>}
    </section>
  );
}
