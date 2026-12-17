/**
 * 一生分段畫面測試(FR-LIFE;DESIGN-ADDENDUM §D8):
 * 週格幾何、未設定出生年月的空狀態、四卡渲染(估算占比/專精指標)、專精表單新增與必填驗證。
 * 走 InMemory repos + 真實 store 流程。
 */
import { act, fireEvent, render } from '@testing-library/react-native';

import i18n from '../../../i18n';
import { InMemoryLifetimeRepository } from '../../../data/lifetime-repository';
import { InMemoryEventRepository } from '../../../data/repository';
import { GRID_COLUMNS, type WeekState } from '../../../domain/lifetime';
import { __resetLifetimeForTest, useLifetimeStore } from '../../../state/lifetimeStore';
import { useSettings } from '../../../state/settings';
import { useTodayStore } from '../../../state/todayStore';
import { buildGridPaths, DECADE_GAP, GRID_GAP } from '../life-grid';
import { LifetimeSection } from '../lifetime-section';

void i18n;

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));

const TODAY = '2026-12-17';

async function setup(opts: { birthMonth: string | null; withData?: boolean }) {
  __resetLifetimeForTest();
  mockPush.mockClear();
  useSettings.setState((s) => ({ settings: { ...s.settings, language: 'zh-TW', birthMonth: opts.birthMonth, lifeHorizon: 90 } }));
  useTodayStore.setState({ date: TODAY, weekEvents: [] });
  const events = new InMemoryEventRepository();
  const repo = new InMemoryLifetimeRepository(events);
  if (opts.withData) {
    await events.insert({
      id: 'e1', date: '2026-12-16', start: 18, end: 19.5, category: 'exercise', label: '重訓 胸',
      predicted: false, source: 'manual', createdAt: 0, updatedAt: 0,
    });
    await repo.saveBaseline({
      id: 'b1', ownerKind: 'category', ownerId: 'sleep', fromMonth: '1996-12', toMonth: null, sessionsPerWeek: 7, hoursPerSession: 8,
    });
    await repo.savePursuit({
      id: 'p1', name: '重訓', category: 'exercise', keywords: '重訓', startMonth: '2016-12', targetHours: 10000, createdAt: 1,
    });
    await repo.saveBaseline({
      id: 'b2', ownerKind: 'pursuit', ownerId: 'p1', fromMonth: '2016-12', toMonth: null, sessionsPerWeek: 4, hoursPerSession: 1.5,
    });
  }
  useLifetimeStore.getState().attach(repo);
  return repo;
}

describe('buildGridPaths(週格幾何)', () => {
  it('每狀態一條 Path;每 10 年多 DECADE_GAP', () => {
    const cells: WeekState[] = Array.from({ length: 11 * GRID_COLUMNS }, (_, i) =>
      i < 3 ? 'recorded' : i === 3 ? 'current' : 'future'
    );
    const g = buildGridPaths(cells, 52 * 5 + 51 * GRID_GAP);
    expect(g.cell).toBeCloseTo(5);
    expect(g.d.recorded.match(/M/g)).toHaveLength(3);
    expect(g.d.current.match(/M/g)).toHaveLength(1);
    expect(g.d.estimated).toBe('');
    expect(g.height).toBeCloseTo(10 * (5 + GRID_GAP) + DECADE_GAP + 5);
  });
});

describe('LifetimeSection', () => {
  it('未設定出生年月 → 空狀態,CTA 進參數畫面', async () => {
    await setup({ birthMonth: null });
    const { getByText } = await render(<LifetimeSection />);
    expect(getByText('設定出生年月，看見你一生的時間')).toBeTruthy();
    await act(async () => {
      fireEvent.press(getByText('開始設定'));
    });
    expect(mockPush).toHaveBeenCalledWith('/lifetime');
  });

  it('四卡:週格副標、時間帳估算占比、專精指標與說明', async () => {
    await setup({ birthMonth: '1996-12', withData: true });
    const screen = await render(<LifetimeSection />);
    await act(async () => {
      await useLifetimeStore.getState().load(TODAY);
    });
    const { getByText, getAllByText, queryByText } = screen;
    expect(getByText(/已走過 .+ 週 · 30 歲/)).toBeTruthy();
    expect(getByText('一生時間帳')).toBeTruthy();
    expect(getByText('睡眠')).toBeTruthy();
    expect(getByText(/≈ 10 年/)).toBeTruthy(); // 30 年 × 8h ≈ 10 年
    expect(getByText(/其中 \d+% 為估算/)).toBeTruthy();
    expect(getAllByText('重訓').length).toBeGreaterThan(0);
    expect(getByText('年資')).toBeTruthy();
    expect(getByText('10 年')).toBeTruthy();
    expect(getByText('持續度')).toBeTruthy();
    expect(getByText('時數是投入，不是認證——年資與持續度同樣重要')).toBeTruthy();
    expect(queryByText('目前步調無法推估')).toBeNull(); // 有參數步調 → 可推估
  });

  it('專精表單:名稱必填;儲存後出現新卡', async () => {
    await setup({ birthMonth: '1996-12' });
    const screen = await render(<LifetimeSection />);
    await act(async () => {
      await useLifetimeStore.getState().load(TODAY);
    });
    await act(async () => {
      fireEvent.press(screen.getByText(/新增專精項目/));
    });
    await act(async () => {
      fireEvent.press(screen.getByText('儲存'));
    });
    expect(screen.getByText('請輸入名稱')).toBeTruthy();
    expect(useLifetimeStore.getState().pursuits).toHaveLength(0);

    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('名稱'), '鋼琴');
    });
    await act(async () => {
      fireEvent.press(screen.getByText('儲存'));
    });
    expect(useLifetimeStore.getState().pursuits.map((p) => p.name)).toEqual(['鋼琴']);
  });
});
