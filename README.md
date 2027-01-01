# AI Context Bridge (MVP)
## Install and run (Python 3.10+)
    python -m venv .venv
    source .venv/bin/activate      # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    uvicorn main:app --host 127.0.0.1 --port 8000
Open http://127.0.0.1:8000. Run tests with `python test_core.py`. Try the files in `samples/`.

## Structure
- `core.py`: database schema (`SCHEMA`), import adapters, duplicate detection, rule-based extraction, search, context generator
- `main.py`: local API, validation, export, deletion
- `static/index.html`: the interface

## Safety
Data stays in `bridge.db` (unencrypted). Original files are kept in the `sources` table. Imported text is escaped and marked as reference data; this lowers but does not remove prompt-injection risk, so review packages before pasting.

## Limits and roadmap
Export formats change, so test with your real exports. Not yet built: encrypted backups, restore, semantic search, Ollama summaries, related or repeated-question detection, per-memory selection in the UI.
