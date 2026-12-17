# 🧩 Design Addendum · 補充設計規格

> 本文件補齊原型未涵蓋的四項設計：**排程管理畫面（§A）、空狀態（§B）、語言切換列（§C）**（2026-08-18 定案）與**一生儀表板（§D）**（2026-12-17 定案），與原型（`TimeCare.dc.html`）同等效力；一切視覺 token、元件沿用 [DESIGN-SPEC.md](./DESIGN-SPEC.md)，不另立新樣式。

---

## 🗓️ A. Schedule Management · 排程管理畫面

### A1 定位與入口

排程＝**未來會發生的固定安排**（會議、課程、習慣課表），與「已記錄的時間」互補。排程不改變過去紀錄，而是在時間到時自動生成「待確認」事件，銜接既有的 AI 預測確認流程（FR-EVT／FR-DTC）。

- **入口**：「今天」分頁標題區、日／週切換的左側，新增日曆圖示按鈕（28×28 圓鈕，`track` 底、`inkSecondary` 圖示；有未確認排程事件時圖示轉 `accent`）
- 點擊後 push 進入排程管理畫面（上滑進場，沿用系統導覽轉場）

### A2 排程清單畫面

- 標題「排程」（32px 頁面大標樣式）；右上方「＋ 新增」膠囊按鈕（`ink` 實底、`bg` 文字）
- 清單依「下次發生時間」升序排列；每列沿用清單卡樣式（白底、radius 16、padding 12/14、卡片陰影）：
  - 左側 40px 圓角方塊圖示：**排程類別色**（新增類別欄位，見 A5）淡底 `rgba(色,0.18)`＋類別色徽章字
  - 主行：排程標題（15px 600）
  - 副行：重複描述＋時間（12px `inkMuted`），如「每週一三五 · 07:00」「單次 · 7月16日 10:30」
  - 右側：提醒開關（既有 Toggle 元件）
- 點擊列（開關除外）→ 開啟排程表單（A3）
- 「今天」適用的排程列，副行前加 `accent` 小圓點標示

### A3 排程表單（Bottom Sheet）

沿用事件表單的版型（遮罩、上緣圓角 24、拖曳把手、刪除／儲存 1:2 雙按鈕）：

| 欄位 | 控件 | 規格 |
|---|---|---|
| 標題 | 文字輸入框 | 沿用事件表單輸入框樣式 |
| 類別 | 類別膠囊選擇器 | 7 類別，沿用既有樣式 |
| 重複 | 膠囊四選一 | 每天／每週／每兩週一次／單次 |
| 星期 | 膠囊多選（一～日） | 僅「每週／每兩週一次」時顯示 |
| 日期 | 日期選擇 | 僅「單次」時顯示 |
| 時間 | 時：分步進器 | 沿用 Stepper 樣式；15 分鐘步階 |
| 時長 | 時長步進器 | 0.5–4 小時，0.5 步階，預設 1 小時 |
| 提醒 | 開關 | 預設開啟；沿用 leadTime 與通知風格設定 |

### A4 與主流程整合

- **到點生成待確認事件**：排程時間到（依 `leadTime` 提前提醒、時間到生成），自動建立 `predicted: true`、`source: 'predicted'` 的事件（label＝排程標題、類別＝排程類別、時長＝排程時長），進入既有「AI 預測 · 待確認」清單，使用者一鍵確認
- **日誌卡新增「今日排程」區塊**：位置在「每日例行工事」之上；時間已到的排程顯示為待確認卡（虛線樣式、含「確認」標籤），未到的以淡色卡呈現時間
- 提醒開啟的排程依 `notifyStyle` 決定溫和卡片或主動推播；免打擾時段照常抑制

### A5 資料模型補充（取代原型的顯示用字串欄位）

