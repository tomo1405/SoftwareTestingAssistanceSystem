import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import type { JobProps } from "./Generation";

type Mode = "pytest" | "coverage" | "mutation";
type CoverageStats = {
  percent_covered: number;
  num_statements: number;
  covered_lines: number;
  num_branches: number;
  covered_branches: number;
};
type CoverageReport = { totals: CoverageStats; files: Record<string, { summary: CoverageStats }> };
type MutationReport = {
  total: number;
  killed: number;
  survived: number;
  no_tests: number;
  timeout: number;
  skipped: number;
  suspicious: number;
  segfault?: number;
};
type TestResult = {
  exit_code: number | null;
  elapsed_ms: number;
  log: string;
  report: CoverageReport | MutationReport | null;
  report_error: string | null;
};

function percent(numerator: number, denominator: number) {
  return denominator ? `${(100 * numerator / denominator).toFixed(1)}%` : "—";
}

function Coverage({ report }: { report: CoverageReport }) {
  const totals = report.totals;
  return (
    <>
      <dl className="metrics">
        <div><dt>Line coverage</dt><dd>{percent(totals.covered_lines, totals.num_statements)}</dd></div>
        <div><dt>Branch coverage</dt><dd>{percent(totals.covered_branches, totals.num_branches)}</dd></div>
      </dl>
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">File</th><th scope="col">Lines</th><th scope="col">Branches</th></tr></thead>
          <tbody>{Object.entries(report.files).map(([path, { summary }]) =>
            <tr key={path}><td>{path}</td><td>{percent(summary.covered_lines, summary.num_statements)}</td>
              <td>{percent(summary.covered_branches, summary.num_branches)}</td></tr>
          )}</tbody>
        </table>
      </div>
    </>
  );
}

function Mutation({ report }: { report: MutationReport }) {
  const measured = report.total - report.skipped;
  return (
    <>
      <dl className="metrics">
        <div><dt>Mutation score</dt><dd>{percent(report.killed + report.timeout, measured)}</dd></div>
        <div><dt>Killed</dt><dd>{report.killed}</dd></div>
        <div><dt>Survived</dt><dd>{report.survived}</dd></div>
        <div><dt>No tests</dt><dd>{report.no_tests}</dd></div>
        <div><dt>Timed out</dt><dd>{report.timeout}</dd></div>
        <div><dt>Skipped</dt><dd>{report.skipped}</dd></div>
        <div><dt>Suspicious</dt><dd>{report.suspicious}</dd></div>
        {Boolean(report.segfault) && <div><dt>Segfaults</dt><dd>{report.segfault}</dd></div>}
      </dl>
      <p className="hint">Score = (killed + timed out) ÷ (total mutants − skipped)</p>
    </>
  );
}

export function Testing({ project, python, busy, setBusy, analysis }: JobProps & { analysis: boolean }) {
  const [running, setRunning] = useState<Mode | null>(null);
  const [last, setLast] = useState<{ mode: Mode; result: TestResult } | null>(null);
  const [error, setError] = useState("");
  const disabled = busy || !project || !python.trim();

  async function run(mode: Mode) {
    setBusy(true);
    setRunning(mode);
    setLast(null);
    setError("");
    try {
      const result = await invoke<TestResult>("run_tests", { project, python, mode });
      setLast({ mode, result });
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
      setRunning(null);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h2>{analysis ? "Evaluation" : "Execution"}</h2>
          <p>{analysis ? "Measure line coverage, branch coverage, and the mutation score." : "Run pytest for the selected project."}</p>
        </div>
        <div className="actions">
          {analysis ? (
            <>
              <button className="primary" disabled={disabled} onClick={() => run("coverage")}>Measure coverage</button>
              <button disabled={disabled} onClick={() => run("mutation")}>Run mutation testing</button>
            </>
          ) : <button className="primary" disabled={disabled} onClick={() => run("pytest")}>Run pytest</button>}
        </div>
      </div>
      {running && <p role="status" className="notice">Running… Results will appear when the run finishes.</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {last ? (
        <section className="panel result">
          <h2>{{ pytest: "pytest results", coverage: "Coverage results", mutation: "Mutation results" }[last.mode]}</h2>
          <p className={last.result.exit_code === 0 ? "notice" : "error"} role="status">
            {last.result.exit_code === null ? "Process terminated"
              : last.mode === "pytest" && last.result.exit_code === 5 ? "No tests found"
              : last.result.exit_code === 0 ? "Completed successfully" : `Exit code ${last.result.exit_code}`}
            {" · "}{(last.result.elapsed_ms / 1000).toFixed(1)} s
          </p>
          {last.result.report_error && <p role="alert" className="error">{last.result.report_error}</p>}
          {last.result.report && ("totals" in last.result.report
            ? <Coverage report={last.result.report} />
            : <Mutation report={last.result.report} />)}
          <h3>Output log</h3>
          <pre className="log">{last.result.log.trim() || "No output"}</pre>
        </section>
      ) : !running && !error && (
        <div className="panel empty">
          {!project ? "Select a project to get started." : !python.trim() ? "Select a Python executable." : "Results will appear here."}
        </div>
      )}
    </>
  );
}
