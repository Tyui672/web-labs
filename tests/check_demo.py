"""Integration checks with a real server and disposable data, no mocks."""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
A = "00000000-0000-4000-8000-000000000001"
B = "00000000-0000-4000-8000-000000000002"


def request(base, path, status=200, *, method="GET", data=None, key=None,
            headers=None, raw=None):
    if key:
        path += "?api_key=" + key
    headers = dict(headers or {})
    if data is not None:
        raw = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    req = Request(base + path, data=raw, headers=headers, method=method)
    try:
        res = urlopen(req, timeout=5)
    except HTTPError as exc:
        res = exc
    with res:
        assert res.status == status, (method, path, res.status, res.read())
        return json.load(res)


def start(db):
    process = subprocess.Popen(
        [sys.executable, "-u", str(ROOT / "serve_demo.py"), "--port", "0",
         "--db", str(db)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True,
    )
    url = process.stdout.readline().strip()
    if not url.startswith("http://127.0.0.1:"):
        process.kill()
        raise RuntimeError(url)
    return process, url.rstrip("/")


def stop(process):
    process.terminate()
    process.communicate(timeout=10)


def run_api(base):
    def req(path, *args, **kwargs):
        return request(base, "/labs/api" + path, *args, **kwargs)

    dishes = req("/dishes")
    assert len(dishes) == 30
    assert {d["category"] for d in dishes} == {"soup", "main-course", "salad", "drink", "dessert"}
    dish = next(d for d in dishes if d["category"] == "main-course")
    drink = next(d for d in dishes if d["category"] == "drink")
    assert req("/dishes/" + str(dish["id"])) == dish
    with urlopen(base + dish["image"], timeout=5) as r:
        assert r.headers.get_content_type() == "image/jpeg"
        assert r.read(2) == b"\xff\xd8"
    req("/dishes/999", 404)
    req("/dishes", 405, method="POST", data={})
    req("/orders", 401)
    req("/orders", 401, key="invalid")
    req("/orders", 403, key=A, headers={"Origin": "https://example.invalid"})
    assert req("/orders", key=A) == []
    good = {
        "full_name": "Тестовый пользователь", "email": "demo@example.test",
        "phone": "+70000000000", "delivery_address": "Тестовая улица, 1",
        "delivery_type": "now", "comment": "Проверка",
        "main_course_id": dish["id"], "drink_id": drink["id"], "subscribe": 1,
    }
    req("/orders", 400, method="POST", data={}, key=A)
    req("/orders", 400, method="POST", data=dict(good, drink_id=None), key=A)
    req("/orders", 400, method="POST", data=dict(good, drink_id=dish["id"]), key=A)
    req("/orders", 400, method="POST", data=dict(good, delivery_type="by_time", delivery_time="23:05"), key=A)
    req("/orders", 400, method="POST", raw=b"{", headers={"Content-Type": "application/json"}, key=A)
    order = req("/orders", 201, method="POST", data=good, key=A)
    path = "/orders/" + str(order["id"])
    assert req(path, key=A) == order and order["created_at"] and order["student_id"] == 1
    assert req("/orders", key=B) == []
    for method in ("GET", "PUT", "DELETE"):
        req(path, 404, method=method, key=B, data={} if method == "PUT" else None)
    updated = req(path, method="PUT", data={"comment": "Изменено"}, key=A)
    assert updated["comment"] == "Изменено" and updated["created_at"] == order["created_at"]
    req(path, 400, method="PUT", data={"student_id": 2}, key=A)
    boundary = "offline-demo-test"
    body = "".join(
        f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'
        for key, value in good.items()
    ) + f"--{boundary}--\r\n"
    newest = req("/orders", 201, method="POST", raw=body.encode(), key=A,
                 headers={"Content-Type": "multipart/form-data; boundary=" + boundary})
    assert req("/orders", key=A)[0]["id"] == newest["id"]
    for _ in range(8):
        req("/orders", 201, method="POST", data=good, key=A)
    req("/orders", 400, method="POST", data=good, key=A)
    assert req(path, method="DELETE", key=A) == updated
    req(path, 404, key=A)
    assert len(req("/orders", key=A)) == 9
    print("API: меню, JSON и multipart, CRUD, валидация, изоляция, лимит 10 — OK")
    return newest["id"]


def run_browser(base):
    from playwright.sync_api import expect, sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        ctx = browser.new_context(viewport={"width": 375, "height": 900}, offline=False)
        page = ctx.new_page()
        page.set_default_timeout(6000)
        errors = []
        offsite = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("request", lambda req: offsite.append(req.url) if not req.url.startswith(base) else None)
        for lab in (7, 8, 9, 10):
            page.goto(f"{base}/lab{lab}/menu.html")
            expect(page.locator(".dish-card")).to_have_count(30)
            images = page.locator(".dish-card img")
            images.evaluate_all("imgs => imgs.forEach(i => i.loading = 'eager')")
            page.wait_for_function(
                "Array.from(document.querySelectorAll('.dish-card img')).every(i => i.complete && i.naturalWidth > 0)"
            )
            assert images.count() == 30
            for section in ("soup", "main-course", "salad", "drink", "dessert"):
                expect(page.locator(f"#dishes-{section} .dish-card")).to_have_count(6)
        page.goto(f"{base}/lab8/menu.html")
        page.locator('section:has(#dishes-soup) button[data-kind=veg]').click()
        expect(page.locator("#dishes-soup .dish-card:visible")).to_have_count(2)
        page.locator("#dishes-main-course .dish-add").first.click()
        expect(page.locator("#checkout-link")).to_have_attribute("aria-disabled", "true")
        page.locator("#dishes-drink .dish-add").first.click()
        pick = page.evaluate("JSON.parse(localStorage.getItem('polden-order'))")
        assert set(pick) == {"main-course", "drink"} and all(isinstance(v, int) for v in pick.values())
        page.reload()
        expect(page.locator("#checkout-link")).to_have_attribute("aria-disabled", "false")
        page.locator("#checkout-link").click()
        expect(page.locator("#composition-grid .dish-card")).to_have_count(2)
        page.locator("#composition-grid .dish-add").first.click()
        expect(page.locator("#composition-grid .dish-card")).to_have_count(1)
        page.goto(f"{base}/lab8/menu.html")
        page.locator("#dishes-main-course .dish-add").first.click()
        if page.locator("#checkout-link").get_attribute("aria-disabled") == "true":
            page.locator("#dishes-drink .dish-add").first.click()
        page.locator("#checkout-link").click()
        expect(page.locator("#composition-grid .dish-card")).to_have_count(2)
        form = page.locator("#order-form")
        form.locator('[name=full_name]').fill("Имя для проверки")
        form.locator('[name=email]').fill("browser@demo")
        form.locator('[name=phone]').fill("+70000000000")
        form.locator('[name=delivery_address]').fill("Демо 1")
        with page.expect_response(lambda r: "/labs/api/orders?" in r.url and r.request.method == "POST") as bad:
            form.locator('[type=submit]').click()
        assert bad.value.status == 400
        expect(page.locator(".notification-text")).to_contain_text("Не удалось оформить заказ")
        assert page.evaluate("localStorage.getItem('polden-order')") is not None
        page.locator(".notification-button").click()
        form.locator('[name=email]').fill("browser@example.test")
        with page.expect_response(lambda r: "/labs/api/orders?" in r.url and r.request.method == "POST") as pending:
            form.locator('[type=submit]').click()
        response = pending.value
        assert response.status == 201
        order_id = response.json()["id"]
        expect(page.locator(".notification-text")).to_contain_text("оформлен")
        assert page.evaluate("localStorage.getItem('polden-order')") is None
        page.goto(f"{base}/lab9/orders.html")
        row = page.locator(f'#orders-body tr[data-id="{order_id}"]')
        expect(row).to_have_count(1)
        row.get_by_role("button", name="Подробнее").click()
        expect(page.locator("#view-modal")).to_contain_text("Имя для проверки")
        expect(page.locator("#view-modal")).to_contain_text("Стоимость")
        page.locator("#view-modal").get_by_role("button", name="Ок", exact=True).click()
        row.get_by_role("button", name="Редактирование").click()
        page.locator("#edit-address").fill("Демо 2")
        page.locator("#edit-form").get_by_role("button", name="Сохранить").click()
        expect(page.locator(".notification-text")).to_contain_text("успешно изменён")
        page.locator(".notification-button").click()
        row.get_by_role("button", name="Подробнее").click()
        expect(page.locator("#view-modal")).to_contain_text("Демо 2")
        page.locator("#view-modal").get_by_role("button", name="Ок", exact=True).click()
        row.get_by_role("button", name="Удаление").click()
        page.locator("#delete-modal").get_by_role("button", name="Да", exact=True).click()
        expect(page.locator(".notification-text")).to_contain_text("успешно удалён")
        expect(row).to_have_count(0)
        page.goto(f"{base}/lab10/landing.html")
        expect(page.locator(".navbar-toggler")).to_be_visible()
        page.locator(".navbar-toggler").click()
        expect(page.locator("#landing-nav.show")).to_be_visible()
        for width in (375, 768, 1280):
            page.set_viewport_size({"width": width, "height": 900})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert errors == [], errors
        assert offsite == [], offsite
        browser.close()
    print("Chromium: ЛР 7–10, фильтр, корзина, оформление, модалки, редактирование и удаление; лендинг 375/768/1280 px — OK")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", action="store_true", help="also use Playwright and Chromium")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        db = Path(temp) / "orders.sqlite3"
        process, base = start(db)
        try:
            newest = run_api(base)
        finally:
            stop(process)
        process, base = start(db)
        try:
            assert request(base, f"/labs/api/orders/{newest}", key=A)["id"] == newest
            print("SQLite: заказы сохранились после перезапуска — OK")
        finally:
            stop(process)
        if args.browser:
            process, base = start(Path(temp) / "browser.sqlite3")
            try:
                run_browser(base)
            finally:
                stop(process)


if __name__ == "__main__":
    main()