```ts
interface ScheduleItem {
  id: string;
  title: string;
  category: CategoryKey;                 // 新增：圖示著色與預測分類
  recurrence: 'daily' | 'weekly' | 'biweekly' | 'once';
  weekdays: number[];                    // 1=一 … 7=日（weekly/biweekly 用）
  date?: string;                         // YYYY-MM-DD（once 用）
  time: number;                          // 0–24，0.25 步階
  durationH: number;                     // 0.5–4，預設 1
  reminderOn: boolean;
}
```

原型的 `timeLabel`／`recurrenceLabel` 改為由上述結構化欄位＋i18n 組合出顯示字串（如 `schedule.recurrence.weekly`＋星期 keys）。

### A6 狀態

| 狀態 | 呈現 |
|---|---|
| 空清單 | 空狀態元件（§B：`empty.schedule`） |
| 單一／多筆 | 標準清單 |
| 編輯中 | 表單 Sheet 開啟，遮罩鎖背景 |
| 今日有排程 | 對應列副行前 `accent` 點；日誌卡顯示「今日排程」區塊 |

### A7 i18n（`schedule` namespace）

| Key | zh-TW | en-US |
|---|---|---|
| `schedule.title` | 排程 | Schedules |
| `schedule.today` | 今日排程 | Today's schedule |
| `schedule.add` | 新增排程 | New schedule |
| `schedule.edit` | 編輯排程 | Edit schedule |
| `schedule.next` | 下次 {{when}} | Next {{when}} |
| `schedule.recurrence.daily` | 每天 | Daily |
| `schedule.recurrence.weekly` | 每週 | Weekly |
| `schedule.recurrence.biweekly` | 每兩週一次 | Every 2 weeks |
| `schedule.recurrence.once` | 單次 | Once |
| `schedule.weekday.1`–`7` | 一／二／三／四／五／六／日 | Mon／Tue／Wed／Thu／Fri／Sat／Sun |
| `schedule.time` | 時間 | Time |
| `schedule.duration` | 時長 | Duration |
| `schedule.category` | 類別 | Category |
| `schedule.reminder` | 提醒 | Reminder |
| `schedule.repeatRule` | {{recurrence}} · {{weekdays}} | {{recurrence}} · {{weekdays}} |

---

## 🫧 B. Empty States · 空狀態

### B1 元件規格（EmptyState）

- **圖形**：80px 有機形色塊（沿用 Onboarding blob 語彙），`trackSoft` 底＋情境類別色 15% 淡漸層；不動畫（空狀態應安靜）
- **標題**：15px 600 `ink`
- **說明**：13px `inkSecondary`，最多兩行
- **CTA（可選）**：膠囊按鈕（`track` 底 `ink` 文字，如「＋ 新增」）
- 垂直置中於其卡片／區塊內，上下留白 24px

### B2 情境與雙語文案

| 情境 | zh-TW | en-US | CTA |
|---|---|---|---|
| 時間軸／日誌卡首日無紀錄 | 還沒有任何紀錄 / 今晚回顧時，補上今天的第一段時間吧 | Nothing logged yet / Add your first moment when you review tonight | 無 |
| 例行工事清單空 | 還沒有例行工事 / 建立一個小到不可能失敗的習慣 | No routines yet / Start one small enough not to fail | ＋ 新增 |
| 統計無資料（前幾天） | 數字會在記錄幾天後出現 / 每天一點紀錄，很快就會看到你的節奏 | Numbers appear after a few days / A little each day — your rhythm will show soon | 無 |
| 週檢視無資料 | 這週還是空的 / 從今天開始吧 | This week is still blank / Start today | 無 |
| 排程清單空（§A） | 沒有固定排程 / 新增會議、課程或習慣課表 | No schedules yet / Add meetings, classes, or rituals | ＋ 新增排程 |

### B3 原則

1. 空狀態不是錯誤狀態：語氣溫柔、不指責、不催促，與 App「溫柔不打擾」原則一致
2. 原型採「有資料才顯示」的區塊（「已完成」「AI 預測 · 待確認」）**維持隱藏**，不加空狀態；空狀態只用於常駐區塊
3. 文案雙語同 tone，en-US 不逐字直翻

