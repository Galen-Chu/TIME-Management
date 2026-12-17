/**
 * 一生儀表板 Repository:介面 + InMemory(web/測試)。
 * SQLite 實作見 db.native.ts(migration v4;聚合 SQL 見 lifetime-sql.ts)。
 */
import type { CategoryKey } from '../domain/categories';
import { durationOf } from '../domain/events';
import {
  matchesPursuit,
  type Baseline,
  type DailyHours,
  type Pursuit,
  type RecordedSummary,
} from '../domain/lifetime';
import type { InMemoryEventRepository } from './repository';

export interface LifetimeRepository {
  listPursuits(): Promise<Pursuit[]>;
  /** 同 id 存在則更新,否則新增 */
  savePursuit(p: Pursuit): Promise<void>;
  /** 連同其參數區段一併刪除;不影響事件紀錄 */
  removePursuit(id: string): Promise<void>;
  listBaselines(): Promise<Baseline[]>;
  saveBaseline(b: Baseline): Promise<void>;
  removeBaseline(id: string): Promise<void>;
  /** 已記錄日 + 各類別累積時數(≤ until) */
  recordedSummary(until: string): Promise<RecordedSummary>;
  /** 命中專精(類別+已小寫關鍵字)的逐日時數(≤ until;升序) */
  dailyMatching(category: CategoryKey, keywords: string[], until: string): Promise<DailyHours[]>;
}

/** 記憶體實作:聚合直接讀 InMemoryEventRepository(口徑與 SQL 版一致,測試互相對照) */
export class InMemoryLifetimeRepository implements LifetimeRepository {
  private pursuits: Pursuit[] = [];
  private baselines: Baseline[] = [];

  constructor(private events: InMemoryEventRepository) {}

  async listPursuits(): Promise<Pursuit[]> {
    return [...this.pursuits].sort((a, b) => a.createdAt - b.createdAt).map((p) => ({ ...p }));
  }

  async savePursuit(p: Pursuit): Promise<void> {
    const i = this.pursuits.findIndex((x) => x.id === p.id);
    if (i >= 0) this.pursuits[i] = { ...p };
    else this.pursuits.push({ ...p });
  }

  async removePursuit(id: string): Promise<void> {
    this.pursuits = this.pursuits.filter((p) => p.id !== id);
    this.baselines = this.baselines.filter((b) => !(b.ownerKind === 'pursuit' && b.ownerId === id));
  }

  async listBaselines(): Promise<Baseline[]> {
    return [...this.baselines]
      .sort((a, b) => a.fromMonth.localeCompare(b.fromMonth))
      .map((b) => ({ ...b }));
  }

  async saveBaseline(b: Baseline): Promise<void> {
    const i = this.baselines.findIndex((x) => x.id === b.id);
    if (i >= 0) this.baselines[i] = { ...b };
    else this.baselines.push({ ...b });
  }

  async removeBaseline(id: string): Promise<void> {
    this.baselines = this.baselines.filter((b) => b.id !== id);
  }

  async recordedSummary(until: string): Promise<RecordedSummary> {
    const confirmed = (await this.events.listRange('0000-01-01', until)).filter((e) => !e.predicted);
    const byCategory: RecordedSummary['byCategory'] = {};
    confirmed.forEach((e) => {
      byCategory[e.category] = (byCategory[e.category] ?? 0) + durationOf(e);
    });
    const loggedDates = [...new Set(confirmed.map((e) => e.date))].sort();
    return { loggedDates, byCategory };
  }

  async dailyMatching(category: CategoryKey, keywords: string[], until: string): Promise<DailyHours[]> {
    const p = { category, keywords: keywords.join(',') };
    const map = new Map<string, number>();
    (await this.events.listRange('0000-01-01', until))
      .filter((e) => !e.predicted && matchesPursuit(e, p))
      .forEach((e) => map.set(e.date, (map.get(e.date) ?? 0) + durationOf(e)));
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, hours]) => ({ date, hours }));
  }
}
