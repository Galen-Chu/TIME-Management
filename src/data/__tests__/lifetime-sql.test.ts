/**
 * 一生聚合 SQL 實跑驗證:以 node:sqlite 套用真實 MIGRATIONS(v1–v4),
 * 同一份事件分別走 SQL 與 InMemoryLifetimeRepository,結果須一致(口徑對照)。
 * node:sqlite 不可用的環境(Node < 22.13)整組略過。
 */
import { parseKeywords } from '../../domain/lifetime';
import type { Event } from '../../domain/events';
import { CATEGORY_KEYS } from '../../domain/categories';
import { InMemoryLifetimeRepository } from '../lifetime-repository';
import { dailyMatchingSql, LOGGED_DATES_SQL, SUM_BY_CATEGORY_SQL } from '../lifetime-sql';
import { applyMigrations, MIGRATIONS } from '../migrations';
import { InMemoryEventRepository } from '../repository';

type Db = {
  exec(sql: string): void;
  prepare(sql: string): { all(...p: unknown[]): unknown[]; get(...p: unknown[]): unknown; run(...p: unknown[]): unknown };
};

let DatabaseSync: (new (path: string) => Db) | null = null;
try {
  DatabaseSync = require('node:sqlite').DatabaseSync;
} catch {
  DatabaseSync = null;
}
const d = DatabaseSync ? describe : describe.skip;

const UNTIL = '2026-12-17';
const LABELS = ['重訓 胸背', 'Weight training', '晨跑', '會議', '', 'WEIGHT room'];

/** 決定性偽亂數(LCG),避免測試不穩定 */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function makeEvents(): Event[] {
  const r = rng(42);
  const out: Event[] = [];
  for (let i = 0; i < 400; i++) {
    const day = 1 + Math.floor(r() * 28);
    const month = 1 + Math.floor(r() * 12);
    const year = 2025 + Math.floor(r() * 3); // 含 2027(未來,應被 until 排除)
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const start = Math.floor(r() * 96) / 4;
    const len = 0.25 + Math.floor(r() * 32) / 4;
    const end = (start + len) % 24; // 可能跨午夜
    out.push({
      id: `e${i}`,
      date,
      start,
      end,
      category: CATEGORY_KEYS[Math.floor(r() * CATEGORY_KEYS.length)],
      label: LABELS[Math.floor(r() * LABELS.length)],
      predicted: r() < 0.15,
      source: 'manual',
      createdAt: 0,
      updatedAt: 0,
    });
  }
  return out;
}

d('一生聚合 SQL(node:sqlite 實跑)', () => {
  let db: Db;
  let mem: InMemoryLifetimeRepository;

  beforeAll(async () => {
    db = new DatabaseSync!(':memory:');
    const applied = await applyMigrations({
      execAsync: async (s) => db.exec(s),
      getFirstAsync: async <T,>(s: string) => db.prepare(s).get() as T,
    });
    expect(applied).toBe(MIGRATIONS.length);

    const events = makeEvents();
    const ins = db.prepare(
      'INSERT INTO events (id, date, start, end, category, label, predicted, source, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?)'
    );
    const repo = new InMemoryEventRepository();
    for (const e of events) {
      ins.run(e.id, e.date, e.start, e.end, e.category, e.label, e.predicted ? 1 : 0, e.source, 0, 0);
      await repo.insert(e);
    }
    mem = new InMemoryLifetimeRepository(repo);
  });

  it('migration v4 建立 pursuits/baselines 兩表', () => {
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>).map(
      (r) => r.name
    );
    expect(names).toEqual(expect.arrayContaining(['events', 'routines', 'schedules', 'pursuits', 'baselines']));
  });

  it('已記錄日、各類別累積時數:SQL = InMemory', async () => {
    const expected = await mem.recordedSummary(UNTIL);
    const dates = (db.prepare(LOGGED_DATES_SQL).all(UNTIL) as Array<{ date: string }>).map((r) => r.date);
    expect(dates).toEqual(expected.loggedDates);
    const sums = db.prepare(SUM_BY_CATEGORY_SQL).all(UNTIL) as Array<{ category: string; hours: number }>;
    const byCat = Object.fromEntries(sums.map((r) => [r.category, r.hours]));
    expect(Object.keys(byCat).sort()).toEqual(Object.keys(expected.byCategory).sort());
    Object.entries(expected.byCategory).forEach(([k, v]) => expect(byCat[k]).toBeCloseTo(v as number, 6));
  });

  it.each([
    ['重訓, weight', 'exercise'],
    ['', 'exercise'],
    ['晨跑', 'leisure'],
  ])('專精命中逐日時數(關鍵字「%s」/%s):SQL = InMemory', async (kw, cat) => {
    const keywords = parseKeywords(kw);
    const expected = await mem.dailyMatching(cat as Event['category'], keywords, UNTIL);
    const rows = db.prepare(dailyMatchingSql(keywords.length)).all(UNTIL, cat, ...keywords) as Array<{
      date: string;
      hours: number;
    }>;
    expect(rows.map((r) => r.date)).toEqual(expected.map((r) => r.date));
    rows.forEach((r, i) => expect(r.hours).toBeCloseTo(expected[i].hours, 6));
  });

  it('關鍵字含 LIKE 萬用字元不誤命中(instr 字面比對)', () => {
    const rows = db.prepare(dailyMatchingSql(1)).all(UNTIL, 'exercise', '%');
    expect(rows).toEqual([]);
  });
});