---

## 🔤 C. Language Row · 語言切換列

### C1 位置與樣式

設定分頁（AI 預測與提醒）**最底新增一張設定卡**，樣式完全沿用既有設定卡（白底、radius 18、padding 16、卡片陰影）：

- 標題「語言 / Language」——**雙語並列顯示**（切換語言後仍並列，確保任何語言下都找得到）
- 說明文字「切換介面語言 / Switch the interface language」（同樣並列）
- 下方分段控制二選一（沿用 Segmented 樣式）：`繁體中文`｜`English`（兩語下選項文字不變）

### C2 行為

- 選取即時生效（`i18next.changeLanguage`），全部字串、日期、時長格式同步切換，**無需重啟**
- 寫入 `Settings.language` 持久化；使用者一旦手動選擇即固定，不再跟隨系統
- 首次安裝（未手動選過）跟隨系統語言，系統非 zh/en 時 fallback `zh-TW`（見 I18N.md 語言解析順序）

### C3 i18n（`settings` namespace 增補）

| Key | zh-TW | en-US |
|---|---|---|
| `settings.language` | 語言 / Language | 語言 / Language |
| `settings.languageDesc` | 切換介面語言 / Switch the interface language | 切換介面語言 / Switch the interface language |
| `settings.langZhTW` | 繁體中文 | 繁體中文 |
| `settings.langEn` | English | English |

> 語言相關 key 內容兩語一致（並列顯示），不隨 locale 變動。

### C4 驗收

- [ ] 切換即時生效且重啟記憶選擇
- [ ] 切換後日期／時長／streak 格式隨 locale 改變
- [ ] 兩語下切換列標題皆並列可讀、找不到語言的情境不存在

---

## ⏳ D. Lifetime Dashboard · 一生儀表板

> 2026-12-17 定案（Phase 7）。理念：**時間在哪、成就在哪**——把「一萬小時」的累積觀念放進 App，回答「這輩子睡了多久」「練了十年的事算不算專業」。原型未含本畫面，視覺 token 與元件沿用 [DESIGN-SPEC.md](./DESIGN-SPEC.md)，不另立新樣式。

### D1 定位與入口

- **入口**：統計分頁分段控制由二段改三段 `本週｜本月｜一生`（`Lifetime`）；選「一生」時四張統計卡換成 D2 的一生卡組
- **前置**：未設定出生年月時，一生分段只顯示空狀態卡（§B 元件）：「設定出生年月，看見你一生的時間」＋CTA「開始設定」→ 參數設定畫面（D4）
- 一生資料**全部在裝置端計算**，出生年月與參數只存本機（NFR-1／NFR-2）

### D2 一生分段版面（由上而下四卡）

1. **人生週格**：標題「人生週格」＋副標「已走過 {{weeks}} 週 · {{age}} 歲」
   - 每列 52 格＝一年，共 `lifeHorizon` 列（預設 90 年）；格子依 D3 三態上色（已記錄 `success`、估算 `successLight`、未來 `track`），本週一格 `ink`（Uniconsign 的 `accent` 與 `success` 同為品牌綠，改用 `ink` 才可區分）；每 10 年多留 3px 間隔便於讀年齡
   - 底部圖例三項：已記錄／估算／未來
   - 實作：每一狀態合併為**一條 SVG Path**（數千格不逐格建元件；路徑以座標計算，不使用 `transform`／`origin`）
2. **一生時間帳**：標題「一生時間帳」＋副標「依出生年月與你填的參數」
   - 每類別一列（只列有紀錄或有參數的類別，依總時數降序）：色點＋類別名＋「≈ {{years}} 年」＋占已活時間百分比
   - 列下方細比例條分兩段：**已記錄**＝類別色實底；**估算**＝`rgba(類別色,0.22)` 淡底
   - 卡底一行小字：「其中 {{p}}% 為估算」
