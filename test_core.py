import core
db = core.connect(":memory:")
for f in ("chatgpt.json", "chat.md"):
    raw = open("samples/" + f, "rb").read()
    assert core.import_file(db, f, raw)["added"] == 1
    assert core.import_file(db, f, raw)["duplicates"] == 1
assert len(core.search(db, "planner")) == 1
assert core.extract(db) >= 4 and core.extract(db) == 0
assert "SQLite" not in core.context(db)  # unapproved stays out
db.execute("UPDATE memories SET status='approved', info=info||' (edited)'")
assert "(edited)" in core.context(db, "complete", conv_ids=[1])
print("All core tests passed")
