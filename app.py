import os, sqlite3, secrets, time, json, urllib.request, hmac, logging
from contextlib import contextmanager
from flask import Flask, request, jsonify, send_from_directory
from predictor import estimate,BASE
app=Flask(__name__)
logging.basicConfig(level=logging.INFO)
DB=os.getenv("DB_PATH","/tmp/canteen.db")
STAFF=os.getenv("STAFF_KEY","")
MENU={"Dosa":55,"Sandwich":45,"Poha":30,"Thali":85,"Tea":15,"Idli":35}
@contextmanager
def db():
    c=sqlite3.connect(DB,timeout=15);c.row_factory=sqlite3.Row
    try:
        c.execute("CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT,dish TEXT,created REAL,queue INTEGER,estimate INTEGER,ready REAL,confirmation_ms REAL)")
        yield c
        c.commit()
    finally:c.close()
def owner():
    token=request.headers.get("X-Student-Token","")
    return token if len(token)>=32 and len(token)<=128 else None
def staff():
    return bool(STAFF) and hmac.compare_digest(request.headers.get("X-Staff-Key",""),STAFF)
def pack(r):
    d=dict(r);d.pop("owner",None);d["status"]="Ready" if d["ready"] is not None else "Preparing"
    d["actual_minutes"]=round((d["ready"]-d["created"])/60,2) if d["ready"] is not None else None
    return d
@app.get("/")
def home():return send_from_directory("static","index.html")
@app.get("/health")
def health():
    with db() as c:c.execute("SELECT 1")
    return jsonify(status="ok",version=os.getenv("APP_VERSION","v1"))
@app.get("/api/menu")
def menu():return jsonify([{"dish":d,"price":p} for d,p in MENU.items()])
@app.post("/api/orders")
def create():
    start=time.monotonic();token=owner();data=request.get_json(silent=True) or {};dish=data.get("dish")
    if not token:return jsonify(error="Student token required"),401
    if dish not in MENU:return jsonify(error="Unknown dish"),400
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        q=c.execute("SELECT count(*) FROM orders WHERE ready IS NULL").fetchone()[0]
        oid=c.execute("INSERT INTO orders(owner,dish,created,queue) VALUES(?,?,?,?)",(token,dish,time.time(),q)).lastrowid
    minutes=None
    try:
        if data.get("simulate_failure") is True:raise RuntimeError("Demo predictor failure")
        url=os.getenv("PREDICTOR_URL")
        if url:
            req=urllib.request.Request(url+"/predict",json.dumps({"dish":dish,"queue":q}).encode(),{"Content-Type":"application/json"})
            with urllib.request.urlopen(req,timeout=2) as r:minutes=json.load(r)["minutes"]
        else:minutes=estimate(dish,q)
    except Exception:app.logger.warning("prediction unavailable order_id=%s",oid)
    with db() as c:
        c.execute("UPDATE orders SET estimate=?,confirmation_ms=? WHERE id=?",(minutes,(time.monotonic()-start)*1000,oid))
        row=c.execute("SELECT * FROM orders WHERE id=?",(oid,)).fetchone()
    app.logger.info("order confirmed order_id=%s",oid)
    return jsonify(pack(row)),201
@app.get("/api/orders")
def orders():
    token=owner()
    if not token:return jsonify(error="Unauthorized"),401
    with db() as c:return jsonify([pack(r) for r in c.execute("SELECT * FROM orders WHERE owner=? ORDER BY id DESC",(token,))])
@app.get("/api/orders/<int:oid>")
def one(oid):
    token=owner()
    if not token:return jsonify(error="Unauthorized"),401
    with db() as c:r=c.execute("SELECT * FROM orders WHERE id=? AND owner=?",(oid,token)).fetchone()
    return jsonify(pack(r)) if r else (jsonify(error="Not found"),404)
@app.get("/api/kitchen")
def kitchen():
    if not staff():return jsonify(error="Staff key required"),403
    with db() as c:return jsonify([pack(r) for r in c.execute("SELECT * FROM orders ORDER BY id DESC LIMIT 200")])
@app.post("/api/orders/<int:oid>/ready")
def ready(oid):
    if not staff():return jsonify(error="Staff only"),403
    with db() as c:
        c.execute("UPDATE orders SET ready=COALESCE(ready,?) WHERE id=?",(time.time(),oid))
        r=c.execute("SELECT * FROM orders WHERE id=?",(oid,)).fetchone()
    if not r:return jsonify(error="Not found"),404
    app.logger.info("order ready event order_id=%s",oid)
    return jsonify(pack(r))
@app.get("/api/metrics")
def metrics():
    if not staff():return jsonify(error="Staff only"),403
    with db() as c:
        r=c.execute("SELECT count(*) total, sum(CASE WHEN ready IS NULL THEN 1 ELSE 0 END) pending, sum(CASE WHEN estimate IS NULL THEN 1 ELSE 0 END) missing, avg(confirmation_ms) confirmation_ms, avg(CASE WHEN ready IS NOT NULL AND estimate IS NOT NULL THEN abs((ready-created)/60-estimate) END) mae FROM orders").fetchone()
        return jsonify(dict(r))
