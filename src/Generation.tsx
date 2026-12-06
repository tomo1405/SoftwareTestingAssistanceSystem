import { Channel, invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef, useState } from "react";

export type JobProps = {
  project: string;
  python: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
};

type GenerationProgress = { path: string; completed: number; total: number; code: string; startedAt: number };

function LiveGeneration({ progress }: { progress: GenerationProgress }) {
  const preview = useRef<HTMLPreElement>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const target = preview.current;
    if (target) target.scrollTop = target.scrollHeight;
  }, [progress.code]);

  const name = progress.path.split("/").slice(-1)[0];
  const seconds = Math.max(0, Math.floor((now - progress.startedAt) / 1000));
  return (
    <section className="live-generation" aria-label="Generation progress">
      <div className="panel-heading">
        <strong>{progress.completed} of {progress.total} files processed</strong>
        <span>{seconds} s elapsed</span>
      </div>
      <progress aria-label="Files processed" value={progress.completed} max={progress.total} />
      <p role="status">{progress.code ? "Writing tests for" : "Waiting for the first output from"} <strong>{name}</strong></p>
      <pre ref={preview} className="log live-code" aria-label="Live test code" tabIndex={0}>
        {progress.code || "Generated code will appear here as it arrives."}
      </pre>
    </section>
  );
}

type Draft = { code: string; error?: string; saved?: string };

export function Generation({ project, python, busy, setBusy, serverReady }: JobProps & { serverReady: boolean }) {
  const [sources, setSources] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [selected, setSelected] = useState("");
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");
  const draft = drafts[selected];

  async function chooseSources(directory: boolean) {
    setError("");
    setBusy(true);
    try {
      const selection = await open({
        title: directory ? "Select source directories" : "Select Python files",
        defaultPath: project || undefined,
        multiple: true,
        directory,
        filters: directory ? undefined : [{ name: "Python", extensions: ["py"] }],
      });
      if (!selection?.length) return;
      const found = await invoke<string[]>("discover_sources", { paths: selection });
      if (!found.length) throw new Error("No Python source files found.");
      setSources((existing) => [...new Set([...existing, ...found])]);
      setSelected((existing) => existing || found[0]);
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }

  function removeSource(source: string) {
    setSources(sources.filter((path) => path !== source));
    setDrafts((existing) => {
      const next = { ...existing };
      delete next[source];
      return next;
    });
    if (selected === source) setSelected(sources.find((path) => path !== source) ?? "");
  }

  async function generate() {
    const pending = sources.filter((path) => !drafts[path] || drafts[path].error);
    setBusy(true);
    setError("");
    setSummary("");
    const startedAt = Date.now();
    let generated = 0;
    try {
      for (const [index, path] of pending.entries()) {
        setSelected(path);
        setProgress({ path, completed: index, total: pending.length, code: "", startedAt });
        const onChunk = new Channel<string>();
        onChunk.onmessage = (chunk) => {
          setProgress((current) => current?.path === path ? { ...current, code: current.code + chunk } : current);
        };
        try {
          const code = await invoke<string>("generate_test", { path, project, onChunk });
          generated += 1;
          setDrafts((existing) => ({ ...existing, [path]: { code } }));
        } catch (failure) {
          setDrafts((existing) => ({ ...existing, [path]: { code: "", error: String(failure) } }));
        }
      }
    } finally {
      setBusy(false);
      setProgress(null);
      const failed = pending.length - generated;
      setSummary(`${generated} ${generated === 1 ? "draft" : "drafts"} generated${failed ? ` · ${failed} failed` : ""}`);
    }
  }

  async function saveDraft() {
    setError("");
    setBusy(true);
    try {
      const suggested = await invoke<string>("suggest_test_path", { path: selected, project });
      const path = await save({
        title: "Save generated test",
        defaultPath: suggested,
        filters: [{ name: "Python", extensions: ["py"] }],
      });
      if (!path) return;
      await invoke("save_test", { path, code: draft.code, python });
      setDrafts((existing) => ({ ...existing, [selected]: { ...draft, saved: path } }));
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h2>Generation</h2>
          <p>Select Python source files to generate pytest drafts with Qwen3.5 9B Q4_K_M.</p>
        </div>
        <button className="primary" onClick={generate} disabled={!serverReady || busy || !sources.some((path) => !drafts[path] || drafts[path].error)}>
          Generate tests
        </button>
      </div>
      {progress && <LiveGeneration progress={progress} />}
      {!progress && summary && <p role="status" className="notice">{summary}</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="generation-layout">
        <section className="panel">
          <h2>Source files <span className="count">{sources.length}</span></h2>
          <div className="actions">
            <button className="directory" disabled={busy} onClick={() => chooseSources(true)}>Select directory</button>
            <button className="file" disabled={busy} onClick={() => chooseSources(false)}>Select file</button>
          </div>
          {sources.length ? (
            <ul className="sources">
              {sources.map((path) => {
                const name = path.split("/").slice(-1)[0];
                const status = progress?.path === path ? "Generating…" : drafts[path]?.error ? "Failed" : drafts[path]?.saved ? "Saved" : drafts[path] ? "Draft" : "Pending";
                return <li key={path} className={selected === path ? "selected" : ""}>
                  <button className="source" title={path} aria-pressed={selected === path} onClick={() => { setSelected(path); setError(""); }}>
                    <strong>{name}</strong><small>{path}</small><small>{status}</small>
                  </button>
                  <button className="remove" disabled={busy} aria-label={`Remove ${name}`} onClick={() => removeSource(path)}>×</button>
                </li>;
              })}
            </ul>
          ) : <p className="empty">Add files or directories to get started.</p>}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2><label htmlFor="draft">Test draft</label></h2>
            <button className="primary" disabled={busy || !draft?.code.trim() || !python.trim()} onClick={saveDraft}>Save as</button>
          </div>
          {draft?.error ? <pre className="error" role="alert">{draft.error}</pre>
            : draft ? (
              <>
                <textarea id="draft" spellCheck={false} disabled={busy} value={draft.code} onChange={(event) =>
                  setDrafts((existing) => ({ ...existing, [selected]: { code: event.target.value } }))
                } />
                {draft.saved && <p className="notice" role="status">Saved to {draft.saved}</p>}
                {!python.trim() && <p>Select a Python executable to check syntax before saving.</p>}
              </>
            ) : <div className="empty preview">Review and edit the generated code here.</div>}
        </section>
      </div>
    </>
  );
}
