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
const caseLabels = { passed: "Passed", failure: "Failed", error: "Error", skipped: "Skipped" } as const;
type CaseStatus = keyof typeof caseLabels;
type TestCase = { name: string; suite: string; seconds: number; status: CaseStatus; message: string; detail: string };

type TestResult = {
  exit_code: number | null;
  elapsed_ms: number;
  log: string;
  report: CoverageReport | MutationReport | null;
  report_error: string | null;
  cases: TestCase[] | null;
  cases_error: string | null;
};

function percent(numerator: number, denominator: number) {
  return denominator ? `${(100 * numerator / denominator).toFixed(1)}%` : "—";
}

function Score({ label, hit, total }: { label: string; hit: number; total: number }) {
  return <div className="score">
    <dt>{label}</dt><dd>{percent(hit, total)}</dd>
    {total > 0 && <meter aria-label={label} value={hit} max={total} />}
    <small>{hit} / {total}</small>
  </div>;
}

function TestCases({ cases }: { cases: TestCase[] }) {
  const [filter, setFilter] = useState<CaseStatus | "all">("all");
  const statuses = Object.keys(caseLabels) as CaseStatus[];
  const counts = { passed: 0, failure: 0, error: 0, skipped: 0 };
  for (const test of cases) counts[test.status]++;
  const visible = filter === "all" ? cases : cases.filter((test) => test.status === filter);

  return <section className="test-cases" aria-label="Individual test results">
    <h3>Test outcomes</h3>
    <div className="result-filters" aria-label="Filter test outcomes">
      <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All <strong>{cases.length}</strong></button>
      {statuses.map((status) => <button key={status} className={`case-${status}`}
        aria-pressed={filter === status} onClick={() => setFilter(status)}>
        {caseLabels[status]} <strong>{counts[status]}</strong>
      </button>)}
    </div>
    {visible.length ? <ul className="case-list">
      {visible.map((test, index) => {
        const label = <span className="case-row">
          <span className={`case-badge case-${test.status}`}>{caseLabels[test.status]}</span>
          <span className="case-name"><strong>{test.name}</strong><small>{test.suite}</small></span>
          <small>{test.seconds.toFixed(3)} s</small>
        </span>;
        return <li key={`${test.suite}.${test.name}.${index}`}>
          {test.detail || test.message ? <details>
            <summary>{label}</summary>
            {test.message && <p className="case-message">{test.message}</p>}
            {test.detail && <pre className="log">{test.detail}</pre>}
          </details> : label}
        </li>;
      })}
    </ul> : <p className="empty">No tests match this filter.</p>}
  </section>;
}

function Coverage({ report }: { report: CoverageReport }) {
  const totals = report.totals;
  return (
    <>
      <dl className="metrics">
        <Score label="Line coverage" hit={totals.covered_lines} total={totals.num_statements} />
        <Score label="Branch coverage" hit={totals.covered_branches} total={totals.num_branches} />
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
        <Score label="Mutation score" hit={report.killed + report.timeout} total={measured} />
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
              : last.mode !== "mutation" && last.result.exit_code === 5 ? "No tests found"
              : last.result.exit_code === 0 ? "Completed successfully" : `Exit code ${last.result.exit_code}`}
            {" · "}{(last.result.elapsed_ms / 1000).toFixed(1)} s
          </p>
          {last.result.report_error && <p role="alert" className="error">{last.result.report_error}</p>}
          {last.result.report && ("totals" in last.result.report
            ? <Coverage report={last.result.report} />
            : <Mutation report={last.result.report} />)}
          {last.result.cases_error && <p role="alert" className="error">{last.result.cases_error}</p>}
          {last.result.cases && <TestCases cases={last.result.cases} />}
          <details className="output" open={last.result.exit_code !== 0 && !last.result.cases?.length}>
            <summary>Output log</summary>
            <pre className="log">{last.result.log.trim() || "No output"}</pre>
          </details>
        </section>
      ) : !running && !error && (
        <div className="panel empty">
          {!project ? "Select a project to get started." : !python.trim() ? "Select a Python executable." : "Results will appear here."}
        </div>
      )}
    </>
  );
}
