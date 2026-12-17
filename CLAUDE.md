# CLAUDE.md

TimeCare · 24 小時時間管理 App(Galen-Chu/TIME-Management)。**開發完成(Phase 0–6 全數驗收,2026-08-31 收尾歸檔)**:Expo SDK 57 App 原始碼於 src/,開發文件集於 docs/;設計原型在 Claude Design(私有,見下方)。

## 專案現況(2026-12-12 蒸餾)

> 📎 完整時間軸(Phase 0–6、優化 Batch 1–5、2026-10-07 與 11-24/25 各批)在 `docs/HISTORY.md`;**新條目 append 到該檔,本節只留現況**。

- **現況**:Phase 0–6+優化 Batch 1–5 全數驗收合併;介面 Uniconsign 化(2026-11-24,本期淺色、深色成對值已就位);**180 測試、E2E 36/36**;TestFlight 工程側完成
- **常用指令**:`npm run lint` / `npm test` / `npx tsc --noEmit` / `npx expo start --web`;web 走查 `scripts/web-walkthrough.py`(以 PMS 專案 `.blackvenv` 的 selenium 執行,截圖 `.shots/` gitignored)
- **Phase 7 一生儀表板**(FR-LIFE/DESIGN-ADDENDUM §D;分支 `feat/lifetime-dashboard`)三批開發完成、待使用者驗收合併——須於首次 TestFlight 建置前合併;走查 `scripts/lifetime-walkthrough.py`
- **剩餘待辦**(依優先序):① TestFlight 上架——**剩餘動作全在維護者**:Apple Developer Program+Expo 帳號→`eas init`→`eas build --profile production --platform ios`→`eas submit`→依 `docs/DEVCLIENT.md` 8 項真機驗收 ② 彈性作息區間顯示(Event schema+migration v5;v4 已由一生儀表板使用)③「刪除排程自動事件不再重生」產品決策 ④ web 資料持久化 ⑤ 深色模式
- **不做(定案)**:Uniconsign 套件依賴化——維持 vendor 逐字同步(勿再提案;升級條件見 HISTORY 2026-11-25)
- 已知 web 限制:資料層 web 走 InMemory(不持久化)、native 走 SQLite;提醒僅前景,背景定位/推播待真機驗證

## 地雷(自時間軸蒸餾)

- react-native-svg web 端會把 `origin`/`transform` prop 轉成 kebab DOM 屬性觸發 React 19 SEVERE——SVG 旋轉/定位一律以極座標算端點
- `expo install --fix` 撞 peer ERESOLVE → 直接改 `package.json` 版本範圍+刪 `node_modules` 與 lock 全新解析,之後跑 `expo-doctor`(曾抖出 `expo-constants` 未直裝)
- web 一次性播種旗標(localStorage)× InMemory repo 會讓例行工事重載後消失——`ensureSeeded` 在 web 空 repo 時視同新安裝
- 走查腳本存截圖前先 `os.makedirs`(目錄不存在時 chromedriver 靜默丟圖)
- `scripts/make-brand-icons.ps1` 限 pwsh 7 執行
- 走查用 Chrome `--user-data-dir` 放專案外(放 `.shots/` 會被 Metro 監看觸發整包重建、selenium 120s 逾時)
- JSX「＋ {t(...)}」會拆成多個文字節點——E2E 以 XPath `text()` 找不到,改用 JS `textContent` 比對
- Uniconsign `accent` 與 `success` 同為品牌綠——需區分兩種狀態時改用 `ink`

## 文件地圖

| 文件 | 內容 |
|---|---|
| `docs/REQUIREMENTS.md` | 逐畫面功能需求(FR-ONB/TOD/EVT/DTC/RTN/STA/ADJ/SET/SCH/I18N 編號)與 NFR |
| `docs/ARCHITECTURE.md` | 技術棧定案、五層架構、資料模型、AI 服務模組(預測/偵測/通知) |
| `docs/DESIGN-SPEC.md` | 設計 token(色彩/字體/元件/動效)+ tokens.json |
| `docs/DESIGN-ADDENDUM.md` | 補充設計:排程管理 §A、空狀態 §B、語言切換 §C |
| `docs/I18N.md` | 英中雙語規劃、字串對照樣張、QA 檢查清單 |
| docs/ROADMAP.md | Phase 0–6 階段計畫與驗收檢查點 |
| docs/ACCEPTANCE.md | Phase 6 完整驗收測試計畫(5 情境+86 回歸+E2E) |
| docs/DEVCLIENT.md | Dev client 建置步驟與真機驗收檢查表(待辦①) |

設計原型(互動規格最終依據):Claude Design 專案 `63891dbe-d2bd-46bc-b064-816c5dfb08f3` 的 `TimeCare.dc.html`——需專案擁有者權限,不在 repo 內;檔案與文件不一致時**以原型為互動依據、文件集為規格依據**,先修文件再修程式。

## 開發約定(務必遵守)

- **phase-gated**:每階段完成→向使用者展示驗收→核准後才 commit/push(固定 checkpoint)
- **雙語自第一天**:zh-TW(預設)/en-US;所有字串走 i18n key,禁止寫死(NFR-6);日期/時長/streak 用 Intl
- 文件風格:emoji 標題+`English · 中文` 雙語段標、`---` 分隔線;溝通語言 zh-Hant
- 技術棧(定案,勿擅自更換):Expo dev client、TypeScript strict、Zustand、expo-sqlite、expo-router、expo-notifications、expo-location、i18next、Jest+React Native Testing Library;工具鏈原則見 ARCHITECTURE.md

## 關鍵設計約束(實作時勿違反)

- **預測必經確認**:AI 一切猜測以虛線/待確認呈現,一鍵確認才轉正式;無把握就不猜(誠實失敗)
- **隱私優先**:位置停留偵測於裝置端處理,原始軌跡不上傳(NFR-1);資料本機 SQLite、離線優先
- 彈性先於紀律:彈性作息用區間取代時間點;非規律模式服務自由工作者
- 排程到點自動生成「待確認」事件(DESIGN-ADDENDUM §A4),銜接既有確認流程
