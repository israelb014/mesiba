#!/usr/bin/env python3
"""שרת דמה מקומי לבדיקות הקצה-לקצה של חיבור הצמיד. אין כאן שום שרת אמיתי ושום אסימון אמיתי.

GET /api/mesiba/v1/days  (Authorization: Bearer <token>)  עם from / to / since.
מצב השרת נקבע בקובץ state/mode: v1 (נתונים ראשונים), v2 (היום התעדכן), 401 (האסימון בוטל).
כל בקשה נרשמת ב-state/requests.log.
"""
import datetime as dt
import http.server
import json
import os
import ssl
import sys
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(HERE, "state")
TOKEN = "e2e-token-not-a-real-one"
TODAY = dt.date(2026, 12, 6)  # שעון האמולטור בתרחיש


def day(d, i, version):
    rec = {
        "date": d.isoformat(),
        "updated_at": f"{d.isoformat()}T21:00:00Z",
        "steps": 5000 + (i * 377) % 6000,
        "distance_m": 3500 + (i * 211) % 4000,
        "active_kcal": 300 + (i * 17) % 250,
        "total_kcal": 1800 + (i * 23) % 400,
        "sleep": {
            "start": f"{(d - dt.timedelta(days=1)).isoformat()}T21:{10 + i % 40:02d}:00Z",
            "end": f"{d.isoformat()}T04:{15 + i % 40:02d}:00Z",
            "minutes": 380 + (i * 37) % 120,
            "score": 70 + i % 25,
        },
        "recharge": {"status": ["ok", "good", "compromised", "very_good"][i % 4], "ans": round(-1 + (i % 5) * 0.6, 1)},
        # דופק מנוחה חסר ברוב הימים, כמו בנתונים האמיתיים
        "hr": {"resting": 56 + i % 6 if i % 5 == 0 else None, "avg": 70 + i % 8, "min": 47 + i % 4, "max": 130 + i % 30},
        "workouts": [],
    }
    if i % 9 == 4:  # יום עם שדות חסרים, כמו בחיים
        rec.update({"steps": None, "sleep": None, "recharge": None, "hr": None, "total_kcal": None})
    if d == TODAY:
        rec.update(
            {
                "updated_at": "2026-12-06T05:00:00Z",
                "steps": 8432,
                "distance_m": 6100,
                "active_kcal": 420,
                "total_kcal": 2010,
                "sleep": {"start": "2026-12-05T21:40:00Z", "end": "2026-12-06T04:55:00Z", "minutes": 435, "score": 82},
                "recharge": {"status": "good", "ans": 1.5},
                "hr": {"resting": 58, "avg": 71, "min": 49, "max": 142},
                "workouts": [{"start": "2026-12-06T06:00:00Z", "minutes": 30, "sport": "running", "kcal": 250, "avg_hr": 140, "distance_m": 4200}],
            }
        )
        if version == "v2":  # הצמיד סונכרן שוב: עוד צעדים ועוד אימון
            rec.update({"updated_at": "2026-12-06T08:30:00Z", "steps": 9321})
            rec["workouts"].append({"start": "2026-12-06T07:30:00Z", "minutes": 20, "sport": "yoga", "kcal": None, "avg_hr": None, "distance_m": None})
    return rec


def days(version):
    return [day(TODAY - dt.timedelta(days=29 - i), i, version) for i in range(30)]


def mode():
    try:
        with open(os.path.join(STATE, "mode")) as f:
            return f.read().strip() or "v1"
    except OSError:
        return "v1"


def parse_iso(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        q = dict(urllib.parse.parse_qsl(url.query))
        m = mode()
        auth = self.headers.get("Authorization", "")
        with open(os.path.join(STATE, "requests.log"), "a") as f:
            f.write(f"{m} {url.path} {json.dumps(q, sort_keys=True)} auth={'ok' if auth == 'Bearer ' + TOKEN else 'bad'}\n")
        if url.path != "/api/mesiba/v1/days":
            return self._send(404, {"error": "not found"})
        if m == "401" or auth != "Bearer " + TOKEN:
            return self._send(401, {"error": "unauthorized"})
        out = days(m)
        if "from" in q:
            out = [d for d in out if d["date"] >= q["from"]]
        if "to" in q:
            out = [d for d in out if d["date"] <= q["to"]]
        if "since" in q:
            since = parse_iso(q["since"])
            out = [d for d in out if parse_iso(d["updated_at"]) > since]
        self._send(
            200,
            {
                "server_time": "2026-12-06T09:00:00Z" if m == "v2" else "2026-12-06T08:00:00Z",
                "last_polar_sync": "2026-12-06T08:30:00Z" if m == "v2" else "2026-12-06T05:00:00Z",
                "days": out,
            },
        )


def main():
    os.makedirs(STATE, exist_ok=True)
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8443
    srv = http.server.ThreadingHTTPServer(("0.0.0.0", port), Handler)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(os.path.join(STATE, "cert.pem"), os.path.join(STATE, "key.pem"))
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    print(f"mock band server on https://0.0.0.0:{port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