3. **專精項目**（每項一張卡，可多項；卡尾「＋ 新增專精項目」膠囊按鈕）
   - 主行：項目名稱＋類別色點；右側鉛筆鈕 → 專精表單（D5）
   - 大數字：累積時數「{{hours}} 小時」＋「/ {{target}}」；下方進度條（已記錄實底＋估算淡底），右端標示百分比
   - 里程碑列：`100｜1,000｜5,000｜10,000` 小膠囊，已達成＝類別色實底白字，未達成＝`track` 底 `inkMuted` 字（大於目標的里程碑不顯示）
   - 三項指標：**年資** {{years}} 年、**持續度** {{p}}%（有投入的週數／總週數）、**預估達標** {{year}} 年（步調為 0 時顯示「目前步調無法推估」）
   - 時數不等於專業：卡底固定一行說明「時數是投入，不是認證——年資與持續度同樣重要」
4. **資料說明**：圖例「實心＝已記錄 · 淡色＝依你的參數估算」＋文字按鈕「調整參數」→ D4

### D3 資料三層與合併口徑（防重複計算）

| 層 | 來源 | 視覺 |
|---|---|---|
| 已記錄 | 已確認事件（`predicted: false`） | 類別色實底 |
| 估算 | 使用者填寫的基礎參數（D4） | `rgba(類別色,0.22)` 淡底（與預測事件同一套視覺語言） |
| 未來 | 依目前步調推估 | 僅用於「預估達標」文字，不畫進累積量 |

逐日口徑（`d` = 日期，`today` = 今天）：

- **記錄日**（`d` 有任一已確認事件）→ 一律採**已記錄**，該日估算為 0。記錄日某類別沒有事件 → 該類別當日計 0（使用者記錄了這天、只是沒做這件事）
- **未記錄日**（`d < today` 且無任何已確認事件，含安裝前的全部日子）→ 採**估算**：`該日落在的參數區段 hoursPerWeek ÷ 7`；未被任何區段涵蓋 → 0
- **今天**只計已記錄，不估算（一天尚未結束）
- 估算下界：類別＝出生年月；專精項目＝其開始年月
- 已知限制：記錄日若漏記某類別（如只記工作、沒記睡眠），該類別當日計 0，一生總數偏低——由「其中 p% 為估算」與已記錄天數揭露，不自動補

### D4 參數設定畫面（push 進入，沿用排程畫面版型）

- 標題「一生參數」；三區塊：
  1. **出生年月**：年（4 位數字輸入框）＋月（步進器 1–12）。只存年月、不存日（精度足夠，誤差 < 0.1%，也少存一項個資）
  2. **人生長度**（週格列數）：步進器 60–110 年，預設 90
  3. **類別基礎參數**：每類別一列，點擊展開區段清單；每區段＝`起（年-月）→ 迄（年-月 或「至今」）`＋「每日 {{h}} 小時」步進器（0.25 步階，0–24）
- **建議值必經確認**（「預測必經確認」原則）：設定出生年月後，睡眠類別自動帶出一組**建議區段**——以虛線框呈現、不計入統計，點「採用」才轉正式：

  | 年齡 | 建議每日睡眠 |
  |---|---|
  | 0–2 歲 | 13 小時 |
  | 3–5 歲 | 11.5 小時 |
  | 6–12 歲 | 10 小時 |
  | 13–17 歲 | 9 小時 |
  | 18 歲起 | 設定中的睡眠時段長度（預設 23:00–07:00＝8 小時） |

  > 取各年齡層建議睡眠範圍的中段值作為起點，僅供參考，使用者可逐段修改。
- **驗證**：同類別區段不可重疊；迄 ≥ 起；同一時期所有類別每日合計 > 24 小時時顯示警示（不阻擋儲存）

