# stas

stas is a desktop app for generating, running, and evaluating pytest tests. It uses Tauri and React, with a local language model for test generation.

## Setup

On macOS, install Node.js, npm, Rust, Xcode Command Line Tools, Python 3.10 or later, and curl.

```sh
npm ci
brew install llama.cpp
npm run tauri dev
```

Test generation requires `qwen3.5-9b-Q4_K_M.gguf`. Place it in `models/` or select it in **Generation**. The model file is excluded from Git. You can also select the `llama-server` executable in **Generation** if you installed it from the [official llama.cpp releases](https://github.com/ggml-org/llama.cpp/releases). For a checkout-local installation, extract the release files into `runtime.local/` so that `runtime.local/llama-server` and its libraries are together. stas detects this location automatically.

In your Python project, install its dependencies and the test tools in a virtual environment.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'pytest>=8,<9' 'pytest-cov>=6,<8' 'mutmut==3.8.1'
```

## Usage

1. In **Generation**, check the `llama-server` executable and model paths, then click **Start**. When the status reads **Ready**, you can generate tests. Click **Stop** or quit the app to shut down the server. **Execution** and **Evaluation** work without the model server.
2. Select the **Project** and **Python executable**. The app suggests `.venv/bin/python` inside the selected project.
3. In **Generation**, select one or more Python files or directories. The app searches directories recursively and processes each file once. It sends UTF-8 Python source files of up to 24 KiB each to the local model. During generation, the app shows file progress, elapsed time, and the code as it arrives. Review and edit the draft before saving. The app checks Python syntax before saving a new file and suggests the pytest-compatible name `test_…_generated.py`. If the destination already exists, choose a different name.
4. In **Execution**, run pytest from the project root and review outcome counts and filter individual tests by status. Expand a failed test to see its details, or open **Output log** for the command output. Save generated tests in a directory pytest searches. Review generated tests and project code before running them.
5. In **Evaluation**, measure line and branch coverage with pytest-cov or run mutation testing with mutmut. Results are available while the app is open. mutmut creates and reuses a `mutants/` directory in the project. The mutation score is `(killed + timed out) / (total mutants − skipped)`. A dash indicates that the denominator is zero.

The following `pyproject.toml` example assumes a project with a package under `src/` and tests under `tests/`. Merge these settings into any existing sections. To make the package importable in pytest, install it in the project's virtual environment or configure `pythonpath`.

```toml
[tool.pytest.ini_options]
testpaths = ["tests"]
pythonpath = ["src"]

[tool.coverage.run]
source = ["src"]

[tool.mutmut]
source_paths = ["src/"]
pytest_add_cli_args_test_selection = ["tests/"]
```

## Development

- `src/` contains the React UI for project settings, generated drafts, test execution, and evaluation.
- `src-tauri/src/generation.rs` discovers source files, calls the local model API, validates Python syntax, and saves new test files.
- `src-tauri/src/model_server.rs` manages the model server on the loopback interface.
- `src-tauri/src/testing.rs` runs pytest, pytest-cov, and mutmut and reads their reports.

```sh
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
npm run tauri build
```
