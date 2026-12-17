/**
 * expo-sqlite 實作(native 平台檔;web 見 db.ts——Metro 按平台自動選檔)。
 * 開庫 + migration(冪等,PRAGMA user_version;邏輯見 migrations.ts)+ Sqlite Repository。
 */
import * as SQLite from 'expo-sqlite';

import type { CategoryKey } from '../domain/categories';
import type { Event } from '../domain/events';
import type { Baseline, DailyHours, Pursuit, RecordedSummary } from '../domain/lifetime';
import type { LifetimeRepository } from './lifetime-repository';
import { dailyMatchingSql, LOGGED_DATES_SQL, SUM_BY_CATEGORY_SQL } from './lifetime-sql';
import type { EventRepository, RoutineRepository } from './repository';
import type { Routine } from './routine-types';
import type { ScheduleItem } from './schedule-types';
import type { ScheduleRepository } from './schedule-repository';
import { applyMigrations } from './migrations';

export interface Repositories {
  events: EventRepository;
  routines: RoutineRepository;
  schedules: ScheduleRepository;
  lifetime: LifetimeRepository;
}

interface Row {
  id: string; date: string; start: number; end: number; category: string;
  label: string; predicted: number; source: string; createdAt: number; updatedAt: number;
}

function rowToEvent(r: Row): Event {  return {
    id: r.id,
    date: r.date,
    start: r.start,
    end: r.end,
    category: r.category as Event['category'],
    label: r.label,
    predicted: !!r.predicted,
    source: r.source as Event['source'],
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export class SqliteEventRepository implements EventRepository {
  constructor(private db: SQLite.SQLiteDatabase) {}

  async listByDate(date: string): Promise<Event[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM events WHERE date = ? ORDER BY start',
      [date]
    );
    return rows.map(rowToEvent);
  }

  async listRange(from: string, to: string): Promise<Event[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM events WHERE date >= ? AND date <= ? ORDER BY date, start',
      [from, to]
    );
    return rows.map(rowToEvent);
  }

  async insert(e: Event): Promise<void> {
    await this.db.runAsync(
      'INSERT INTO events (id, date, start, end, category, label, predicted, source, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [e.id, e.date, e.start, e.end, e.category, e.label, e.predicted ? 1 : 0, e.source, e.createdAt, e.updatedAt]
    );
  }

  async update(e: Event): Promise<void> {
    await this.db.runAsync(
      'UPDATE events SET date=?, start=?, end=?, category=?, label=?, predicted=?, source=?, updatedAt=? WHERE id=?',
      [e.date, e.start, e.end, e.category, e.label, e.predicted ? 1 : 0, e.source, e.updatedAt, e.id]
    );
  }

  async remove(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM events WHERE id=?', [id]);
  }
}

export class SqliteRoutineRepository implements RoutineRepository {
  constructor(private db: SQLite.SQLiteDatabase) {}

  async list(): Promise<Routine[]> {
    const rows = await this.db.getAllAsync<{
      id: string; label: string; timeHint: string; streak: number; doneDate: string | null;
    }>('SELECT * FROM routines ORDER BY timeHint');
    return rows.map((r) => ({ ...r }));
  }

  async insert(r: Routine): Promise<void> {
    await this.db.runAsync(
      'INSERT INTO routines (id, label, timeHint, streak, doneDate) VALUES (?,?,?,?,?)',
      [r.id, r.label, r.timeHint, r.streak, r.doneDate]
    );
  }

  async update(r: Routine): Promise<void> {
    await this.db.runAsync(
      'UPDATE routines SET label=?, timeHint=?, streak=?, doneDate=? WHERE id=?',
      [r.label, r.timeHint, r.streak, r.doneDate, r.id]
    );
  }

  async remove(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM routines WHERE id=?', [id]);
  }
}

export class SqliteScheduleRepository implements ScheduleRepository {
  constructor(private db: SQLite.SQLiteDatabase) {}

  private rowToItem(r: {
    id: string; title: string; category: string; recurrence: string;
    weekdays: string; date: string | null; time: number; durationH: number; reminderOn: number;
  }): ScheduleItem {
    return {
      id: r.id,
      title: r.title,
      category: r.category as ScheduleItem['category'],
      recurrence: r.recurrence as ScheduleItem['recurrence'],
      weekdays: JSON.parse(r.weekdays) as number[],
      date: r.date ?? undefined,
      time: r.time,
      durationH: r.durationH,
      reminderOn: !!r.reminderOn,
    };
  }

