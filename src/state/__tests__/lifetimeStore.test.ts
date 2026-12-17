/**
 * 一生儀表板 store 流程測試(InMemory):載入、專精 CRUD(刪除連帶區段)、
 * 參數整組取代、關鍵字命中預覽、設定合併相容。
 */
import { buildLifetimeView, type Pursuit } from '../../domain/lifetime';
import type { Event } from '../../domain/events';
import { InMemoryLifetimeRepository } from '../../data/lifetime-repository';
import { InMemoryEventRepository } from '../../data/repository';
import { __resetLifetimeForTest, useLifetimeStore } from '../lifetimeStore';
import { mergeSettings, useSettings } from '../settings';

const TODAY = '2026-12-17';

function ev(id: string, date: string, start: number, end: number, category: Event['category'], label: string, predicted = false): Event {
  return { id, date, start, end, category, label, predicted, source: 'manual', createdAt: 0, updatedAt: 0 };
}

const LIFT: Pursuit = {
  id: 'p1',
  name: '重訓',
  category: 'exercise',
  keywords: '重訓',
  startMonth: '2016-12',
  targetHours: 10000,
  createdAt: 1,
};

async function setup() {
  __resetLifetimeForTest();
  const events = new InMemoryEventRepository();
  await events.insert(ev('a', '2026-12-15', 23, 7, 'sleep', '')); // 跨午夜 8h
  await events.insert(ev('b', '2026-12-15', 18, 19.5, 'exercise', '重訓 腿'));
  await events.insert(ev('c', '2026-12-16', 7, 8, 'exercise', '晨跑'));
  await events.insert(ev('d', '2026-12-16', 18, 19, 'exercise', '重訓', true)); // 預測未確認:不計
  const repo = new InMemoryLifetimeRepository(events);
  useLifetimeStore.getState().attach(repo);
  return repo;
}

describe('一生 store', () => {
  it('載入:紀錄摘要只含已確認事件', async () => {
    await setup();
    await useLifetimeStore.getState().load(TODAY);
    const s = useLifetimeStore.getState();
    expect(s.loaded).toBe(true);
    expect(s.recorded.loggedDates).toEqual(['2026-12-15', '2026-12-16']);
    expect(s.recorded.byCategory).toEqual({ sleep: 8, exercise: 2.5 });
  });

  it('專精:儲存後命中逐日時數;參數整組取代;刪除連帶區段', async () => {
    await setup();
    await useLifetimeStore.getState().load(TODAY);
    await useLifetimeStore.getState().savePursuit(LIFT);
    expect(useLifetimeStore.getState().dailyByPursuit.p1).toEqual([{ date: '2026-12-15', hours: 1.5 }]);

    const owner = { ownerKind: 'pursuit' as const, ownerId: 'p1' };
    await useLifetimeStore.getState().replaceBaselines(owner, [
      { id: 'b1', ...owner, fromMonth: '2016-12', toMonth: '2019-12', sessionsPerWeek: 3, hoursPerSession: 1.25 },
      { id: 'b2', ...owner, fromMonth: '2020-01', toMonth: null, sessionsPerWeek: 5, hoursPerSession: 1.5 },
    ]);
    expect(useLifetimeStore.getState().baselines).toHaveLength(2);
    // 再次整組取代:舊區段移除
    await useLifetimeStore.getState().replaceBaselines(owner, [
      { id: 'b3', ...owner, fromMonth: '2016-12', toMonth: null, sessionsPerWeek: 4, hoursPerSession: 1.5 },
    ]);
    expect(useLifetimeStore.getState().baselines.map((b) => b.id)).toEqual(['b3']);

    const s = useLifetimeStore.getState();
    const view = buildLifetimeView({
      birthMonth: '1996-12',
      horizonYears: 90,
      today: TODAY,
      recorded: s.recorded,
      baselines: s.baselines,
      pursuits: s.pursuits,
      dailyByPursuit: s.dailyByPursuit,
    });
    expect(view.pursuits[0].stats.recorded).toBe(1.5);
    expect(view.pursuits[0].stats.estimated).toBeGreaterThan(3000);

    await useLifetimeStore.getState().removePursuit('p1');
    expect(useLifetimeStore.getState().pursuits).toEqual([]);
    expect(useLifetimeStore.getState().baselines).toEqual([]);
  });

  it('關鍵字命中預覽:符合天數(預測事件不算)', async () => {
    await setup();
    expect(await useLifetimeStore.getState().previewMatchDays('exercise', '重訓', TODAY)).toBe(1);
    expect(await useLifetimeStore.getState().previewMatchDays('exercise', '', TODAY)).toBe(2);
    expect(await useLifetimeStore.getState().previewMatchDays('exercise', '游泳', TODAY)).toBe(0);
  });
});

describe('設定合併(舊版持久化相容)', () => {
  it('舊資料缺一生欄位 → 補預設;既有值保留', () => {
    const merged = mergeSettings({ settings: { sleepStart: 22, onboardingDone: true } }, useSettings.getState());
    expect(merged.settings.sleepStart).toBe(22);
    expect(merged.settings.onboardingDone).toBe(true);
    expect(merged.settings.birthMonth).toBeNull();
    expect(merged.settings.lifeHorizon).toBe(90);
  });
  it('人生長度更新時夾限', () => {
    useSettings.getState().update({ lifeHorizon: 300 });
    expect(useSettings.getState().settings.lifeHorizon).toBe(110);
  });
});
