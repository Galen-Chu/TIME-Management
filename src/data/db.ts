/**
 * web 版 Repository 工廠:InMemory(expo-sqlite 的 web worker/wasm 無法在此 metro-web 環境 bundle;
 * 開發預覽不持久化,native 持久化見 db.native.ts——Metro 自動按平台選檔)。
 */
import { InMemoryLifetimeRepository, type LifetimeRepository } from './lifetime-repository';
import type { EventRepository, RoutineRepository } from './repository';
import { InMemoryEventRepository, InMemoryRoutineRepository } from './repository';
import { InMemoryScheduleRepository, type ScheduleRepository } from './schedule-repository';

export interface Repositories {
  events: EventRepository;
  routines: RoutineRepository;
  schedules: ScheduleRepository;
  lifetime: LifetimeRepository;
}

let cached: Repositories | null = null;

export async function createRepositories(): Promise<Repositories> {
  if (cached) return cached;
  const events = new InMemoryEventRepository();
  cached = {
    events,
    routines: new InMemoryRoutineRepository(),
    schedules: new InMemoryScheduleRepository(),
    lifetime: new InMemoryLifetimeRepository(events),
  };
  return cached;
}