### D5 專精項目表單（Bottom Sheet，沿用事件表單版型）

- 欄位：**名稱**（如「重訓」）、**類別**（類別膠囊單選）、**標籤關鍵字**（逗號分隔、任一命中即算；不分大小寫；留空＝整個類別）、**開始年月**、**目標時數**（預設 10,000；步進器 ±500，100–20,000）
- **歷史區段**（可多段）：`起（年-月）→ 迄（年-月 或「至今」）`＋「每週 {{n}} 次 × 每次 {{h}} 小時」（次數 0–14、時數 0.25 步階 0.25–8）
- 關鍵字下方即時預覽：「目前符合 {{n}} 天的紀錄」——讓使用者確認關鍵字抓得到東西
- 刪除／儲存 1:2 雙按鈕；刪除不影響任何事件紀錄

### D6 計算指標定義

- **一生類別總時數** = Σ記錄日已記錄時數 + Σ未記錄日估算時數；**≈ 年** = 時數 ÷ 8,766（365.25 × 24）；**占已活時間** = 時數 ÷（已活天數 × 24）
- **專精累積** = 開始年月起，命中「類別＋關鍵字」的已記錄時數 + 未記錄日估算
- **年資** = （today − 開始年月）÷ 365.25，取一位小數
- **持續度** = 有投入的週數 ÷ 開始以來總週數（週自開始年月首日起算）；某週「有投入」＝該週有命中紀錄，或該週含未記錄日且所在區段每週次數 > 0；**進行中的本週**已有投入才計入、尚未投入不算缺席
- **預估達標**：步調＝近 12 週已記錄時數 ÷ 12（近 12 週記錄日少於 28 天時改用目前區段的 hoursPerWeek）；步調 > 0 → 達標日＝今天 + 剩餘時數 ÷ 步調（週），取其年份；步調為 0、已達標或推估超過 100 年 → 不推估

### D7 i18n（新增 `lifetime` namespace；完整對照見 locales）

| Key | zh-TW | en-US |
|---|---|---|
| `stats.lifetime` | 一生 | Lifetime |
| `lifetime.grid.title` | 人生週格 | Life in weeks |
| `lifetime.grid.sub` | 已走過 {{weeks}} 週 · {{age}} 歲 | {{weeks}} weeks lived · age {{age}} |
| `lifetime.ledger.title` | 一生時間帳 | Lifetime ledger |
| `lifetime.ledger.years` | ≈ {{years}} 年 | ≈ {{years}} yrs |
| `lifetime.ledger.estimatedShare` | 其中 {{p}} 為估算 | {{p}} of this is estimated |
| `lifetime.pursuit.disclaimer` | 時數是投入，不是認證——年資與持續度同樣重要 | Hours measure effort, not mastery — tenure and consistency count too |
| `lifetime.pursuit.noEta` | 目前步調無法推估 | Can't project at the current pace |
| `lifetime.empty.title` | 設定出生年月，看見你一生的時間 | Add your birth month to see your lifetime |
| `lifetime.legend.recorded` / `.estimated` / `.future` | 已記錄／估算／未來 | Recorded / Estimated / Future |

### D8 驗收

- [ ] 統計分頁三段切換；未設定出生年月時一生分段顯示空狀態與 CTA
- [ ] 週格列數＝人生長度、已走過週數正確，本週標 `ink`
- [ ] 記錄日不再加估算（同一天不重複計算），單元測試覆蓋 D3 全部口徑
- [ ] 建議區段為虛線、未採用前不計入；採用後轉正式
- [ ] 專精項目：關鍵字命中預覽、里程碑、年資、持續度、預估達標與 D6 定義一致
- [ ] 估算與已記錄在所有比例條上視覺可分；「其中 p% 為估算」數字正確
- [ ] 雙語全量；10 年資料（36,530 筆事件）下一生分段計算 < 500ms（NFR-3）
