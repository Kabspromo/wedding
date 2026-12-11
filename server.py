"""Local Martin and Pearl wedding guide. Run with Python 3.10 or later."""
import argparse
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
DATA = Path(os.environ.get("MK_DATA_DIR", ROOT / ".local"))
CAPACITY = {t["id"]: t["capacity"] for t in json.loads((PUBLIC / "layout.json").read_text())["tables"]}


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def db():
    cn = sqlite3.connect(DATA / "reception.sqlite3", timeout=8)
    cn.row_factory = sqlite3.Row
    return cn


def initialise():
    DATA.mkdir(parents=True, exist_ok=True)
    key_file = DATA / "organiser-key.txt"
    if not key_file.exists():
        try:
            with key_file.open("x", encoding="utf-8") as f:
                f.write(secrets.token_urlsafe(18) + "\n")
        except FileExistsError:
            pass
    with closing(db()) as cn, cn:
        cn.execute("PRAGMA journal_mode=WAL")
        cn.executescript("""
          CREATE TABLE IF NOT EXISTS guests(
            id INTEGER PRIMARY KEY, name TEXT NOT NULL, invite TEXT NOT NULL UNIQUE,
            table_id TEXT, seat INTEGER, rev INTEGER NOT NULL DEFAULT 1,
            UNIQUE(table_id,seat), CHECK((table_id IS NULL)=(seat IS NULL)));
          CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS attempts(ip TEXT, at INTEGER);
          CREATE TABLE IF NOT EXISTS programme(
            id INTEGER PRIMARY KEY CHECK(id=1), items TEXT NOT NULL,
            published INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 1);
        """)
        guest_items = (ROOT / "guest-programme.json").read_text(encoding="utf-8")
        cn.execute("INSERT OR IGNORE INTO programme(id,items,published) VALUES(1,?,1)", (guest_items,))
        old_sample = [{"time":"", "title":t, "place":p} for t,p in [
            ("Guest arrival","Entrance E3"), ("Couple’s entrance","Dance floor"),
            ("Dinner","Buffet"), ("Dancing","Dance floor")]]
        cn.execute("""UPDATE programme SET items=?,published=1,rev=rev+1
                      WHERE id=1 AND rev=1 AND published=0 AND items=?""",
                   (guest_items, json.dumps(old_sample)))
    return key_file.read_text(encoding="utf-8").strip()


def string(value, maximum, required=False):
    if not isinstance(value, str) or len(value) > maximum:
        raise Problem(400,"Please check the text length.")
    value = value.strip()
    if required and not value:
        raise Problem(400,"Please fill in the required fields.")
    return value


def schedule(cn, private=False):
    row = cn.execute("SELECT * FROM programme WHERE id=1").fetchone()
    data = {"items":json.loads(row["items"]) if private or row["published"] else [],
            "published":bool(row["published"])}
    if private:
        data["rev"] = row["rev"]
    return data


def session_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


