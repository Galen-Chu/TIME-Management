/**
 * 一生儀表板領域邏輯(FR-LIFE;口徑見 DESIGN-ADDENDUM §D3/§D6)——純函式(NFR-5)。
 *
 * 合併口徑(防重複計算):
 * - 記錄日(有任一已確認事件)→ 只採已記錄,該日估算為 0
 * - 未記錄日(< today)→ 依參數區段估算 hoursPerWeek ÷ 7
 * - 今天只計已記錄
 * 日期運算一律走 UTC 日序號,與時區/日光節約無關。
 */
import type { CategoryKey } from './categories';

// ───────────────────────── 型別 ─────────────────────────

export interface Pursuit {
  id: string;
  name: string;
  category: CategoryKey;
  /** 逗號分隔;任一命中 label 即算(不分大小寫);空字串=整個類別 */
  keywords: string;
  startMonth: string; // 'YYYY-MM'
  targetHours: number;
  createdAt: number;
}

export interface Baseline {
  id: string;
  ownerKind: 'category' | 'pursuit';
  ownerId: string; // CategoryKey 或 Pursuit.id
  fromMonth: string; // 'YYYY-MM'(含)
  toMonth: string | null; // 'YYYY-MM'(含);null=至今
  sessionsPerWeek: number; // 類別區段固定 7(=每日)
  hoursPerSession: number;
}

/** Repository 聚合結果(SQL 端彙總,不全量載入事件) */
export interface RecordedSummary {
  /** 有任一已確認事件的日期(升序、不重複、≤ today) */
  loggedDates: string[];
  /** 各類別已確認累積時數(≤ today) */
  byCategory: Partial<Record<CategoryKey, number>>;
}

export interface DailyHours {
  date: string;
  hours: number;
}

// ───────────────────────── 常數 ─────────────────────────

export const HOURS_PER_YEAR = 8766; // 365.25 × 24
export const WEEKS_PER_YEAR = 52.18;
export const MILESTONES = [100, 1000, 5000, 10000] as const;
export const DEFAULT_TARGET_HOURS = 10000;
export const LIFE_HORIZON_MIN = 60;
export const LIFE_HORIZON_MAX = 110;
export const DEFAULT_LIFE_HORIZON = 90;
/** 週格每列格數(一列=一歲) */
export const GRID_COLUMNS = 52;
/** 預估達標:近 N 週視窗;視窗內記錄日不足 MIN_LOGGED_DAYS 改用參數區段 */
export const PACE_WINDOW_WEEKS = 12;
export const PACE_MIN_LOGGED_DAYS = 28;
/** 預估超過此年數視為無法推估(避免顯示「西元 2400 年」) */
export const ETA_MAX_YEARS = 100;

// ───────────────────────── 日期工具(UTC 日序號) ─────────────────────────

const DAY_MS = 86400000;

/** 'YYYY-MM-DD' → UTC 日序號 */
export function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** UTC 日序號 → 'YYYY-MM-DD' */
export function fromDayNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

