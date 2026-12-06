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
    cases: Option<Value>,
    cases_error: Option<String>,
    report_error: Option<String>,
}

pub fn python_path(path: &Path) -> Result<&Path, String> {
    // A venv's interpreter is often a symlink. Keep its original path so Python finds pyvenv.cfg.
    if path.is_absolute() && path.is_file() {
        Ok(path)
    } else {
        Err("Select the Python executable for the project.".into())
    }
}

fn read_report(path: &Path) -> Result<Value, String> {
    let bytes = fs::read(path).map_err(|e| format!("Could not open the report ({e})."))?;
    serde_json::from_slice(&bytes).map_err(|e| format!("Could not parse the report ({e})."))
}

// Use the project's Python standard library to read pytest's JUnit report.
const READ_JUNIT: &str = r#"
import json
import sys
from xml.etree import ElementTree

cases = []
for test in ElementTree.parse(sys.argv[1]).iter("testcase"):
    result = next((node for node in test if node.tag in ("failure", "error", "skipped")), None)
    cases.append({
        "name": test.get("name", ""),
        "suite": test.get("classname", ""),
        "seconds": float(test.get("time", "0")),
        "status": result.tag if result is not None else "passed",
        "message": result.get("message", "") if result is not None else "",
        "detail": (result.text or "") if result is not None else "",
    })
print(json.dumps(cases))
"#;

// mutmut collects from its working copy, which can still contain deleted tests.
// Use the same test selection against the original project before trusting any results.
const COLLECT_MUTATION_TESTS: &str = r#"
import pytest
from mutmut.configuration import config

settings = config()
raise SystemExit(pytest.main([
    "--rootdir=.", "--collect-only", "-q", "--color=no", "--ignore=mutants",
    *settings.pytest_add_cli_args_test_selection,
    *settings.pytest_add_cli_args,
]))
"#;

fn read_cases(mut command: Command, report: &Path) -> Result<Value, String> {
    let output = command
        .args(["-I", "-S", "-c", READ_JUNIT])
        .arg(report)
        .output()
        .map_err(|e| format!("Could not read pytest results ({e})."))?;
    if !output.status.success() {
        return Err(format!(
            "Could not read pytest results.\n{}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }
    serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Could not parse pytest results ({e})."))
}

#[tauri::command]
pub async fn run_tests(
    project: PathBuf,
    python: PathBuf,
    mode: TestMode,
) -> Result<TestResult, String> {
    crate::worker(move || {
        if !project.is_absolute() || !project.is_dir() {
            return Err("Select the Python project directory.".into());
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
        if matches!(mode, TestMode::Mutation) {
            let collection = command()
                .args(["-c", COLLECT_MUTATION_TESTS])
                .output()
                .map_err(|e| format!("Could not check the mutation test selection ({e})."))?;
            if !collection.status.success() {
                return Ok(TestResult {
                    exit_code: collection.status.code(),
                    elapsed_ms: start.elapsed().as_millis(),
                    log: output_log(&collection),
                    report: None,
                    report_error: Some(if collection.status.code() == Some(5) {
                        "Mutation testing requires at least one test in the current project.".into()
                    } else {
                        "Could not collect the tests selected for mutation testing. Check the output log.".into()
                    }),
                    cases: None,
                    cases_error: None,
                });
            }
        }
        let mut process = command();
        let temporary = tempfile::tempdir().map_err(|e| e.to_string())?;
        let coverage_report = temporary.path().join("coverage.json");
        let junit = temporary.path().join("pytest.xml");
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
        if matches!(mode, TestMode::Pytest | TestMode::Coverage) {
            process.arg(format!("--junitxml={}", junit.display()));
        }
        let output = process
            .output()
            .map_err(|e| format!("Could not start Python ({e})."))?;
        let mut log = output_log(&output);
        let (cases, cases_error) = if junit.is_file() {
            match read_cases(command(), &junit) {
                Ok(cases) => (Some(cases), None),
                Err(error) => (None, Some(error)),
            }
        } else {
            (None, None)
        };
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
                    .map_err(|e| format!("Could not start the mutmut report export ({e})."))?;
                log.push_str(&output_log(&export));
                let stats = project.join("mutants/mutmut-cicd-stats.json");
                Some(
                    if export.status.success()
                        && String::from_utf8_lossy(&export.stdout).contains("Saved CI/CD stats to")
                    {
                        read_report(&stats)
                    } else {
                        Err("The mutmut report is unavailable. Check the output log.".into())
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
            cases,
            cases_error,
        })
    })
    .await
}

fn output_log(output: &std::process::Output) -> String {
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    format!("{stdout}\n{stderr}")
}
