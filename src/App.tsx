import { useState } from "react";
import { Generation } from "./Generation";
import { Testing } from "./Testing";
import { pickPath } from "./dialogs";
import "./styles.css";

const tabs = [
  { id: "generation", label: "テスト生成" },
  { id: "execution", label: "テスト実行" },
  { id: "analysis", label: "品質解析" },
] as const;

export default function App() {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("generation");
  const [project, setProject] = useState("");
  const [python, setPython] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function chooseProject() {
    setError("");
    try {
      const selected = await pickPath(true, "Python プロジェクトを選択");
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
      const selected = await pickPath(false, "Python 実行ファイルを選択");
      if (selected) setPython(selected);
    } catch (failure) {
      setError(String(failure));
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">✓</span>
          <div><strong>stas</strong><small>Python テスト支援</small></div>
        </div>
        <nav aria-label="機能">
          {tabs.map(({ id, label }) =>
            <button key={id} className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}>{label}</button>
          )}
        </nav>
      </header>

      <main>
        <section className="settings" aria-label="プロジェクト設定">
          <div className="setting">
            <label htmlFor="project">プロジェクト</label>
            <div className="input-row">
              <input id="project" value={project} placeholder="Python プロジェクトを選択" readOnly />
              <button onClick={chooseProject} disabled={busy}>選択</button>
            </div>
          </div>
          <div className="setting">
            <label htmlFor="python">Python 実行ファイル</label>
            <div className="input-row">
              <input id="python" value={python} placeholder="/path/to/.venv/bin/python"
                disabled={busy} onChange={(event) => setPython(event.target.value)} />
              <button onClick={choosePython} disabled={busy}>参照</button>
            </div>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
        </section>

        <div hidden={tab !== "generation"} key={project}>
          <Generation project={project} python={python} busy={busy} setBusy={setBusy} />
        </div>
        <div hidden={tab !== "execution"}>
          <Testing key={project} project={project} python={python} busy={busy} setBusy={setBusy} analysis={false} />
        </div>
        <div hidden={tab !== "analysis"}>
          <Testing key={project} project={project} python={python} busy={busy} setBusy={setBusy} analysis />
        </div>
      </main>
    </div>
  );
}
