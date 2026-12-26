"""Loopback-only classroom demo. No university credentials or network calls."""
import argparse
import hmac
import json
import mimetypes
import re
import sqlite3
from datetime import datetime
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
PREFIX = "/labs/api"
DISHES = json.loads((ROOT / "data/dishes.json").read_text(encoding="utf-8"))
BY_ID = {d["id"]: d for d in DISHES}
# These publicly documented demo keys identify disposable demo namespaces.
KEYS = {f"00000000-0000-4000-8000-{i:012d}": i for i in (1, 2)}
CATEGORIES = ("soup", "main-course", "salad", "drink", "dessert")
DISH_FIELDS = {c.replace("-", "_") + "_id": c for c in CATEGORIES}
REQUIRED = ("full_name", "email", "phone", "delivery_address", "delivery_type")
EDITABLE = {*REQUIRED, "delivery_time", "comment"}
CREATE_FIELDS = EDITABLE | {"subscribe", *DISH_FIELDS}
COMBOS = {
    frozenset(combo.split())
    for combo in (
        "soup main-course salad drink",
        "soup main-course drink",
        "soup salad drink",
        "main-course salad drink",
        "main-course drink",
    )
}
BODY_LIMIT = 16384


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def database(path):
    return sqlite3.connect(path, timeout=5.0)


