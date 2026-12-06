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
        <div><dt>行カバレッジ</dt><dd>{percent(totals.covered_lines, totals.num_statements)}</dd></div>
        <div><dt>分岐カバレッジ</dt><dd>{percent(totals.covered_branches, totals.num_branches)}</dd></div>
      </dl>
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">ファイル</th><th scope="col">行</th><th scope="col">分岐</th></tr></thead>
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
        <div><dt>ミューテーションスコア</dt><dd>{percent(report.killed + report.timeout, measured)}</dd></div>
        <div><dt>検出</dt><dd>{report.killed}</dd></div>
        <div><dt>生存</dt><dd>{report.survived}</dd></div>
        <div><dt>テストなし</dt><dd>{report.no_tests}</dd></div>
        <div><dt>時間切れ</dt><dd>{report.timeout}</dd></div>
        <div><dt>スキップ</dt><dd>{report.skipped}</dd></div>
        <div><dt>疑わしい結果</dt><dd>{report.suspicious}</dd></div>
        {Boolean(report.segfault) && <div><dt>異常終了</dt><dd>{report.segfault}</dd></div>}
      </dl>
      <p className="hint">スコア =（検出 + 時間切れ）÷（全変異 − スキップ）</p>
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
          <p>{analysis ? "行・分岐カバレッジと、テストがコードの変化を検出する割合を計測します。" : "選択したプロジェクトで pytest を実行します。"}</p>
        </div>
        <div className="actions">
          {analysis ? (
            <>
              <button className="primary" disabled={disabled} onClick={() => run("coverage")}>カバレッジを計測</button>
              <button disabled={disabled} onClick={() => run("mutation")}>ミューテーションを計測</button>
            </>
          ) : <button className="primary" disabled={disabled} onClick={() => run("pytest")}>pytest を実行</button>}
        </div>
      </div>
      {running && <p role="status" className="notice">実行中… 完了すると結果が表示されます。</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {last ? (
        <section className="panel result">
          <h2>{{ pytest: "pytest の結果", coverage: "カバレッジ結果", mutation: "ミューテーション結果" }[last.mode]}</h2>
          <p className={last.result.exit_code === 0 ? "notice" : "error"} role="status">
            {last.result.exit_code === null ? "プロセスが強制終了しました"
              : last.mode === "pytest" && last.result.exit_code === 5 ? "テストが見つかりませんでした"
              : last.result.exit_code === 0 ? "正常終了" : `終了コード ${last.result.exit_code}`}
            {" · "}{(last.result.elapsed_ms / 1000).toFixed(1)} 秒
          </p>
          {last.result.report_error && <p role="alert" className="error">{last.result.report_error}</p>}
          {last.result.report && ("totals" in last.result.report
            ? <Coverage report={last.result.report} />
            : <Mutation report={last.result.report} />)}
          <h3>出力ログ</h3>
          <pre className="log">{last.result.log.trim() || "出力なし"}</pre>
        </section>
      ) : !running && !error && (
        <div className="panel empty">
          {!project ? "プロジェクトを選択してください。" : !python.trim() ? "Python 実行ファイルを指定してください。" : "実行結果がここに表示されます。"}
        </div>
      )}
    </>
  );
}
