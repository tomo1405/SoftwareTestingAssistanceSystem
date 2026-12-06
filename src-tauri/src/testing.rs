use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::Instant,
};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TestMode {
    Pytest,
    Coverage,
    Mutation,
}

#[derive(Serialize)]
pub struct TestResult {
    exit_code: Option<i32>,
    elapsed_ms: u128,
    log: String,
    report: Option<Value>,
    report_error: Option<String>,
}

pub fn python_path(path: &Path) -> Result<&Path, String> {
    // A venv's interpreter is often a symlink. Keep its original path so Python finds pyvenv.cfg.
    if path.is_absolute() && path.is_file() {
        Ok(path)
    } else {
        Err("対象プロジェクトの Python 実行ファイルを指定してください。".into())
    }
}

fn read_report(path: &Path) -> Result<Value, String> {
    let bytes = fs::read(path).map_err(|e| format!("レポートを取得できません: {e}"))?;
    serde_json::from_slice(&bytes).map_err(|e| format!("レポートを読み取れません: {e}"))
}

#[tauri::command]
pub async fn run_tests(
    project: PathBuf,
    python: PathBuf,
    mode: TestMode,
) -> Result<TestResult, String> {
    crate::worker(move || {
        if !project.is_absolute() || !project.is_dir() {
            return Err("Python プロジェクトのディレクトリを選択してください。".into());
        }
        let python = python_path(&python)?;
        let start = Instant::now();
        let command = || {
            let mut command = Command::new(python);
            command
                .current_dir(&project)
                .stdin(Stdio::null())
                .env("NO_COLOR", "1");
            command
        };
        let mut process = command();
        let temporary = tempfile::tempdir().map_err(|e| e.to_string())?;
        let coverage_report = temporary.path().join("coverage.json");
        match mode {
            TestMode::Pytest => {
                process.args(["-m", "pytest", "-rA", "--color=no"]);
            }
            TestMode::Coverage => {
                process.args([
                    "-m",
                    "pytest",
                    "-ra",
                    "--color=no",
                    "--cov",
                    "--cov-branch",
                    "--cov-report=term-missing",
                ]);
                process.arg(format!("--cov-report=json:{}", coverage_report.display()));
                process.env("COVERAGE_FILE", temporary.path().join(".coverage"));
            }
            TestMode::Mutation => {
                process.args(["-c", "from mutmut.__main__ import cli; cli()", "run"]);
            }
        }
        let output = process
            .output()
            .map_err(|e| format!("Python を起動できません: {e}"))?;
        let mut log = output_log(&output);
        let report = match mode {
            TestMode::Coverage if matches!(output.status.code(), Some(0 | 1)) => {
                Some(read_report(&coverage_report))
            }
            TestMode::Mutation if output.status.success() => {
                let export = command()
                    .args([
                        "-c",
                        "from mutmut.__main__ import cli; cli()",
                        "export-cicd-stats",
                    ])
                    .output()
                    .map_err(|e| format!("mutmut の集計を起動できません: {e}"))?;
                log.push_str(&output_log(&export));
                let stats = project.join("mutants/mutmut-cicd-stats.json");
                Some(
                    if export.status.success()
                        && String::from_utf8_lossy(&export.stdout).contains("Saved CI/CD stats to")
                    {
                        read_report(&stats)
                    } else {
                        Err("mutmut の集計結果がありません。出力ログを確認してください。".into())
                    },
                )
            }
            _ => None,
        };
        let (report, report_error) = match report {
            Some(Ok(value)) => (Some(value), None),
            Some(Err(error)) => (None, Some(error)),
            None => (None, None),
        };
        Ok(TestResult {
            exit_code: output.status.code(),
            elapsed_ms: start.elapsed().as_millis(),
            log,
            report,
            report_error,
        })
    })
    .await
}

fn output_log(output: &std::process::Output) -> String {
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    format!("{stdout}\n{stderr}")
}
