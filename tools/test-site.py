#!/usr/bin/env python3
"""청약 가점 & 주담대 한도 계산소 로컬 QA (Playwright).

정적 파일을 가상 오리진(https://local.test/)으로 서빙해 서버 없이 검사합니다.
"""
import json
import mimetypes
import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
SHOTS.mkdir(exist_ok=True)
BASE = "https://local.test/"
report = {"checks": [], "errors": [], "console": [], "requests": []}


def check(name, ok, detail=""):
    report["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)})
    if not ok:
        report["errors"].append(f"{name}: {detail}")
    print(("  ok   " if ok else "  FAIL ") + name + ((" :: " + str(detail)) if detail and not ok else ""))


def serve(route):
    url = route.request.url
    path = url[len(BASE):].split("?")[0].split("#")[0]
    if path.startswith("housing-loan-lab/"):
        path = path[len("housing-loan-lab/"):]
    if path == "":
        path = "index.html"
    target = (ROOT / path).resolve()
    if not str(target).startswith(str(ROOT)) or not target.exists() or target.is_dir():
        route.fulfill(status=404, body="not found", content_type="text/plain")
        return
    ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
    route.fulfill(status=200, body=target.read_bytes(), content_type=ctype,
                  headers={"cache-control": "no-store"})


def set_field(page, sel, value):
    page.fill(sel, "")
    page.type(sel, value)
    page.wait_for_timeout(150)


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR",
                              accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
    ctx.route(BASE + "**", serve)
    page = ctx.new_page()
    page.on("console", lambda m: (report["console"].append({"type": m.type, "text": m.text}),
                                  report["errors"].append("console:" + m.text) if m.type == "error" else None))
    page.on("pageerror", lambda e: report["errors"].append("pageerror:" + str(e)))
    page.on("request", lambda r: report["requests"].append(r.url))
    page.on("requestfailed", lambda r: report["errors"].append("requestfailed:" + r.url))

    print("\n[1] 첫 화면")
    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(300)
    check("제목", "청약 가점" in page.title(), page.title())
    check("h1 하나", page.locator("h1").count() == 1, page.locator("h1").count())
    check("탭 3개", page.locator("[role=tab]").count() == 3, page.locator("[role=tab]").count())
    check("첫 탭 선택", page.get_attribute("#tab-1", "aria-selected") == "true")
    check("1번 패널 보임", page.locator("#panel-1").is_visible())
    check("2·3번 패널 숨김", page.locator("#panel-2").is_hidden() and page.locator("#panel-3").is_hidden())
    check("빈 상태 안내", "생년월일" in page.inner_text("#r1"), page.inner_text("#r1")[:60])
    check("기준일 기본값", page.input_value("#f1-asof") != "", page.input_value("#f1-asof"))
    labels = page.evaluate("""() => {
      const inputs = [...document.querySelectorAll('input.money, input[type=date], select, input[type=checkbox], input[readonly]')];
      return inputs.filter(el => !document.querySelector('label[for="' + el.id + '"]')).map(el => el.id);
    }""")
    check("모든 입력에 라벨", len(labels) == 0, labels)
    check("외부 도메인 요청 0건", all(u.startswith(BASE) for u in report["requests"]),
          [u for u in report["requests"] if not u.startswith(BASE)])
    check("자원 4개 이상 로드", len(report["requests"]) >= 4, len(report["requests"]))
    check("JS 오류 0건", not [e for e in report["errors"] if e.startswith(("pageerror", "console:"))], report["errors"])
    page.screenshot(path=str(SHOTS / "01-empty-desktop.png"), full_page=True)

    print("\n[2] ① 가점 예시")
    page.click("#demo-1")
    page.wait_for_timeout(320)
    r1 = page.inner_text("#r1")
    check("총점 57점", "57점" in page.inner_text("#r1-big"), page.inner_text("#r1-big"))
    check("무주택 9년 1개월", "9년 1개월" in page.inner_text("#r1-bars"), page.inner_text("#r1-bars")[:200])
    check("부양가족 3명 20점", "3명" in r1, r1[:200])
    check("통장 14년 5개월", "14년 5개월" in r1, r1[:300])
    check("배우자 +3점", "+3점" in r1, r1[:300])
    check("배점 막대 3개", page.locator("#r1-bars .scorebar").count() == 3,
          page.locator("#r1-bars .scorebar").count())
    check("계산 과정 펼침 가능", page.locator("#r1-detail-wrap").is_visible())
    page.click("#r1-detail-wrap > summary")
    page.wait_for_timeout(200)
    rows = page.locator("#r1-detail tbody tr").count()
    check("배점표 6행", rows == 6, rows)
    page.screenshot(path=str(SHOTS / "02-chungyak.png"), full_page=True)

    print("\n[3] ① 입력 변경·복사·초기화")
    page.click("#copy-1")
    page.wait_for_timeout(300)
    clip = page.evaluate("navigator.clipboard.readText()")
    check("복사 내용", "57점" in clip and "무주택기간" in clip, clip[:120])
    page.select_option("#f1-married", "no")
    page.wait_for_timeout(250)
    check("미혼 — 혼인일 숨김", page.locator("#wrap-marriage").is_hidden())
    check("미혼 — 만 30세 기산", "2018-04-17" in page.inner_text("#r1"), page.inner_text("#r1")[:400])
    page.check("#f1-owned")
    page.wait_for_timeout(200)
    check("주택 이력 — 처분일 표시", page.locator("#wrap-dispose").is_visible())
    page.fill("#f1-dispose", "2022-03-15")
    page.wait_for_timeout(250)
    check("처분일 반영", "2022-03-15" in page.inner_text("#r1"), page.inner_text("#r1")[:400])
    page.click("#reset-1")
    page.wait_for_timeout(250)
    check("초기화 후 빈 상태", "생년월일" in page.inner_text("#r1"), page.inner_text("#r1")[:60])

    print("\n[4] ② 주담대 예시")
    page.click("#tab-2")
    page.wait_for_timeout(220)
    check("2번 패널 보임", page.locator("#panel-2").is_visible())
    page.click("#demo-2")
    page.wait_for_timeout(320)
    r2 = page.inner_text("#r2")
    check("한도 2억 7,517만원", "2억 7,517만원" in page.inner_text("#r2-big"), page.inner_text("#r2-big"))
    check("DSR 결정", "DSR 결정" in page.inner_text("#r2-tag"), page.inner_text("#r2-tag"))
    check("스트레스 3%", "+3%p" in r2, r2[:300])
    check("LTV 70%", "70%" in page.input_value("#f2-ltv") or "70%" in r2, page.input_value("#f2-ltv"))
    check("월 상환액", "1,460,437원" in r2, r2[:600])
    check("필요 자기자금", "3억 2,482만원" in r2, r2[-400:])
    check("막대 4행", page.locator("#r2-chart .bc-row").count() == 4, page.locator("#r2-chart .bc-row").count())
    page.click("#r2-detail-wrap > summary")
    page.wait_for_timeout(200)
    rows2 = page.locator("#r2-detail tbody tr").count()
    check("계산 과정 13행", rows2 == 13, rows2)
    page.screenshot(path=str(SHOTS / "03-loan.png"), full_page=True)

    print("\n[5] ② 지역·유형·생애최초 변경")
    page.select_option("#f2-region", "capitalReg")
    page.wait_for_timeout(280)
    check("규제지역 LTV 40%", page.input_value("#f2-ltv") == "40", page.input_value("#f2-ltv"))
    check("규제지역 한도 2억 4,000만원", "2억 4,000만원" in page.inner_text("#r2-big"), page.inner_text("#r2-big"))
    check("LTV 결정", "LTV 결정" in page.inner_text("#r2-tag"), page.inner_text("#r2-tag"))
    page.select_option("#f2-region", "local")
    page.wait_for_timeout(280)
    check("지방 스트레스 0.75%", "0.75%p" in page.inner_text("#r2"), page.inner_text("#r2")[:300])
    check("지방 한도", "3억 4,647만원" in page.inner_text("#r2-big"), page.inner_text("#r2-big"))
    page.select_option("#f2-type", "fixed70")
    page.wait_for_timeout(280)
    check("고정형 스트레스 0", "0%p" in page.inner_text("#r2"), page.inner_text("#r2")[:300])
    page.check("#f2-first")
    page.wait_for_timeout(280)
    check("생애최초 지방 LTV 80%", page.input_value("#f2-ltv") == "80", page.input_value("#f2-ltv"))
    page.select_option("#f2-years", "40")
    page.wait_for_timeout(250)
    check("지방 40년 유지", "40년" in page.inner_text("#r2-sub"), page.inner_text("#r2-sub"))
    page.select_option("#f2-region", "capital")
    page.wait_for_timeout(250)
    check("수도권 30년 제한", "30년" in page.inner_text("#r2-sub"), page.inner_text("#r2-sub"))
    set_field(page, "#f2-other", "6000000")
    page.wait_for_timeout(280)
    check("기존 대출 반영", "6,000,000원" in page.inner_text("#r2"), page.inner_text("#r2")[:900])
    page.click("#demo-2")
    page.wait_for_timeout(250)

    print("\n[6] ③ 정책자금 예시")
    page.click("#tab-3")
    page.wait_for_timeout(220)
    page.click("#demo-3")
    page.wait_for_timeout(320)
    r3 = page.inner_text("#r3")
    check("디딤돌 유리", "디딤돌대출 유리" in page.inner_text("#r3-tag"), page.inner_text("#r3-tag"))
    check("디딤돌 3억 2,000만원", "3억 2,000만원" in page.inner_text("#r3-big"), page.inner_text("#r3-big"))
    check("디딤돌 금리 3.5%", "3.5%" in r3, r3[:500])
    check("보금자리 3억 5,000만원", "3억 5,000만원" in r3, r3[:600])
    check("요건 표 5행", page.locator("#r3-table tbody tr").count() == 5, page.locator("#r3-table tbody tr").count())
    page.screenshot(path=str(SHOTS / "04-policy.png"), full_page=True)
    set_field(page, "#f3-income", "90000000")
    page.wait_for_timeout(280)
    check("소득 초과 반영", "미충족" in page.inner_text("#r3"), page.inner_text("#r3")[:600])
    page.click("#demo-3")
    page.wait_for_timeout(250)

    print("\n[7] PNG 카드 저장")
    for tab, name in (("1", "chungyak-score.png"), ("2", "mortgage-limit.png"), ("3", "policy-loan.png")):
        page.click("#tab-" + tab)
        page.wait_for_timeout(200)
        page.click("#demo-" + tab)
        page.wait_for_timeout(300)
        with page.expect_download() as dl_info:
            page.click("#card-" + tab)
        dl = dl_info.value
        path = SHOTS / ("download-" + name)
        dl.save_as(str(path))
        check(f"{tab}번 PNG 저장", path.exists() and path.stat().st_size > 20000,
              path.stat().st_size if path.exists() else 0)
        check(f"{tab}번 파일명", dl.suggested_filename == name, dl.suggested_filename)

    print("\n[8] 새로고침 복원·키보드 탭")
    page.reload(wait_until="load")
    page.wait_for_timeout(350)
    check("새로고침 후 3번 탭 유지", page.get_attribute("#tab-3", "aria-selected") == "true")
    check("새로고침 후 결과 복원", "디딤돌대출 유리" in page.inner_text("#r3-tag"), page.inner_text("#r3-tag"))
    page.focus("#tab-3")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(200)
    check("키보드 → 첫 탭", page.get_attribute("#tab-1", "aria-selected") == "true")
    check("키보드 이동 후 패널", page.locator("#panel-1").is_visible())

    print("\n[9] 인쇄용 PDF")
    page.emulate_media(media="print")
    page.pdf(path=str(SHOTS / "print.pdf"), format="A4", print_background=True)
    page.emulate_media(media="screen")
    check("인쇄 PDF 생성", (SHOTS / "print.pdf").stat().st_size > 20000)

    print("\n[10] 다크 모드")
    dark = browser.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", color_scheme="dark")
    dark.route(BASE + "**", serve)
    dp = dark.new_page()
    dp.goto(BASE)
    dp.click("#demo-1")
    dp.wait_for_timeout(300)
    check("다크: 결과 표시", "57점" in dp.inner_text("#r1-big"), dp.inner_text("#r1-big"))
    dp.screenshot(path=str(SHOTS / "05-dark.png"), full_page=True)
    dark.close()

    print("\n[11] 모바일 390px")
    m = browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR", is_mobile=True,
                            has_touch=True, device_scale_factor=2, accept_downloads=True,
                            permissions=["clipboard-read", "clipboard-write"])
    m.route(BASE + "**", serve)
    mp = m.new_page()
    m_errs = []
    mp.on("pageerror", lambda e: m_errs.append(str(e)))
    mp.goto(BASE, wait_until="load")
    mp.wait_for_timeout(300)
    sw = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 가로스크롤 없음", sw <= 391, sw)
    mp.screenshot(path=str(SHOTS / "06-mobile-top.png"))
    mp.click("#demo-1")
    mp.wait_for_timeout(300)
    mp.evaluate("document.querySelector('#r1').scrollIntoView({block:'start'})")
    mp.wait_for_timeout(200)
    mp.screenshot(path=str(SHOTS / "07-mobile-chungyak.png"))
    sw2 = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 결과 후 가로스크롤 없음", sw2 <= 391, sw2)
    mp.click("#tab-2")
    mp.wait_for_timeout(200)
    mp.click("#demo-2")
    mp.wait_for_timeout(350)
    check("모바일 2번 가로스크롤 없음", mp.evaluate("document.documentElement.scrollWidth") <= 391,
          mp.evaluate("document.documentElement.scrollWidth"))
    mp.click("#tab-3")
    mp.wait_for_timeout(200)
    mp.click("#demo-3")
    mp.wait_for_timeout(350)
    check("모바일 3번 가로스크롤 없음", mp.evaluate("document.documentElement.scrollWidth") <= 391,
          mp.evaluate("document.documentElement.scrollWidth"))
    mp.evaluate("document.querySelector('#r3').scrollIntoView({block:'start'})")
    mp.wait_for_timeout(200)
    mp.screenshot(path=str(SHOTS / "08-mobile-policy.png"))
    check("모바일 JS 오류 0건", not m_errs, m_errs)
    m.close()

    print("\n[12] 보조 페이지")
    for path, needle in (("guide.html", "계산 기준"), ("about.html", "왜 이 계산기를"),
                         ("privacy.html", "개인정보 처리방침")):
        page.goto(BASE + path, wait_until="load")
        page.wait_for_timeout(200)
        check(f"{path} 로드", needle in page.inner_text("main"), page.inner_text("h1")[:40])
        check(f"{path} h1 하나", page.locator("h1").count() == 1)
    page.goto(BASE + "404.html", wait_until="load")
    page.wait_for_timeout(200)
    check("404 페이지", "페이지가 없습니다" in page.inner_text("body"), page.inner_text("h1")[:40])
    page.screenshot(path=str(SHOTS / "09-404.png"))

    print("\n[13] JSON-LD·메타")
    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(200)
    ld = page.evaluate("""() => {
      const el = document.querySelector('script[type="application/ld+json"]');
      try { return JSON.parse(el.textContent)['@graph'].map(g => g['@type']); } catch (e) { return ['parse-error']; }
    }""")
    check("JSON-LD 2개", ld == ["WebApplication", "FAQPage"], ld)
    check("canonical", page.get_attribute("link[rel=canonical]", "href").endswith("/housing-loan-lab/"),
          page.get_attribute("link[rel=canonical]", "href"))
    check("og:image", page.get_attribute("meta[property='og:image']", "content").endswith("og.png"))

    print("\n[14] 마무리")
    check("콘솔 오류 0건", not [e for e in report["errors"] if e.startswith(("pageerror", "console:"))], report["errors"][:6])
    check("실패 요청 0건", not [e for e in report["errors"] if e.startswith("requestfailed")])
    ext = [u for u in report["requests"] if not u.startswith(BASE)]
    check("외부 요청 0건(전체)", not ext, ext)

    report["summary"] = {"checks": len(report["checks"]), "failed": len(report["errors"]),
                         "requests": len(report["requests"]), "console": report["console"]}
    (SHOTS / "qa-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    browser.close()

print("")
print(f"checks: {len(report['checks'])} · failed: {len(report['errors'])}")
print("ALL PASS" if not report["errors"] else "FAILURES: " + str(report["errors"][:5]))
raise SystemExit(0 if not report["errors"] else 1)