class Handler(BaseHTTPRequestHandler):
    server_version = "MKReception"

    def reply(self, status, content, kind="application/json; charset=utf-8", cookie=None, cache=False):
        if isinstance(content, dict):
            content = json.dumps(content,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control","public, max-age=3600" if cache else "no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("X-Frame-Options","DENY")
        self.send_header("Content-Security-Policy","default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        if cookie:
            self.send_header("Set-Cookie",cookie)
        self.end_headers()
        self.wfile.write(content)

    def run_request(self, method):
        try:
            path = unquote(urlsplit(self.path).path)
            if path.startswith("/api/"):
                with closing(db()) as cn, cn:
                    content,cookie = self.api(cn,path,method)
                self.reply(200,content,cookie=cookie)
            elif method == "GET":
                base = PUBLIC
                if path in ("/","/organiser","/organiser/","/admin","/admin/"):
                    name = "index.html"
                elif path in ("/vendor/three.module.min.js","/vendor/three.core.min.js"):
                    base, name = PUBLIC/"lib", path.rsplit("/",1)[1]
                else:
                    name = path.lstrip("/")
                file = (base/name).resolve()
                if not file.is_relative_to(base) or not file.is_file():
                    raise Problem(404,"Page not found.")
                kind = "application/javascript" if file.suffix==".js" else mimetypes.guess_type(file)[0] or "application/octet-stream"
                self.reply(200,file.read_bytes(),kind,cache=path.startswith(("/assets/","/vendor/")))
            else:
                raise Problem(404,"Page not found.")
        except Problem as e:
            self.reply(e.status,{"error":str(e)})
        except sqlite3.IntegrityError:
            self.reply(409,{"error":"That seat is already assigned. Choose another seat."})
        except (BrokenPipeError,ConnectionResetError):
            pass
        except sqlite3.OperationalError:
            self.reply(503,{"error":"The database is busy. Please try again."})

    def do_GET(self):
        self.run_request("GET")

    def do_POST(self):
        self.run_request("POST")

    def body(self):
        origin = self.headers.get("Origin")
        if (origin and urlsplit(origin).netloc != self.headers.get("Host")) or self.headers.get("X-MK-Request") != "1":
            raise Problem(403,"Open the guide on this site to make changes.")
        try:
            n = int(self.headers.get("Content-Length","0"))
            if n < 0 or n > 65536:
                raise Problem(413,"This request is too large.")
            data = json.loads(self.rfile.read(n))
            if not isinstance(data,dict):
                raise ValueError()
            return data
        except (ValueError,UnicodeError):
            raise Problem(400,"Invalid request.")

    def api(self, cn, path, method):
        data = self.body() if method=="POST" else {}
        if (method,path)==("GET","/api/programme"):
            return schedule(cn),None
        if (method,path)==("POST","/api/invitation"):
            code = string(data.get("code"),64).upper()
            row = cn.execute("SELECT name,table_id,seat FROM guests WHERE invite=?",(code,)).fetchone()
            if not row:
                raise Problem(404,"That invitation code was not found.")
            return dict(row),None
        if (method,path)==("POST","/api/login"):
            now = int(time.time())
            ip = self.client_address[0]
            cn.execute("DELETE FROM attempts WHERE at<?",(now-600,))
            if cn.execute("SELECT COUNT(*) FROM attempts WHERE ip=?",(ip,)).fetchone()[0]>=10:
                raise Problem(429,"Too many attempts. Try again in ten minutes.")
            supplied = string(data.get("key"),200)
            if not hmac.compare_digest(supplied.encode(),self.server.admin_key.encode()):
                cn.execute("INSERT INTO attempts VALUES(?,?)",(ip,now))
                cn.commit()
                raise Problem(401,"The organiser key is incorrect.")
            raw = secrets.token_urlsafe(32)
            cn.execute("DELETE FROM attempts WHERE ip=?",(ip,))
            cn.execute("DELETE FROM sessions WHERE expires<=?",(now,))
            cn.execute("INSERT INTO sessions VALUES(?,?)",(session_hash(raw),now+28800))
            return {"ok":True},"mk_session="+raw+"; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800"
        cookie=SimpleCookie()
        cookie.load(self.headers.get("Cookie",""))
        value=cookie.get("mk_session")
        token=session_hash(value.value) if value else ""
        if not cn.execute("SELECT 1 FROM sessions WHERE token=? AND expires>?",(token,time.time())).fetchone():
            raise Problem(401,"Sign in with the organiser key.")
        if (method,path)==("POST","/api/logout"):
            cn.execute("DELETE FROM sessions WHERE token=?",(token,))
            return {"ok":True},"mk_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
        if (method,path)==("GET","/api/desk"):
            guests=[dict(r) for r in cn.execute("SELECT * FROM guests ORDER BY name COLLATE NOCASE,id")]
            return {"guests":guests,"programme":schedule(cn,True)},None
        if (method,path)==("POST","/api/guest"):
            name=string(data.get("name"),120,True)
            table,seat=data.get("table_id"),data.get("seat")
            if not (table is None and seat is None):
                if not isinstance(table,str) or table not in CAPACITY or type(seat) is not int or not 1<=seat<=CAPACITY[table]:
                    raise Problem(400,"Choose a valid table and chair.")
            if data.get("id") is None:
                code=secrets.token_hex(8).upper()
                cur=cn.execute("INSERT INTO guests(name,invite,table_id,seat) VALUES(?,?,?,?)",(name,code,table,seat))
                gid=cur.lastrowid
            else:
                gid=data["id"]
                if type(gid) is not int or type(data.get("rev")) is not int:
                    raise Problem(400,"Invalid guest.")
                cur=cn.execute("UPDATE guests SET name=?,table_id=?,seat=?,rev=rev+1 WHERE id=? AND rev=?",(name,table,seat,gid,data.get("rev")))
                if cur.rowcount!=1:
                    raise Problem(409,"This guest changed in another session. Refresh and try again.")
            return dict(cn.execute("SELECT * FROM guests WHERE id=?",(gid,)).fetchone()),None
        if (method,path)==("POST","/api/programme"):
            items=data.get("items")
            if not isinstance(items,list) or len(items)>100 or type(data.get("published")) is not bool or type(data.get("rev")) is not int:
                raise Problem(400,"Invalid programme.")
            clean=[]
            for item in items:
                if not isinstance(item,dict):
                    raise Problem(400,"Invalid programme entry.")
                when=string(item.get("time",""),5)
                if when and not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",when):
                    raise Problem(400,"Use a valid time for each scheduled item.")
                clean.append({"time":when,"title":string(item.get("title"),100,True),"place":string(item.get("place",""),100)})
            if data["published"] and not clean:
                raise Problem(400,"Add an item before publishing.")
            cur=cn.execute("UPDATE programme SET items=?,published=?,rev=rev+1 WHERE id=1 AND rev=?",(json.dumps(clean),data["published"],data["rev"]))
            if cur.rowcount!=1:
                raise Problem(409,"The programme changed in another session. Refresh before saving.")
            return schedule(cn,True),None
        raise Problem(404,"Page not found.")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8765)
    args=parser.parse_args()
    server=ThreadingHTTPServer(("127.0.0.1",args.port),Handler)
    server.admin_key=initialise()
    print(f"Martin and Pearl’s guest guide ready at http://127.0.0.1:{server.server_port}/",flush=True)
    print(f"Organiser key file: {DATA / 'organiser-key.txt'}",flush=True)
    server.serve_forever()