  async list(): Promise<ScheduleItem[]> {
    const rows = await this.db.getAllAsync('SELECT * FROM schedules ORDER BY time');
    return (rows as unknown[]).map((r) =>
      this.rowToItem(r as Parameters<SqliteScheduleRepository['rowToItem']>[0])
    );
  }

  async insert(s: ScheduleItem): Promise<void> {
    await this.db.runAsync(
      'INSERT INTO schedules (id, title, category, recurrence, weekdays, date, time, durationH, reminderOn) VALUES (?,?,?,?,?,?,?,?,?)',
      [s.id, s.title, s.category, s.recurrence, JSON.stringify(s.weekdays), s.date ?? null, s.time, s.durationH, s.reminderOn ? 1 : 0]
    );
  }

  async update(s: ScheduleItem): Promise<void> {
    await this.db.runAsync(
      'UPDATE schedules SET title=?, category=?, recurrence=?, weekdays=?, date=?, time=?, durationH=?, reminderOn=? WHERE id=?',
      [s.title, s.category, s.recurrence, JSON.stringify(s.weekdays), s.date ?? null, s.time, s.durationH, s.reminderOn ? 1 : 0, s.id]
    );
  }

  async remove(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM schedules WHERE id=?', [id]);
  }
}

/** 一生儀表板(migration v4;聚合 SQL 見 lifetime-sql.ts) */
export class SqliteLifetimeRepository implements LifetimeRepository {
  constructor(private db: SQLite.SQLiteDatabase) {}

  async listPursuits(): Promise<Pursuit[]> {
    const rows = await this.db.getAllAsync<Pursuit>('SELECT * FROM pursuits ORDER BY createdAt');
    return rows.map((r) => ({ ...r }));
  }

  async savePursuit(p: Pursuit): Promise<void> {
    await this.db.runAsync(
      'INSERT OR REPLACE INTO pursuits (id, name, category, keywords, startMonth, targetHours, createdAt) VALUES (?,?,?,?,?,?,?)',
      [p.id, p.name, p.category, p.keywords, p.startMonth, p.targetHours, p.createdAt]
    );
  }

  async removePursuit(id: string): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync("DELETE FROM baselines WHERE ownerKind='pursuit' AND ownerId=?", [id]);
      await this.db.runAsync('DELETE FROM pursuits WHERE id=?', [id]);
    });
  }

  async listBaselines(): Promise<Baseline[]> {
    const rows = await this.db.getAllAsync<Baseline>('SELECT * FROM baselines ORDER BY fromMonth');
    return rows.map((r) => ({ ...r }));
  }

  async saveBaseline(b: Baseline): Promise<void> {
    await this.db.runAsync(
      'INSERT OR REPLACE INTO baselines (id, ownerKind, ownerId, fromMonth, toMonth, sessionsPerWeek, hoursPerSession) VALUES (?,?,?,?,?,?,?)',
      [b.id, b.ownerKind, b.ownerId, b.fromMonth, b.toMonth, b.sessionsPerWeek, b.hoursPerSession]
    );
  }

  async removeBaseline(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM baselines WHERE id=?', [id]);
  }

  async recordedSummary(until: string): Promise<RecordedSummary> {
    const [dates, sums] = await Promise.all([
      this.db.getAllAsync<{ date: string }>(LOGGED_DATES_SQL, [until]),
      this.db.getAllAsync<{ category: CategoryKey; hours: number }>(SUM_BY_CATEGORY_SQL, [until]),
    ]);
    const byCategory: RecordedSummary['byCategory'] = {};
    sums.forEach((r) => {
      byCategory[r.category] = r.hours;
    });
    return { loggedDates: dates.map((r) => r.date), byCategory };
  }

  async dailyMatching(category: CategoryKey, keywords: string[], until: string): Promise<DailyHours[]> {
    return this.db.getAllAsync<DailyHours>(dailyMatchingSql(keywords.length), [until, category, ...keywords]);
  }
}

let cached: Repositories | null = null;

/** Repository 工廠(native):expo-sqlite 開庫 + migration(冪等) */
export async function createRepositories(): Promise<Repositories> {
  if (cached) return cached;
  const db = await SQLite.openDatabaseAsync('timecare.db');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await applyMigrations(db);
  cached = {
    events: new SqliteEventRepository(db),
    routines: new SqliteRoutineRepository(db),
    schedules: new SqliteScheduleRepository(db),
    lifetime: new SqliteLifetimeRepository(db),
  };
  return cached;
}
