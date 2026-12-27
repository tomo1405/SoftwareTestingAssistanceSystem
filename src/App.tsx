import { useState } from "react";
import { Home } from "./Home";
import { ModelServer, type ServerStatus } from "./ModelServer";
import { Generation } from "./Generation";
import { Testing } from "./Testing";
import { pickPath } from "./dialogs";
import "./styles.css";

const tabs = [
  { id: "home", label: "Home" },
  { id: "generation", label: "Generation" },
  { id: "execution", label: "Execution" },
  { id: "evaluation", label: "Evaluation" },
] as const;

export default function App() {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("home");
  const [server, setServer] = useState<ServerStatus>({ state: "stopped" });
  const [project, setProject] = useState("");
  const [python, setPython] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function chooseProject() {
    setError("");
    try {
      const selected = await pickPath(true, "Select a Python project");
      if (selected && selected !== project) {
        setProject(selected);
        setPython(selected + "/.venv/bin/python");
      }
    } catch (failure) {
      setError(String(failure));
    }
  }

  async function choosePython() {
    setError("");
    try {
      const selected = await pickPath(false, "Select a Python executable");
      if (selected) setPython(selected);
    } catch (failure) {
      setError(String(failure));
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <h1>Software Testing Assistance System</h1>
        <nav aria-label="Main navigation">
          {tabs.map(({ id, label }) =>
            <button key={id} className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined}
              onClick={() => { setTab(id); setPython(""); }}>{label}</button>
          )}
        </nav>
      </header>

      <main>
        <div hidden={tab !== "home"}><Home /></div>
        <section hidden={tab === "home"} className="settings" aria-label="Project settings">
          <div className="setting">
            <label htmlFor="project">Project</label>
            <div className="input-row">
              <input id="project" value={project} placeholder="Select a Python project" readOnly />
              <button onClick={chooseProject} disabled={busy}>Select</button>
            </div>
          </div>
          <div className="setting">
            <label htmlFor="python">Python executable</label>
            <div className="input-row">
              <input id="python" value={python} placeholder="/path/to/.venv/bin/python"
                disabled={busy} onChange={(event) => setPython(event.target.value)} />
              <button onClick={choosePython} disabled={busy}>Browse</button>
            </div>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
        </section>

        <div hidden={tab !== "generation"}>
          <ModelServer status={server} setStatus={setServer} busy={busy} />
          <Generation key={project} serverReady={server.state === "ready"} project={project} python={python} busy={busy} setBusy={setBusy} />
        </div>
        <div hidden={tab !== "execution"}>
          <Testing key={project} project={project} python={python} busy={busy} setBusy={setBusy} analysis={false} />
        </div>
        <div hidden={tab !== "evaluation"}>
          <Testing key={project} project={project} python={python} busy={busy} setBusy={setBusy} analysis />
        </div>
      </main>
    </div>
  );
}
