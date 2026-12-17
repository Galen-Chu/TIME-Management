/**
 * 一生儀表板口徑測試(DESIGN-ADDENDUM §D3/§D6;NFR-5)。
 * 重點:記錄日不重複估算、今天不估算、區段裁切、週格對齊年齡、專精指標。
 */
import {
  addMonths,
  ageInYears,
  buildLifetimeView,
  clampLifeHorizon,
  computeLedger,
  computePursuit,
  countInRange,
  dailyTotalExceeds,
  dayNumber,
  daysInclusive,
  estimateHours,
  fromDayNumber,
  GRID_COLUMNS,
  isValidBirthMonth,
  lifeGrid,
  matchesPursuit,
  monthEnd,
  parseKeywords,
  suggestSleepBaselines,
  validateBaselines,
  type Baseline,
  type DailyHours,
  type Pursuit,
} from '../lifetime';

function bl(
  ownerId: string,
  fromMonth: string,
  toMonth: string | null,
  sessionsPerWeek: number,
  hoursPerSession: number,
  ownerKind: Baseline['ownerKind'] = 'category'
): Baseline {
  return { id: `${ownerId}-${fromMonth}`, ownerKind, ownerId, fromMonth, toMonth, sessionsPerWeek, hoursPerSession };
}

const LIFT: Pursuit = {
  id: 'p1',
  name: '重訓',
  category: 'exercise',
  keywords: '重訓, weight',
  startMonth: '2016-12',
  targetHours: 10000,
  createdAt: 0,
};

