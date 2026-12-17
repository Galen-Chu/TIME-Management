/**
 * Settings store(Zustand + AsyncStorage persist)。
 * 資料模型見 ARCHITECTURE §Data Model;Phase 2 起遷移 SQLite,
 * store 保持單一介面以免呼叫端改動。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { clampLeadTime, wrapSleep } from '../domain/invariants';
import { clampLifeHorizon, DEFAULT_LIFE_HORIZON } from '../domain/lifetime';
import i18n, { DEFAULT_LANGUAGE, systemLanguage, type Language } from '../i18n';

export { clampLeadTime, wrapSleep };

export interface Settings {
  language: Language | null; // null = 未手動選擇,跟隨系統
  sleepStart: number; // 0–24,步階 0.25
  sleepEnd: number;
  flexEnabled: boolean;
  irregularMode: boolean;
  sensitivity: 0 | 1 | 2; // 低/中/高
  leadTime: number; // 5–30,步階 5
  notifyStyle: 'gentle' | 'push';
  quietHoursOn: boolean;
  onboardingDone: boolean;
  birthMonth: string | null; // 'YYYY-MM'(FR-LIFE;只存年月,本機保存)
  lifeHorizon: number; // 人生週格列數 60–110
  seededRoutines: boolean; // 種子例行工事已播種(一次性;防刪光後復活)
}

interface SettingsStore {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  finishOnboarding: () => void;
  setLanguage: (lang: Language) => void;
}

const DEFAULTS: Settings = {
  language: null,
  sleepStart: 23,
  sleepEnd: 7,
  flexEnabled: false,
  irregularMode: false,
  sensitivity: 1,
  leadTime: 15,
  notifyStyle: 'gentle',
  quietHoursOn: true,
  onboardingDone: false,
  seededRoutines: false,
  birthMonth: null,
  lifeHorizon: DEFAULT_LIFE_HORIZON,
};

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      settings: DEFAULTS,
      update: (patch) => {
        if (patch.leadTime != null) patch.leadTime = clampLeadTime(patch.leadTime);
        if (patch.sleepStart != null) patch.sleepStart = wrapSleep(patch.sleepStart);
        if (patch.sleepEnd != null) patch.sleepEnd = wrapSleep(patch.sleepEnd);
        if (patch.lifeHorizon != null) patch.lifeHorizon = clampLifeHorizon(patch.lifeHorizon);
        set((s) => ({ settings: { ...s.settings, ...patch } }));
      },
      finishOnboarding: () =>
        set((s) => ({ settings: { ...s.settings, onboardingDone: true } })),
      setLanguage: (lang) => {
        void i18n.changeLanguage(lang);
        set((s) => ({ settings: { ...s.settings, language: lang } }));
      },
    }),
    {
      name: 'timecare-settings',
      storage: createJSONStorage(() => AsyncStorage),
      // 新增欄位對舊版持久化資料補預設值(預設 merge 為淺層,整個 settings 物件會被舊值覆蓋)
      merge: (persisted, current) => mergeSettings(persisted, current),
      onRehydrateStorage: () => (state) => {
        // 持久化載入後同步 i18n(手動選擇 > 系統 > 預設)
        const lang = state?.settings.language ?? systemLanguage();
        void i18n.changeLanguage(lang);
      },
    }
  )
);

/** 現行生效語言 */
export function currentLanguage(s: Settings): Language {
  return s.language ?? DEFAULT_LANGUAGE;
}

/** 持久化資料與預設值深一層合併(舊版缺欄位時補預設;FR-LIFE 新增欄位相容) */
export function mergeSettings<T extends { settings: Settings }>(persisted: unknown, current: T): T {
  const saved = (persisted as { settings?: Partial<Settings> } | undefined)?.settings ?? {};
  return { ...current, settings: { ...DEFAULTS, ...current.settings, ...saved } };
}