def initialize(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with database(path) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner INTEGER NOT NULL,
            payload TEXT NOT NULL
        )""")


def validate(order, *, check_time):
    for key in REQUIRED:
        value = order.get(key)
        if not isinstance(value, str) or not value.strip() or len(value) > 400:
            raise ApiError(400, f"Заполните поле {key}.")
        order[key] = value.strip()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", order["email"]):
        raise ApiError(400, "Некорректный email.")
    if not isinstance(order.get("comment"), str) or len(order["comment"]) > 2000:
        raise ApiError(400, "Комментарий должен содержать не более 2000 знаков.")
    if type(order.get("subscribe")) not in (int, bool) or order["subscribe"] not in (0, 1):
        raise ApiError(400, "Поле subscribe принимает 0 или 1.")
    order["subscribe"] = int(order["subscribe"])
    if order["delivery_type"] not in ("now", "by_time"):
        raise ApiError(400, "Выберите корректный тип доставки.")
    if order["delivery_type"] == "now":
        order["delivery_time"] = None
    else:
        value = order.get("delivery_time")
        if not isinstance(value, str) or not re.fullmatch(r"\d\d:\d\d", value):
            raise ApiError(400, "Укажите время доставки в формате ЧЧ:ММ.")
        hours, minutes = map(int, value.split(":"))
        unit = hours * 60 + minutes
        if minutes > 59 or minutes % 5 or not 420 <= unit <= 1380:
            raise ApiError(400, "Время доставки с 07:00 до 23:00, шаг 5 минут.")
        now = datetime.now()
        if check_time and unit < now.hour * 60 + now.minute:
            raise ApiError(400, "Время доставки не может быть раньше текущего.")
    chosen = set()
    for field, category in DISH_FIELDS.items():
        value = order.get(field)
        if value is None:
            continue
        if type(value) is not int or BY_ID.get(value, {}).get("category") != category:
            raise ApiError(400, f"Некорректный идентификатор блюда: {field}.")
        chosen.add(category)
    if frozenset(chosen - {"dessert"}) not in COMBOS:
        raise ApiError(400, "Выберите полный набор блюд для одного из комбо.")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        # Record method/path only; never log demo keys or form values.
        if len(args) >= 2 and hasattr(self, "path"):
            print(f"{self.command} {urlsplit(self.path).path} -> {args[1]}", flush=True)

    def send_bytes(self, status, body, content_type, *, head=False):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if not head:
            self.wfile.write(body)

    def send_json(self, status, data, method):
        self.send_bytes(
            status, json.dumps(data, ensure_ascii=False).encode(),
            "application/json; charset=utf-8", head=method == "HEAD"
        )

    def read_data(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as exc:
            raise ApiError(400, "Некорректный размер запроса.") from exc
        if length > BODY_LIMIT:
            raise ApiError(413, "Слишком большой запрос.")
        if length <= 0:
            raise ApiError(400, "Передайте данные заказа.")
        raw = self.rfile.read(length)
        kind = self.headers.get_content_type()
        if kind == "application/json":
            try:
                data = json.loads(raw)
            except (ValueError, UnicodeError) as exc:
                raise ApiError(400, "Некорректный JSON.") from exc
        elif kind == "multipart/form-data":
            try:
                content_header = self.headers["Content-Type"].encode("ascii")
                msg = BytesParser(policy=policy.default).parsebytes(
                    b"Content-Type: " + content_header + b"\r\n\r\n" + raw
                )
                if not msg.is_multipart() or msg.defects:
                    raise ValueError("invalid multipart body")
                data = {}
                for part in msg.iter_parts():
                    name = part.get_param("name", header="content-disposition")
                    if not name or name in data or part.get_filename():
                        raise ValueError("invalid field")
                    value = part.get_payload(decode=True).decode("utf-8")
                    data[name] = (
                        int(value) if name in {*DISH_FIELDS, "subscribe"} and value
                        else None if name in DISH_FIELDS and not value
                        else value
                    )
            except (ValueError, UnicodeError, AttributeError) as exc:
                raise ApiError(400, "Некорректные поля формы.") from exc
        else:
            raise ApiError(415, "Используйте JSON или multipart/form-data.")
        if not isinstance(data, dict):
            raise ApiError(400, "Ожидается объект с полями заказа.")
        return data

    def serve_order(self, method, ident, owner):
        query = "SELECT id, payload FROM orders WHERE owner=?"
        with database(self.server.db_path) as db:
            if method in ("POST", "PUT", "DELETE"):
                db.execute("BEGIN IMMEDIATE")
            if ident is not None:
                row = db.execute(query + " AND id=?", (owner, ident)).fetchone()
                if not row:
                    raise ApiError(404, "Заказ не найден.")
                current = json.loads(row[1])
                current["id"] = row[0]
                if method in ("GET", "HEAD"):
                    return 200, current
                if method == "DELETE":
                    db.execute("DELETE FROM orders WHERE id=? AND owner=?", (ident, owner))
                    return 200, current
                if method == "PUT":
                    data = self.read_data()
                    if set(data) - EDITABLE:
                        raise ApiError(400, "Некоторые поля нельзя редактировать.")
                    current.update(data)
                    validate(current, check_time=bool({"delivery_type", "delivery_time"} & data.keys()))
                    current["updated_at"] = datetime.now().isoformat(" ", timespec="milliseconds")
                    db.execute("UPDATE orders SET payload=? WHERE id=? AND owner=?",
                               (json.dumps(current, ensure_ascii=False), ident, owner))
                    return 200, current
            else:
                if method in ("GET", "HEAD"):
                    rows = db.execute(query + " ORDER BY id DESC", (owner,)).fetchall()
                    return 200, [dict(json.loads(payload), id=order_id) for order_id, payload in rows]
                if method == "POST":
                    data = self.read_data()
                    if set(data) - CREATE_FIELDS:
                        raise ApiError(400, "Переданы неизвестные поля заказа.")
                    now = datetime.now().isoformat(" ", timespec="milliseconds")
                    order = dict.fromkeys(DISH_FIELDS)
                    order.update(comment="", subscribe=0, delivery_time=None)
                    order.update(data)
                    validate(order, check_time=True)
                    count = db.execute("SELECT COUNT(*) FROM orders WHERE owner=?", (owner,)).fetchone()[0]
                    if count >= 10:
                        raise ApiError(400, "Допускается не больше 10 заказов.")
                    order.update(student_id=owner, created_at=now, updated_at=now)
                    cursor = db.execute("INSERT INTO orders (owner,payload) VALUES (?,?)",
                                        (owner, json.dumps(order, ensure_ascii=False)))
                    return 201, dict(order, id=cursor.lastrowid)
        raise ApiError(405, "Метод не поддерживается.")

    def serve_api(self, uri, method):
        match = re.fullmatch(PREFIX + r"/(dishes|orders)(?:/([0-9]{1,12}))?/?", uri.path)
        if not match:
            raise ApiError(404, "Маршрут API не найден.")
        resource, ident = match.groups()
        ident = int(ident) if ident is not None else None
        if resource == "dishes":
            if method not in ("GET", "HEAD"):
                raise ApiError(405, "Меню доступно только для чтения.")
            if ident is not None and ident not in BY_ID:
                raise ApiError(404, "Блюдо не найдено.")
            return 200, DISHES if ident is None else BY_ID[ident]
        keys = parse_qs(uri.query).get("api_key", [])
        key = keys[0] if len(keys) == 1 and keys[0].isascii() else ""
        owner = next((i for token, i in KEYS.items() if hmac.compare_digest(token, key)), None)
        if not owner:
            raise ApiError(401, "Укажите действующий демонстрационный API-ключ в api_key.")
        return self.serve_order(method, ident, owner)

    def handle_request(self, method):
        host = self.headers.get("Host", "")
        port = self.server.server_port
        if host not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
            self.send_json(403, {"error": "Стенд доступен только на loopback."}, method)
            return
        origin = self.headers.get("Origin")
        if origin is not None and origin != "http://" + host:
            self.send_json(403, {"error": "Запрос с другого сайта запрещён."}, method)
            return
        uri = urlsplit(self.path)
        try:
            if uri.path.startswith(PREFIX + "/"):
                status, result = self.serve_api(uri, method)
                self.send_json(status, result, method)
                return
            if method not in ("GET", "HEAD"):
                raise ApiError(405, "Метод не поддерживается.")
            path = unquote(uri.path)
            if path == "/":
                self.send_response(303)
                self.send_header("Location", "/lab10/menu.html")
                self.end_headers()
                return
            if re.fullmatch(r"/lab(?:7|8|9|10)/", path):
                path += "index.html"
            if path.startswith("/demo-assets/"):
                base, relative = ROOT / "data/dish-images", path[len("/demo-assets/"):]
            elif path.startswith("/assets/"):
                base, relative = ROOT / "assets", path[len("/assets/"):]
            elif re.match(r"^/lab(?:7|8|9|10)/", path):
                lab, relative = path[1:].split("/", 1)
                base = ROOT / lab
            else:
                raise ApiError(404, "Страница не найдена.")
            if any(part.startswith(".") for part in relative.split("/")):
                raise ApiError(404, "Страница не найдена.")
            target = (base / relative).resolve()
            if not target.is_relative_to(base) or not target.is_file() or target.suffix == ".md":
                raise ApiError(404, "Страница не найдена.")
            mime = mimetypes.guess_type(target)[0] or "application/octet-stream"
            self.send_bytes(200, target.read_bytes(), mime, head=method == "HEAD")
        except ApiError as exc:
            self.send_json(exc.status, {"error": str(exc)}, method)
        except (BrokenPipeError, ConnectionResetError):
            return
        except sqlite3.Error:
            self.send_json(503, {"error": "Хранилище временно недоступно."}, method)

    def do_GET(self):
        self.handle_request("GET")

    def do_HEAD(self):
        self.handle_request("HEAD")

    def do_POST(self):
        self.handle_request("POST")

    def do_PUT(self):
        self.handle_request("PUT")

    def do_DELETE(self):
        self.handle_request("DELETE")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--db", type=Path, default=ROOT / ".demo-data/orders.sqlite3")
    args = parser.parse_args()
    initialize(args.db)
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.db_path = args.db
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
