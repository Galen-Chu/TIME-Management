/**
 * 一生儀表板 store(FR-LIFE;應用層)。
 * 依賴 LifetimeRepository 介面(測試注入 InMemory;App 用 createRepositories)。
 * 只持有「原始資料」(紀錄摘要/參數/專精/命中逐日時數);畫面所需數字由
 * domain buildLifetimeView 計算(純函式,NFR-5)。
 * 錯誤寫入 todayStore.error,沿用同一條 ErrorBanner,不外拋。
 */
import { create } from 'zustand';

import type { CategoryKey } from '../domain/categories';
import {
  parseKeywords,
  type Baseline,
  type DailyHours,
  type Pursuit,
  type RecordedSummary,
} from '../domain/lifetime';
import type { LifetimeRepository } from '../data/lifetime-repository';
import { useTodayStore } from './todayStore';

interface LifetimeState {
  loaded: boolean;
  /** 最近一次載入的基準日(today) */
  asOf: string | null;
  recorded: RecordedSummary;
  baselines: Baseline[];
  pursuits: Pursuit[];
  dailyByPursuit: Record<string, DailyHours[]>;

  attach: (repo: LifetimeRepository) => void;
  load: (today: string) => Promise<void>;
  savePursuit: (p: Pursuit) => Promise<void>;
  removePursuit: (id: string) => Promise<void>;
  /** 以整組取代某 owner 的區段(表單一次儲存;先刪後寫) */
  replaceBaselines: (owner: Pick<Baseline, 'ownerKind' | 'ownerId'>, next: Baseline[]) => Promise<void>;
  /** 關鍵字命中預覽:符合的天數(D5) */
  previewMatchDays: (category: CategoryKey, keywords: string, today: string) => Promise<number>;
}

const EMPTY: RecordedSummary = { loggedDates: [], byCategory: {} };

let repo: LifetimeRepository | null = null;

async function guard<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    useTodayStore.setState({ error: e instanceof Error ? e.message : String(e) });
    return fallback;
  }
}

export const useLifetimeStore = create<LifetimeState>((set, get) => ({
  loaded: false,
  asOf: null,
  recorded: EMPTY,
  baselines: [],
  pursuits: [],
  dailyByPursuit: {},

  attach: (r) => {
    repo = r;
  },

  load: (today) =>
    guard(async () => {
      if (!repo) return;
      const r = repo;
      const [recorded, baselines, pursuits] = await Promise.all([
        r.recordedSummary(today),
        r.listBaselines(),
        r.listPursuits(),
      ]);
      const dailies = await Promise.all(
        pursuits.map((p) => r.dailyMatching(p.category, parseKeywords(p.keywords), today))
      );
      const dailyByPursuit: Record<string, DailyHours[]> = {};
      pursuits.forEach((p, i) => {
        dailyByPursuit[p.id] = dailies[i];
      });
      set({ loaded: true, asOf: today, recorded, baselines, pursuits, dailyByPursuit });
    }, undefined),

  savePursuit: (p) =>
    guard(async () => {
      if (!repo) return;
      await repo.savePursuit(p);
      await get().load(get().asOf ?? useTodayStore.getState().date);
    }, undefined),

  removePursuit: (id) =>
    guard(async () => {
      if (!repo) return;
      await repo.removePursuit(id);
      await get().load(get().asOf ?? useTodayStore.getState().date);
    }, undefined),

  replaceBaselines: (owner, next) =>
    guard(async () => {
      if (!repo) return;
      const r = repo;
      const old = get().baselines.filter(
        (b) => b.ownerKind === owner.ownerKind && b.ownerId === owner.ownerId
      );
      for (const b of old) await r.removeBaseline(b.id);
      for (const b of next) await r.saveBaseline({ ...b, ...owner });
      await get().load(get().asOf ?? useTodayStore.getState().date);
    }, undefined),

  previewMatchDays: (category, keywords, today) =>
    guard(async () => {
      if (!repo) return 0;
      return (await repo.dailyMatching(category, parseKeywords(keywords), today)).length;
    }, 0),
}));

/** 測試用:重置模組狀態 */
export function __resetLifetimeForTest(): void {
  repo = null;
  useLifetimeStore.setState({
    loaded: false,
    asOf: null,
    recorded: EMPTY,
    baselines: [],
    pursuits: [],
    dailyByPursuit: {},
  });
}
