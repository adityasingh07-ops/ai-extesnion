from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse, Response, JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
import io, json, zipfile, core

app, db = FastAPI(), core.connect()
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

@app.middleware("http")
async def guard(req: Request, call_next):  # block writes from other websites
    if req.method != "GET" and req.headers.get("x-acb") != "1":
        return JSONResponse({"detail": "Forbidden"}, 403)
    return await call_next(req)

@app.get("/")
def home():
    return FileResponse("static/index.html")

@app.post("/api/import")
async def imp(req: Request, filename: str, platform: str = "Other", account: str = "default"):
    try:
        return core.import_file(db, filename, await req.body(), platform, account)
    except Exception as e:
        raise HTTPException(400, f"Could not import {filename}: {e}")

@app.get("/api/state")
def state():
    q = lambda s: core.rows(db, s)
    return {"conversations": core.search(db), "memories": q("SELECT * FROM memories ORDER BY id DESC"),
            "transfers": q("SELECT * FROM transfers ORDER BY id DESC"),
            "total": q("SELECT COUNT(*) n FROM conversations")[0]["n"],
            "platforms": [r["platform"] for r in q("SELECT DISTINCT platform FROM conversations")]}

@app.get("/api/search")
def find(q: str = "", platform: str = "", since: str = "", starred: bool = False):
    return core.search(db, q, platform, since, starred)

@app.get("/api/conversation/{cid}")
def conversation(cid: int):
    return core.rows(db, "SELECT role,content FROM messages WHERE conv_id=? ORDER BY id", (cid,))

@app.post("/api/conversation/{cid}")
async def edit_conv(cid: int, req: Request):
    b = await req.json()
    with db:
        db.execute("UPDATE conversations SET starred=?, tags=? WHERE id=?", (b["starred"], b["tags"], cid))

@app.post("/api/extract")
def run_extract():
    return {"added": core.extract(db)}

@app.post("/api/memory/{mid}")
async def edit_memory(mid: int, req: Request):
    b = await req.json()
    with db:
        if b.get("delete"):  # keep a tombstone so re-extraction does not revive it
            db.execute("UPDATE memories SET status='deleted' WHERE id=?", (mid,))
        else:
            db.execute("UPDATE memories SET info=?,status=?,project=?,temporary=? WHERE id=?",
                       (b["info"], b["status"], b["project"], b["temporary"], mid))

@app.post("/api/context")
async def make(req: Request):
    b = await req.json()
    text = core.context(db, b["size"], b.get("project", ""), b.get("conversations", []))
    with db:
        db.execute("INSERT INTO transfers(source,destination,size,made) VALUES(?,?,?,?)",
                   (b.get("source", "All"), b["destination"], b["size"], core.now()))
    return {"text": text}

@app.get("/api/backup")
def backup():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for t in ("conversations", "messages", "memories", "transfers"):
            z.writestr(t + ".json", json.dumps(core.rows(db, f"SELECT * FROM {t}")))
    return Response(buf.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": "attachment; filename=bridge-export.zip"})

@app.post("/api/wipe")
def wipe():
    with db:
        for t in ("sources", "conversations", "messages", "memories", "transfers"):
            db.execute(f"DELETE FROM {t}")
    db.execute("VACUUM")