describe('日期工具', () => {
  it('UTC 日序號往返、含頭含尾天數', () => {
    expect(fromDayNumber(dayNumber('2026-12-17'))).toBe('2026-12-17');
    expect(daysInclusive('2026-01-01', '2026-01-10')).toBe(10);
    expect(daysInclusive('2026-01-10', '2026-01-01')).toBe(0);
    expect(daysInclusive('2000-01-01', '2000-12-31')).toBe(366); // 閏年
  });
  it('月份加減與月底(含閏年 2 月)', () => {
    expect(addMonths('2026-11', 2)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(monthEnd('2028-02')).toBe('2028-02-29');
    expect(monthEnd('2026-02')).toBe('2026-02-28');
  });
  it('滿歲數(週年制)', () => {
    expect(ageInYears('1996-12', '2026-11-30')).toBe(29);
    expect(ageInYears('1996-12', '2026-12-01')).toBe(30);
  });
  it('countInRange 二分計數', () => {
    const d = ['2026-01-01', '2026-01-03', '2026-01-05'];
    expect(countInRange(d, '2026-01-02', '2026-01-05')).toBe(2);
    expect(countInRange(d, '2026-01-06', '2026-01-09')).toBe(0);
    expect(countInRange(d, '2026-01-05', '2026-01-01')).toBe(0);
  });
});

describe('estimateHours(D3 合併口徑)', () => {
  const sleep8 = [bl('sleep', '2026-01', null, 7, 1)];

  it('未記錄日估算、記錄日扣除、今天不估算', () => {
    // 01-01..01-10(today=01-11 不估)= 10 天 − 2 記錄日 = 8 天 × 1h
    const r = estimateHours(sleep8, '2026-01-01', '2026-01-11', ['2026-01-03', '2026-01-05']);
    expect(r).toEqual({ hours: 8, days: 8 });
  });
  it('下界裁切(出生/開始年月)', () => {
    expect(estimateHours(sleep8, '2026-01-06', '2026-01-11', []).days).toBe(5);
  });
  it('有迄月的區段裁到月底;區段外不估', () => {
    const dec = [bl('sleep', '2025-12', '2025-12', 7, 1)];
    expect(estimateHours(dec, '2000-01-01', '2026-01-11', []).days).toBe(31);
    expect(estimateHours(dec, '2026-01-01', '2026-01-11', []).days).toBe(0);
  });
  it('每週次數 × 每次時數 → 每日 = hoursPerWeek ÷ 7', () => {
    const r = estimateHours([bl('p', '2026-01', null, 3, 1.5, 'pursuit')], '2026-01-01', '2026-01-15', []);
    expect(r.days).toBe(14);
    expect(r.hours).toBeCloseTo(9); // 2 週 × 4.5h
  });
});

describe('computeLedger(一生時間帳)', () => {
  it('記錄日只採已記錄,不與估算重複計算', () => {
    const l = computeLedger({
      birthMonth: '2026-01',
      today: '2026-01-11',
      recorded: { loggedDates: ['2026-01-10'], byCategory: { sleep: 7 } },
      baselines: [bl('sleep', '2026-01', null, 7, 8)],
    });
    const sleep = l.rows.find((r) => r.key === 'sleep')!;
    expect(sleep.estimated).toBe(72); // 9 未記錄日 × 8h
    expect(sleep.recorded).toBe(7);
    expect(sleep.total).toBe(79);
    expect(l.hoursAlive).toBe(11 * 24);
    expect(sleep.shareOfLife).toBeCloseTo(79 / 264);
    expect(l.estimatedShare).toBeCloseTo(72 / 79);
  });
  it('只列有紀錄或有參數的類別,依總時數降序', () => {
    const l = computeLedger({
      birthMonth: '2026-01',
      today: '2026-01-11',
      recorded: { loggedDates: ['2026-01-10'], byCategory: { work: 9, meal: 0 } },
      baselines: [bl('sleep', '2026-01', null, 7, 8)],
    });
    expect(l.rows.map((r) => r.key)).toEqual(['sleep', 'work']);
  });
  it('無資料:空列、估算占比 0', () => {
    const l = computeLedger({
      birthMonth: '1996-12',
      today: '2026-12-17',
      recorded: { loggedDates: [], byCategory: {} },
      baselines: [],
    });
    expect(l.rows).toEqual([]);
    expect(l.estimatedShare).toBe(0);
  });
  it('30 歲 × 每日 8 小時 ≈ 10 年(提案試算對照)', () => {
    const l = computeLedger({
      birthMonth: '1996-12',
      today: '2026-12-01',
      recorded: { loggedDates: [], byCategory: {} },
      baselines: [bl('sleep', '1996-12', null, 7, 8)],
    });
    expect(l.rows[0].years).toBeCloseTo(10, 1);
  });
});

describe('lifeGrid(人生週格)', () => {
  it('列數=人生長度,每列 52 格;已過週依記錄與否、本週 current', () => {
    const g = lifeGrid({ birthMonth: '2000-01', horizonYears: 90, today: '2000-01-15', loggedDates: ['2000-01-10'] });
    expect(g.rows).toBe(90);
    expect(g.cells).toHaveLength(90 * GRID_COLUMNS);
    expect(g.cells.slice(0, 4)).toEqual(['estimated', 'recorded', 'current', 'future']);
    expect(g.weeksLived).toBe(3);
    expect(g.ageYears).toBe(0);
  });
  it('每列最後一格吸收餘日(閏年 366 天)', () => {
    const g = lifeGrid({ birthMonth: '2000-01', horizonYears: 60, today: '2000-12-31', loggedDates: [] });
    expect(g.cells[GRID_COLUMNS - 1]).toBe('current');
    expect(g.cells[GRID_COLUMNS]).toBe('future');
    expect(g.weeksLived).toBe(52);
  });
  it('人生長度夾限 60–110', () => {
    expect(lifeGrid({ birthMonth: '2000-01', horizonYears: 200, today: '2026-01-01', loggedDates: [] }).rows).toBe(110);
    expect(clampLifeHorizon(10)).toBe(60);
  });
});

describe('computePursuit(專精項目)', () => {
  const TODAY = '2026-12-17';
  const hist = [
    bl('p1', '2016-12', '2019-12', 3, 1.25, 'pursuit'),
    bl('p1', '2020-01', null, 5, 1.5, 'pursuit'),
  ];

  it('全估算十年:累積、里程碑、年資、持續度、依參數推估達標', () => {
    const s = computePursuit({ pursuit: LIFT, baselines: hist, daily: [], loggedDates: [], today: TODAY });
    const a = daysInclusive('2016-12-01', '2019-12-31');
    const b = daysInclusive('2020-01-01', '2026-12-16');
    expect(s.estimated).toBeCloseTo((a * 3.75) / 7 + (b * 7.5) / 7);
    expect(s.recorded).toBe(0);
    expect(s.milestones).toEqual([
      { value: 100, reached: true },
      { value: 1000, reached: true },
      { value: 5000, reached: false },
      { value: 10000, reached: false },
    ]);
    expect(s.tenureYears).toBe(10);
    expect(s.consistency).toBe(1);
    expect(s.pace).toEqual({ hoursPerWeek: 7.5, source: 'baseline' });
    expect(s.etaYear).toBeGreaterThan(2026);
    expect(s.reached).toBe(false);
  });

  it('近 12 週記錄足夠 → 步調取已記錄;記錄日不再估算', () => {
    const logged: string[] = [];
    const daily: DailyHours[] = [];
    // 視窗=含今天的近 84 天;隔日各 2h → 42 天 × 2h = 84h ÷ 12 週 = 7h/週
    for (let i = 0; i < 84; i++) {
      const d = fromDayNumber(dayNumber(TODAY) - i);
      logged.push(d);
      if (i % 2 === 0) daily.push({ date: d, hours: 2 });
    }
    logged.sort();
    daily.sort((x, y) => x.date.localeCompare(y.date));
    const s = computePursuit({ pursuit: LIFT, baselines: hist, daily, loggedDates: logged, today: TODAY });
    expect(s.recorded).toBe(84);
    expect(s.pace.source).toBe('recorded');
    expect(s.pace.hoursPerWeek).toBeCloseTo(7);
    // 昨天起 83 天皆為記錄日 → 不再估算(今天本來就不估)
    const noLog = computePursuit({ pursuit: LIFT, baselines: hist, daily: [], loggedDates: [], today: TODAY });
    expect(noLog.estimated - s.estimated).toBeCloseTo((83 * 7.5) / 7);
  });

  it('區段空窗 → 持續度下降;無步調 → 不推估', () => {
    const p = { ...LIFT, startMonth: '2024-01' };
    const s = computePursuit({
      pursuit: p,
      baselines: [bl('p1', '2024-01', '2024-12', 3, 1, 'pursuit')],
      daily: [],
      loggedDates: [],
      today: '2025-12-31',
    });
    expect(s.consistency).toBeGreaterThan(0.45);
    expect(s.consistency).toBeLessThan(0.55);
    expect(s.pace.source).toBe('none');
    expect(s.etaYear).toBeNull();
  });

  it('已達標 → reached,不推估;目標小於里程碑時只列到目標', () => {
    const s = computePursuit({
      pursuit: { ...LIFT, targetHours: 1000 },
      baselines: hist,
      daily: [],
      loggedDates: [],
      today: TODAY,
    });
    expect(s.reached).toBe(true);
    expect(s.etaYear).toBeNull();
    expect(s.milestones.map((m) => m.value)).toEqual([100, 1000]);
  });

  it('步調過慢(> 100 年)視為無法推估', () => {
    const s = computePursuit({
      pursuit: { ...LIFT, startMonth: '2026-01' },
      baselines: [bl('p1', '2026-01', null, 1, 0.25, 'pursuit')],
      daily: [],
      loggedDates: [],
      today: TODAY,
    });
    expect(s.etaYear).toBeNull();
  });

  it('開始年月在未來:年資 0、持續度 0', () => {
    const s = computePursuit({ pursuit: { ...LIFT, startMonth: '2027-06' }, baselines: [], daily: [], loggedDates: [], today: TODAY });
    expect(s.tenureYears).toBe(0);
    expect(s.totalWeeks).toBe(0);
    expect(s.consistency).toBe(0);
  });
});

describe('參數驗證與建議值', () => {
  it('同 owner 重疊/迄 < 起 → 無效;不同 owner 可重疊', () => {
    expect(validateBaselines([bl('sleep', '2020-01', '2020-12', 7, 8), bl('sleep', '2020-06', null, 7, 7)]).overlap).toBe(true);
    expect(validateBaselines([bl('sleep', '2020-01', null, 7, 8), bl('sleep', '2021-01', null, 7, 7)]).overlap).toBe(true);
    expect(validateBaselines([bl('sleep', '2020-01', '2020-12', 7, 8), bl('sleep', '2021-01', null, 7, 7)]).overlap).toBe(false);
    expect(validateBaselines([bl('sleep', '2020-01', null, 7, 8), bl('work', '2020-01', null, 7, 8)]).overlap).toBe(false);
    expect(validateBaselines([bl('sleep', '2020-05', '2020-01', 7, 8)]).invalidRange).toBe(true);
    expect(validateBaselines([bl('sleep', '2020-13', null, 7, 8)]).invalidRange).toBe(true);
  });
  it('同期每日合計 > 24h 警示', () => {
    expect(dailyTotalExceeds([bl('sleep', '2020-01', null, 7, 9), bl('work', '2020-01', null, 7, 10)])).toBe(false);
    expect(dailyTotalExceeds([bl('sleep', '2020-01', null, 7, 9), bl('work', '2021-01', null, 7, 16)])).toBe(true);
    expect(dailyTotalExceeds([bl('sleep', '2020-01', '2020-12', 7, 9), bl('work', '2021-01', null, 7, 16)])).toBe(false);
  });
  it('出生年月:格式、不在未來、不早於 120 年', () => {
    expect(isValidBirthMonth('1996-12', '2026-12-17')).toBe(true);
    expect(isValidBirthMonth('2027-01', '2026-12-17')).toBe(false);
    expect(isValidBirthMonth('1900-01', '2026-12-17')).toBe(false);
    expect(isValidBirthMonth('1996-1', '2026-12-17')).toBe(false);
  });
  it('睡眠建議區段:依年齡分段、成人用設定時長、未來區段不列', () => {
    const s = suggestSleepBaselines('2000-03', 8, '2026-12-17');
    expect(s.map((b) => [b.fromMonth, b.toMonth, b.hoursPerSession])).toEqual([
      ['2000-03', '2003-02', 13],
      ['2003-03', '2006-02', 11.5],
      ['2006-03', '2013-02', 10],
      ['2013-03', '2018-02', 9],
      ['2018-03', null, 8],
    ]);
    expect(validateBaselines(s.map((b, i) => ({ ...b, id: String(i) }))).overlap).toBe(false);
    expect(suggestSleepBaselines('2024-06', 8, '2026-12-17')).toHaveLength(1);
  });
});

describe('專精關鍵字', () => {
  it('多種分隔符、小寫、去重、去空白', () => {
    expect(parseKeywords('重訓, Weight，健身、 ;weight')).toEqual(['重訓', 'weight', '健身']);
    expect(parseKeywords('  ')).toEqual([]);
  });
  it('類別相同且任一關鍵字命中;無關鍵字=整個類別', () => {
    expect(matchesPursuit({ category: 'exercise', label: 'Weight Training' }, LIFT)).toBe(true);
    expect(matchesPursuit({ category: 'exercise', label: '晨跑' }, LIFT)).toBe(false);
    expect(matchesPursuit({ category: 'work', label: '重訓課程規劃' }, LIFT)).toBe(false);
    expect(matchesPursuit({ category: 'exercise', label: '晨跑' }, { ...LIFT, keywords: '' })).toBe(true);
  });
});

describe('效能(NFR-3)', () => {
  it('10 年資料(36,530 記錄日 × 專精逐日)一生總覽計算 < 500ms', () => {
    const today = '2026-12-17';
    const logged: string[] = [];
    const daily: DailyHours[] = [];
    for (let i = 3653; i >= 1; i--) {
      const d = fromDayNumber(dayNumber(today) - i);
      logged.push(d);
      if (i % 2 === 0) daily.push({ date: d, hours: 1.5 });
    }
    const t0 = Date.now();
    const v = buildLifetimeView({
      birthMonth: '1996-12',
      horizonYears: 90,
      today,
      recorded: { loggedDates: logged, byCategory: { sleep: 25000, work: 20000, exercise: 2700 } },
      baselines: [bl('sleep', '1996-12', null, 7, 8), ...[bl('p1', '2016-12', null, 4, 1.5, 'pursuit')]],
      pursuits: [LIFT],
      dailyByPursuit: { p1: daily },
    });
    expect(Date.now() - t0).toBeLessThan(500);
    expect(v.grid.cells).toHaveLength(90 * GRID_COLUMNS);
    expect(v.pursuits[0].stats.recorded).toBeCloseTo(daily.length * 1.5);
  });
});
