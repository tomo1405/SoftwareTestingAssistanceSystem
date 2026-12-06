# stas

Python プロジェクト向けのデスクトップテスト支援アプリです。Tauri と React を使い、ローカル LLM での pytest テスト生成、テスト実行、品質解析をひとつの画面で扱います。

## セットアップ

macOS を対象に、Node.js、npm、Rust、Xcode Command Line Tools、Python 3.10 以上、curl を用意します。

```sh
npm ci
brew install llama.cpp
```

[llama.cpp の公式バイナリ](https://github.com/ggml-org/llama.cpp/releases)を使う場合は、起動時に `LLAMA_SERVER=/絶対パス/llama-server` を指定できます。この環境では、`utgen` から移動した量子化済み Qwen3.5 9B が `models/qwen3.5-9b-Q4_K_M.gguf` にあります。別のチェックアウトでは同じ GGUF をこの位置に配置してください。モデルは Git 管理の対象外です。

ターミナルでモデルサーバーを起動します。アプリは `127.0.0.1:18080` へ接続します。

```sh
sh scripts/start-model.sh
```

別のターミナルでアプリを起動します。テスト実行と品質解析はモデルサーバーなしでも使えます。

```sh
npm run tauri dev
```

対象プロジェクトの Python 仮想環境に、プロジェクト固有の依存関係とテストツールをインストールします。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'pytest>=8,<9' 'pytest-cov>=6,<8' 'mutmut==3.8.1'
```

## 使い方

1. **プロジェクト** と **Python 実行ファイル** を設定します。既定の候補はプロジェクトの `.venv/bin/python` です。
2. **テスト生成** では Python ファイルやフォルダを複数選択できます。フォルダは再帰的に探索し、同じファイルは一度だけ生成対象になります。UTF-8 で各 24 KiB までの Python ソースをローカルモデルに送ります。下書きを確認・編集してから保存します。保存時に Python の構文をチェックし、指定した保存先がすでに存在する場合は別のファイル名を指定できます。通常の pytest 検出規則に合わせて `test_…_generated.py` を提案します。
3. **テスト実行** ではプロジェクトルートから pytest を起動し、各テストの結果、失敗内容、終了コード、所要時間を表示します。生成したテストを含めるには、pytest が探索するディレクトリに保存してください。Python は選択したプロジェクトのコードを実行するため、実行するプロジェクトと生成したテストの内容を事前に確認してください。
4. **品質解析** では、pytest-cov による行・分岐カバレッジと、mutmut によるミューテーションスコアを個別に計測します。結果はアプリを開いている間に確認できます。mutmut は対象プロジェクトに `mutants/` を作り、再計測時に利用します。スコアは `(検出 + 時間切れ) / (全変異 − スキップ)` です。分母が 0 のときは `—` と表示します。

`src/パッケージ名/` と `tests/` を持つプロジェクトの `pyproject.toml` 設定例です。既存設定に追記する場合は同じセクションを統合してください。pytest が対象パッケージを import できるよう、必要に応じてプロジェクトを仮想環境にインストールするか、`pythonpath` を設定します。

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

## 開発

- `src/` はプロジェクト設定、生成下書き、実行・解析結果を表示する React UI です。
- `src-tauri/src/generation.rs` は対象ファイルの探索、ループバック API での生成、Python の構文チェックと新規保存を処理します。
- `src-tauri/src/testing.rs` は pytest、pytest-cov、mutmut の起動とレポートの読み込みを担当します。

```sh
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
npm run tauri build
```