/** 含頭含尾天數;to < from → 0 */
export function daysInclusive(from: string, to: string): number {
  return Math.max(0, dayNumber(to) - dayNumber(from) + 1);
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isValidMonth(m: string): boolean {
  return MONTH_RE.test(m);
}

/** 'YYYY-MM' 加減月數 */
export function addMonths(m: string, n: number): string {
  const [y, mo] = m.split('-').map(Number);
  const idx = y * 12 + (mo - 1) + n;
  const ny = Math.floor(idx / 12);
  const nm = idx - ny * 12 + 1;
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}`;
}

/** 'YYYY-MM' → 該月第一天 */
export function monthStart(m: string): string {
  return `${m}-01`;
}

/** 'YYYY-MM' → 該月最後一天 */
export function monthEnd(m: string): string {
  return fromDayNumber(dayNumber(monthStart(addMonths(m, 1))) - 1);
}

/** 'YYYY-MM-DD' → 'YYYY-MM' */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** 加 n 年(同月同日;2/29 落到非閏年 → 3/1,與 Date 行為一致) */
function addYears(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y + n, m - 1, d)).toISOString().slice(0, 10);
}

/** 滿幾歲(週年制) */
export function ageInYears(birthMonth: string, today: string): number {
  const birth = monthStart(birthMonth);
  let age = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  if (addYears(birth, age) > today) age -= 1;
  return Math.max(0, age);
}

// ───────────────────────── 已記錄日查詢(排序陣列 + 二分) ─────────────────────────

/** sorted 中 < x 的元素數 */
function lowerBound(sorted: readonly string[], x: string): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** [from, to] 內的記錄日數 */
export function countInRange(sorted: readonly string[], from: string, to: string): number {
  if (to < from) return 0;
  return lowerBound(sorted, nextDay(to)) - lowerBound(sorted, from);
}

function nextDay(date: string): string {
  return fromDayNumber(dayNumber(date) + 1);
}

// ───────────────────────── 參數區段 ─────────────────────────

export function hoursPerWeek(b: Pick<Baseline, 'sessionsPerWeek' | 'hoursPerSession'>): number {
  return b.sessionsPerWeek * b.hoursPerSession;
}

/** 區段的實際日期範圍(迄=null → 到 cap) */
function baselineRange(b: Baseline, cap: string): { from: string; to: string } {
  const to = b.toMonth ? monthEnd(b.toMonth) : cap;
  return { from: monthStart(b.fromMonth), to: to < cap ? to : cap };
}

/**
 * 估算時數:各區段 ∩ [lowerBound, today-1] 扣掉記錄日,× hoursPerWeek ÷ 7。
 * 回傳估算時數與估算天數。
 */
export function estimateHours(
  baselines: readonly Baseline[],
  lowerBoundDate: string,
  today: string,
  loggedDates: readonly string[]
): { hours: number; days: number } {
  const yesterday = fromDayNumber(dayNumber(today) - 1);
  let hours = 0;
  let days = 0;
  baselines.forEach((b) => {
    const r = baselineRange(b, yesterday);
    const from = r.from > lowerBoundDate ? r.from : lowerBoundDate;
    if (r.to < from) return;
    const n = daysInclusive(from, r.to) - countInRange(loggedDates, from, r.to);
    if (n <= 0) return;
    days += n;
    hours += (n * hoursPerWeek(b)) / 7;
  });
  return { hours, days };
}

/** 同 owner 的區段是否有效(迄 ≥ 起、月份格式、彼此不重疊) */
export function validateBaselines(list: readonly Baseline[]): {
  invalidRange: boolean;
  overlap: boolean;
} {
  let invalidRange = false;
  let overlap = false;
  const groups = new Map<string, Baseline[]>();
  list.forEach((b) => {
    if (!isValidMonth(b.fromMonth) || (b.toMonth != null && (!isValidMonth(b.toMonth) || b.toMonth < b.fromMonth))) {
      invalidRange = true;
    }
    const k = `${b.ownerKind}:${b.ownerId}`;
    groups.set(k, [...(groups.get(k) ?? []), b]);
  });
  groups.forEach((g) => {
    const sorted = [...g].sort((a, b) => a.fromMonth.localeCompare(b.fromMonth));
    for (let i = 1; i < sorted.length; i++) {
      const prevTo = sorted[i - 1].toMonth;
      if (prevTo == null || prevTo >= sorted[i].fromMonth) overlap = true;
    }
  });
  return { invalidRange, overlap };
}

/**
 * 同一時期所有類別每日合計是否 > 24 小時(D4 警示,不阻擋儲存)。
 * 區段為分段常數,最大值必出現在某區段的起始月,逐一檢查即可。
 */
export function dailyTotalExceeds(categoryBaselines: readonly Baseline[]): boolean {
  const covers = (b: Baseline, m: string) => b.fromMonth <= m && (b.toMonth == null || b.toMonth >= m);
  return categoryBaselines.some((p) => {
    const total = categoryBaselines
      .filter((b) => covers(b, p.fromMonth))
      .reduce((s, b) => s + hoursPerWeek(b) / 7, 0);
    return total > 24 + 1e-9;
  });
}

/** 夾限人生長度 */
export function clampLifeHorizon(n: number): number {
  return Math.min(LIFE_HORIZON_MAX, Math.max(LIFE_HORIZON_MIN, Math.round(n)));
}

/** 出生年月合法:格式正確、不在未來、不早於 120 年前 */
export function isValidBirthMonth(m: string, today: string): boolean {
  if (!isValidMonth(m)) return false;
  const cur = monthOf(today);
  return m <= cur && m >= addMonths(cur, -120 * 12);
}

// ───────────────────────── 建議值(D4:須使用者採用才生效) ─────────────────────────

/** 各年齡層建議每日睡眠(取建議範圍中段);18 歲起用設定的睡眠時段長度 */
export const SLEEP_SUGGESTION: ReadonlyArray<{ fromAge: number; toAge: number | null; hours: number | null }> = [
  { fromAge: 0, toAge: 2, hours: 13 },
  { fromAge: 3, toAge: 5, hours: 11.5 },
  { fromAge: 6, toAge: 12, hours: 10 },
  { fromAge: 13, toAge: 17, hours: 9 },
  { fromAge: 18, toAge: null, hours: null },
];

/** 依出生年月產生睡眠建議區段(未來才開始的區段不列) */
export function suggestSleepBaselines(
  birthMonth: string,
  adultSleepHours: number,
  today: string
): Array<Omit<Baseline, 'id'>> {
  const cur = monthOf(today);
  return SLEEP_SUGGESTION.map((s) => ({
    ownerKind: 'category' as const,
    ownerId: 'sleep',
    fromMonth: addMonths(birthMonth, s.fromAge * 12),
    toMonth: s.toAge == null ? null : addMonths(birthMonth, (s.toAge + 1) * 12 - 1),
    sessionsPerWeek: 7,
    hoursPerSession: s.hours ?? adultSleepHours,
  })).filter((b) => b.fromMonth <= cur);
}

// ───────────────────────── 專精關鍵字 ─────────────────────────

/** 解析關鍵字(逗號/全形逗號/頓號/分號分隔;小寫、去空白、去重) */
export function parseKeywords(s: string): string[] {
  const out = s
    .split(/[,，、;；]/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(out)];
}

/** 事件是否命中專精項目(類別相同且 label 含任一關鍵字;無關鍵字=整個類別) */
export function matchesPursuit(
  e: { category: CategoryKey; label: string },
  p: Pick<Pursuit, 'category' | 'keywords'>
): boolean {
  if (e.category !== p.category) return false;
  const kws = parseKeywords(p.keywords);
  if (kws.length === 0) return true;
  const label = e.label.toLowerCase();
  return kws.some((k) => label.includes(k));
}

// ───────────────────────── 一生時間帳 ─────────────────────────

export interface LedgerRow {
  key: CategoryKey;
  recorded: number;
  estimated: number;
  total: number;
  /** ≈ 年 */
  years: number;
  /** 占已活時間 0–1 */
  shareOfLife: number;
}

export interface Ledger {
  rows: LedgerRow[];
  hoursAlive: number;
  /** 全部類別總時數中估算占比 0–1 */
  estimatedShare: number;
}

export function computeLedger(input: {
  birthMonth: string;
  today: string;
  recorded: RecordedSummary;
  baselines: readonly Baseline[];
}): Ledger {
  const { birthMonth, today, recorded, baselines } = input;
  const birth = monthStart(birthMonth);
  // 已活小時:出生至今天(含今天已過去的部分以整日計,誤差 < 1 天)
  const hoursAlive = daysInclusive(birth, today) * 24;

  const keys = new Set<CategoryKey>();
  (Object.keys(recorded.byCategory) as CategoryKey[]).forEach((k) => {
    if ((recorded.byCategory[k] ?? 0) > 0) keys.add(k);
  });
  const catBaselines = baselines.filter((b) => b.ownerKind === 'category');
  catBaselines.forEach((b) => keys.add(b.ownerId as CategoryKey));

  let sumTotal = 0;
  let sumEst = 0;
  const rows: LedgerRow[] = [...keys].map((key) => {
    const rec = recorded.byCategory[key] ?? 0;
    const est = estimateHours(
      catBaselines.filter((b) => b.ownerId === key),
      birth,
      today,
      recorded.loggedDates
    ).hours;
    const total = rec + est;
    sumTotal += total;
    sumEst += est;
    return {
      key,
      recorded: rec,
      estimated: est,
      total,
      years: total / HOURS_PER_YEAR,
      shareOfLife: hoursAlive > 0 ? total / hoursAlive : 0,
    };
  });
  rows.sort((a, b) => b.total - a.total);

  return { rows, hoursAlive, estimatedShare: sumTotal > 0 ? sumEst / sumTotal : 0 };
}

// ───────────────────────── 人生週格 ─────────────────────────

export type WeekState = 'recorded' | 'estimated' | 'current' | 'future';

export interface LifeGrid {
  /** 列數=人生長度;每列 GRID_COLUMNS 格;cells[row*52+col] */
  rows: number;
  cells: WeekState[];
  /** 已走過週數(含本週) */
  weeksLived: number;
  ageYears: number;
}

/**
 * 一列=一歲(以生日為列首,與實際年齡對齊);每列 52 格,最後一格吸收餘下的 1–2 天。
 * 已過的週:有任一記錄日=recorded,否則=estimated;含今天的週=current。
 */
export function lifeGrid(input: {
  birthMonth: string;
  horizonYears: number;
  today: string;
  loggedDates: readonly string[];
}): LifeGrid {
  const { birthMonth, today, loggedDates } = input;
  const rows = clampLifeHorizon(input.horizonYears);
  const birth = monthStart(birthMonth);
  const cells: WeekState[] = [];
  let weeksLived = 0;
  for (let y = 0; y < rows; y++) {
    const yearStart = addYears(birth, y);
    const nextYear = addYears(birth, y + 1);
    const ys = dayNumber(yearStart);
    const ny = dayNumber(nextYear);
    for (let w = 0; w < GRID_COLUMNS; w++) {
      const from = fromDayNumber(ys + w * 7);
      const to = fromDayNumber(w === GRID_COLUMNS - 1 ? ny - 1 : ys + w * 7 + 6);
      if (from > today) {
        cells.push('future');
      } else {
        weeksLived++;
        if (to >= today) cells.push('current');
        else cells.push(countInRange(loggedDates, from, to) > 0 ? 'recorded' : 'estimated');
      }
    }
  }
  return { rows, cells, weeksLived, ageYears: ageInYears(birthMonth, today) };
}

// ───────────────────────── 專精項目 ─────────────────────────

export interface PursuitStats {
  recorded: number;
  estimated: number;
  total: number;
  /** 0–1(可 > 1 表示超標) */
  progress: number;
  milestones: Array<{ value: number; reached: boolean }>;
  tenureYears: number;
  /** 有投入週數 ÷ 總週數 0–1 */
  consistency: number;
  activeWeeks: number;
  totalWeeks: number;
  /** 每週步調(小時)與來源;0 表示無法推估 */
  pace: { hoursPerWeek: number; source: 'recorded' | 'baseline' | 'none' };
  /** 預估達標年份;已達標或無法推估 → null */
  etaYear: number | null;
  reached: boolean;
}

export function computePursuit(input: {
  pursuit: Pursuit;
  baselines: readonly Baseline[]; // 本項目的區段
  daily: readonly DailyHours[]; // 命中事件的逐日時數(升序)
  loggedDates: readonly string[];
  today: string;
}): PursuitStats {
  const { pursuit, baselines, loggedDates, today } = input;
  const start = monthStart(pursuit.startMonth);
  const daily = input.daily.filter((d) => d.date >= start && d.date <= today && d.hours > 0);

  const recorded = daily.reduce((s, d) => s + d.hours, 0);
  const estimated = estimateHours(baselines, start, today, loggedDates).hours;
  const total = recorded + estimated;
  const target = pursuit.targetHours > 0 ? pursuit.targetHours : DEFAULT_TARGET_HOURS;

  const milestones = MILESTONES.filter((m) => m <= target).map((value) => ({
    value,
    reached: total >= value,
  }));

  const tenureYears =
    start > today ? 0 : Math.round(((dayNumber(today) - dayNumber(start)) / 365.25) * 10) / 10;

  // 持續度:逐週判定(有命中紀錄,或含未記錄日且所在區段每週次數 > 0)
  const recordedDays = new Set(daily.map((d) => d.date));
  const logged = new Set(loggedDates);
  const todayN = dayNumber(today);
  const activeBaselineOn = (date: string): boolean => {
    const m = monthOf(date);
    return baselines.some(
      (b) =>
        b.fromMonth <= m &&
        (b.toMonth == null || b.toMonth >= m) &&
        hoursPerWeek(b) > 0
    );
  };
  let totalWeeks = 0;
  let activeWeeks = 0;
  if (start <= today) {
    for (let ws = dayNumber(start); ws <= todayN; ws += 7) {
      const inProgress = ws + 6 >= todayN; // 進行中的週:已有投入才計入,尚未投入不算缺席
      let active = false;
      for (let i = 0; i < 7 && ws + i <= todayN; i++) {
        const d = fromDayNumber(ws + i);
        if (recordedDays.has(d)) {
          active = true;
          break;
        }
        if (ws + i < todayN && !logged.has(d) && activeBaselineOn(d)) {
          active = true;
          break;
        }
      }
      if (active) activeWeeks++;
      if (active || !inProgress) totalWeeks++;
    }
  }

  // 步調:近 12 週記錄足夠 → 已記錄;否則目前區段;都沒有 → none
  const windowFrom = fromDayNumber(todayN - PACE_WINDOW_WEEKS * 7 + 1);
  const loggedInWindow = countInRange(loggedDates, windowFrom, today);
  let pace: PursuitStats['pace'] = { hoursPerWeek: 0, source: 'none' };
  if (loggedInWindow >= PACE_MIN_LOGGED_DAYS) {
    const h = daily.filter((d) => d.date >= windowFrom).reduce((s, d) => s + d.hours, 0);
    pace = { hoursPerWeek: h / PACE_WINDOW_WEEKS, source: 'recorded' };
  } else {
    const cur = monthOf(today);
    const b = baselines.find((x) => x.fromMonth <= cur && (x.toMonth == null || x.toMonth >= cur));
    if (b && hoursPerWeek(b) > 0) pace = { hoursPerWeek: hoursPerWeek(b), source: 'baseline' };
  }

  const reached = total >= target;
  let etaYear: number | null = null;
  if (!reached && pace.hoursPerWeek > 0) {
    const weeks = (target - total) / pace.hoursPerWeek;
    if (weeks / WEEKS_PER_YEAR <= ETA_MAX_YEARS) {
      etaYear = Number(fromDayNumber(todayN + Math.ceil(weeks * 7)).slice(0, 4));
    }
  }

  return {
    recorded,
    estimated,
    total,
    progress: total / target,
    milestones,
    tenureYears,
    consistency: totalWeeks > 0 ? activeWeeks / totalWeeks : 0,
    activeWeeks,
    totalWeeks,
    pace,
    etaYear,
    reached,
  };
}

// ───────────────────────── 一生分段總覽(畫面一次取用) ─────────────────────────

export interface LifetimeView {
  ledger: Ledger;
  grid: LifeGrid;
  pursuits: Array<{ pursuit: Pursuit; stats: PursuitStats }>;
}

export function buildLifetimeView(input: {
  birthMonth: string;
  horizonYears: number;
  today: string;
  recorded: RecordedSummary;
  baselines: readonly Baseline[];
  pursuits: readonly Pursuit[];
  dailyByPursuit: Readonly<Record<string, readonly DailyHours[]>>;
}): LifetimeView {
  const { birthMonth, horizonYears, today, recorded, baselines } = input;
  return {
    ledger: computeLedger({ birthMonth, today, recorded, baselines }),
    grid: lifeGrid({ birthMonth, horizonYears, today, loggedDates: recorded.loggedDates }),
    pursuits: input.pursuits.map((pursuit) => ({
      pursuit,
      stats: computePursuit({
        pursuit,
        baselines: baselines.filter((b) => b.ownerKind === 'pursuit' && b.ownerId === pursuit.id),
        daily: input.dailyByPursuit[pursuit.id] ?? [],
        loggedDates: recorded.loggedDates,
        today,
      }),
    })),
  };
}
