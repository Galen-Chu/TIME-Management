# -*- coding: utf-8 -*-
# Phase 7 一生儀表板 web 走查(DESIGN-ADDENDUM §D8)。
# 前置:npx expo start --web --port 8081;以裝有 selenium 的 Python 執行。
# web 資料層為 InMemory(重新載入即清空)——流程全程以 App 內導覽進行,不用直達 URL 重載。
import os
import shutil
import sys
import tempfile
import time

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.chrome.options import Options

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, ".shots", "lifetime")
os.makedirs(OUT, exist_ok=True)  # 目錄不存在時 chromedriver 會靜默丟圖

# 設定檔放專案外:放在專案內會被 Metro 檔案監看器看到而觸發整包重建(實測 131s 逾時)
PROFILE = os.path.join(tempfile.gettempdir(), "timecare-walkthrough-profile")
shutil.rmtree(PROFILE, ignore_errors=True)  # 每次全新設定檔(localStorage 會保留出生年月)

opts = Options()
opts.add_argument("--headless=new")
opts.add_argument("--window-size=402,874")
opts.add_argument("--user-data-dir=" + PROFILE)
opts.page_load_strategy = 'eager'
opts.set_capability("goog:loggingPrefs", {"browser": "ALL"})
d = webdriver.Chrome(options=opts)


FIND_JS = """
  const [sub, exact] = arguments;
  const hit = (e) => exact ? e.textContent.trim() === sub : e.textContent.includes(sub);
  const all = [...document.querySelectorAll('body *')].filter(hit);
  // 只取最內層(子元素都不命中者):JSX「＋ {t(...)}」會拆成多個文字節點,需以 textContent 比對
  return all.filter((e) => ![...e.children].some(hit));
"""


def find_text(sub, exact=False):
    return d.execute_script(FIND_JS, sub, exact)


def click_text(sub, timeout=10, last=False, exact=False):
    """點擊含(或完全等於)指定文字的最內層元素;先捲入畫面中央,避免被分頁列遮住。"""
    deadline = time.time() + timeout
    while time.time() < deadline:
        els = find_text(sub, exact)
        for el in reversed(els) if last else els:
            try:
                d.execute_script("arguments[0].scrollIntoView({block: 'center'})", el)
                time.sleep(0.2)
                el.click()
                return True
            except Exception:
                continue
        time.sleep(0.4)
    raise RuntimeError("click_text not found: " + sub)


def fill(label, value):
    el = d.find_element(By.CSS_SELECTOR, f'[aria-label="{label}"]')
    el.click()
    el.send_keys(Keys.CONTROL, "a")
    el.send_keys(value)


def has_text(sub):
    return bool(d.execute_script('return document.body.innerText.includes(arguments[0])', sub))


def shot(name):
    path = os.path.join(OUT, name + ".png")
    d.save_screenshot(path)
    print("shot:", name, os.path.getsize(path), "bytes")


def full_shot(name, pages=4):
    """長頁面分段截圖:逐段捲動可捲動容器(RN web ScrollView 為內層 div,非 document)。"""
    js_scroll = """
      const els = [...document.querySelectorAll('div')].filter(e => e.scrollHeight > e.clientHeight + 20
        && getComputedStyle(e).overflowY !== 'visible' && e.clientHeight > 300);
      const el = els[els.length - 1];
      if (!el) return -1;
      el.scrollTop = arguments[0];
      return el.scrollHeight;
    """
    total = d.execute_script(js_scroll, 0)
    time.sleep(0.6)
    shot(name + "-a")
    for i in range(1, pages):
        if total is None or total < 0 or i * 700 >= total:
            break
        d.execute_script(js_scroll, i * 700)
        time.sleep(0.6)
        shot(name + "-" + "abcdefgh"[i])
    d.execute_script(js_scroll, 0)


checks = []


def check(name, ok):
    checks.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name)


try:
    # 首次請求時 Metro 可能整包編譯(實測可達 130s,超過 selenium 120s 指令逾時):
    # 不用阻塞式 d.get,改為非阻塞導覽+輪詢等待 App 出現
    d.get("about:blank")
    d.execute_script("location.href = arguments[0]", "http://localhost:8081/")
    deadline = time.time() + 300
    while time.time() < deadline:
        try:
            if has_text("跳過") or has_text("今天"):
                break
        except Exception:
            pass
        time.sleep(2)
    time.sleep(3)
    if has_text("跳過"):
        click_text("跳過")
        time.sleep(3)

    click_text("統計", exact=True)
    time.sleep(3)
    click_text("一生", exact=True)
    time.sleep(2)
    shot("01-life-empty")
    check("未設定出生年月顯示空狀態", has_text("設定出生年月"))

    click_text("開始設定", exact=True)
    time.sleep(3)
    fill("出生年月 · 年", "1996")
    time.sleep(0.5)
    click_text("儲存", exact=True)
    time.sleep(1.5)
    shot("02-setup-suggestion")
    check("睡眠建議區段(虛線)出現", has_text("建議值"))
    click_text("採用", exact=True)
    time.sleep(1.5)
    check("採用後建議區段消失、睡眠顯示段數", not has_text("建議值") and has_text("5 段"))
    full_shot("03-setup-adopted")

    click_text("‹", exact=True)
    time.sleep(2.5)
    full_shot("04-life-ledger")
    check("週格副標", has_text("已走過"))
    check("時間帳睡眠列", has_text("睡眠") and has_text("為估算"))

    click_text("新增專精項目", last=True)
    time.sleep(1.5)
    fill("名稱", "重訓")
    fill("標籤關鍵字", "重訓, weight")
    fill("開始年月 · 年", "2016")
    click_text("新增區段")
    time.sleep(0.5)
    shot("05-pursuit-form")
    check("關鍵字命中預覽", has_text("目前符合"))
    click_text("儲存", last=True, exact=True)
    time.sleep(2)
    full_shot("06-life-pursuit")
    check("專精卡指標", has_text("持續度") and has_text("預估達標") and has_text("時數是投入"))

    click_text("設定", exact=True)
    time.sleep(2)
    click_text("English", exact=True)
    time.sleep(1.5)
    click_text("Stats", exact=True)
    time.sleep(2)
    full_shot("07-life-en")
    check("英文版一生分段", has_text("Life in weeks") and has_text("Lifetime ledger") and has_text("Consistency"))

    severe = [e for e in d.get_log("browser") if e["level"] == "SEVERE"]
    print("severe console errors:", len(severe))
    for e in severe[:5]:
        print("CONSOLE:", e["message"][:600])
    check("零 SEVERE console", len(severe) == 0)
finally:
    d.quit()

failed = [n for n, ok in checks if not ok]
print(f"checks: {len(checks) - len(failed)}/{len(checks)} passed")
sys.exit(1 if failed else 0)
