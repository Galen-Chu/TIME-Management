/**
 * 一生參數畫面(DESIGN-ADDENDUM §D4;push 進入,沿用排程畫面版型):
 * 出生年月(只存年月)、人生長度(週格列數)、類別基礎參數(區段清單,逐類別儲存)。
 * 睡眠建議區段以虛線框呈現、不計入,按「採用」才寫入(預測必經確認)。
 * 直達 URL 時自行開庫並掛上 repository(與排程畫面相同的保護)。
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { MonthField } from './month-field';
import { PeriodEditor } from './period-editor';
import { Card } from '../ui/card';
import { Stepper } from '../ui/stepper';
import { CATEGORY_KEYS, categoryLabelKey, type CategoryKey } from '../../domain/categories';
import { durationOf } from '../../domain/events';
import {
  dailyTotalExceeds,
  isValidBirthMonth,
  LIFE_HORIZON_MAX,
  LIFE_HORIZON_MIN,
  monthOf,
  addMonths,
  suggestSleepBaselines,
  validateBaselines,
  type Baseline,
} from '../../domain/lifetime';
import { createRepositories } from '../../data/db';
import { formatMonth } from '../../i18n/format';
import { currentLanguage, useSettings } from '../../state/settings';
import { useLifetimeStore } from '../../state/lifetimeStore';
import { useTodayStore } from '../../state/todayStore';
import { uid } from '../../utils/uid';
import { categoryColor, color, font, radius } from '../../theme';

export function LifetimeSetupScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const lang = currentLanguage(settings);
  const today = useTodayStore((s) => s.date);
  const baselines = useLifetimeStore((s) => s.baselines);
  const replaceBaselines = useLifetimeStore((s) => s.replaceBaselines);

  const birthMonth = settings.birthMonth ?? null;
  const horizon = settings.lifeHorizon ?? 90;
  const [birthDraft, setBirthDraft] = useState(birthMonth ?? addMonths(monthOf(today), -30 * 12));
  const [open, setOpen] = useState<CategoryKey | null>(null);
  const [draft, setDraft] = useState<Baseline[]>([]);

  useEffect(() => {
    void (async () => {
      const repos = await createRepositories();
      useLifetimeStore.getState().attach(repos.lifetime);
      await useLifetimeStore.getState().load(useTodayStore.getState().date);
    })();
  }, []);

  const birthValid = isValidBirthMonth(birthDraft, today);
  const birthDirty = birthDraft !== birthMonth;

  const savedFor = (k: CategoryKey) => baselines.filter((b) => b.ownerKind === 'category' && b.ownerId === k);

  const toggleOpen = (k: CategoryKey) => {
    if (open === k) {
      setOpen(null);
      return;
    }
    setOpen(k);
    setDraft(savedFor(k).map((b) => ({ ...b })));
  };

  const validation = useMemo(() => validateBaselines(draft), [draft]);
  const over24 = useMemo(() => {
    if (!open) return false;
    const others = baselines.filter((b) => b.ownerKind === 'category' && b.ownerId !== open);
    return dailyTotalExceeds([...others, ...draft]);
  }, [open, draft, baselines]);

  const adultSleep = durationOf({ start: settings.sleepStart, end: settings.sleepEnd });
  const suggestions = useMemo(
    () => (birthMonth ? suggestSleepBaselines(birthMonth, adultSleep, today) : []),
    [birthMonth, adultSleep, today]
  );
  const showSuggestion = birthMonth != null && savedFor('sleep').length === 0 && suggestions.length > 0;

  const saveCategory = async () => {
    if (!open || validation.overlap || validation.invalidRange) return;
    await replaceBaselines({ ownerKind: 'category', ownerId: open }, draft);
    setOpen(null);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <Text style={styles.title}>{t('lifetime.setup.title')}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* 出生年月 */}
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>{t('lifetime.setup.birth')}</Text>
          <Text style={styles.desc}>{t('lifetime.setup.birthDesc')}</Text>
          <View style={styles.rowBetween}>
            <MonthField label={t('lifetime.setup.birth')} value={birthDraft} onChange={setBirthDraft} />
            {birthDirty ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !birthValid }}
                onPress={() => birthValid && update({ birthMonth: birthDraft })}
                style={[styles.saveBtn, !birthValid && styles.disabled]}
              >
                <Text style={styles.saveText}>{t('common.save')}</Text>
              </Pressable>
            ) : null}
          </View>
          {!birthValid ? <Text style={styles.error}>{t('lifetime.setup.yearInvalid')}</Text> : null}
        </Card>

        {/* 人生長度 */}
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{t('lifetime.setup.horizon')}</Text>
              <Text style={styles.desc}>{t('lifetime.setup.horizonDesc')}</Text>
            </View>
            <Stepper
              value={t('lifetime.setup.horizonValue', { n: horizon })}
              onDecrement={() => update({ lifeHorizon: Math.max(LIFE_HORIZON_MIN, horizon - 5) })}
              onIncrement={() => update({ lifeHorizon: Math.min(LIFE_HORIZON_MAX, horizon + 5) })}
            />
          </View>
        </Card>

        {/* 類別基礎參數 */}
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>{t('lifetime.setup.categories')}</Text>
          <Text style={styles.desc}>{t('lifetime.setup.categoriesDesc')}</Text>

          {showSuggestion ? (
            <View style={styles.suggestion}>
              <Text style={styles.suggestTitle}>
                {t('lifetime.setup.suggested')} · {t(categoryLabelKey('sleep'))}
              </Text>
              <Text style={styles.desc}>{t('lifetime.setup.suggestedDesc')}</Text>
              {suggestions.map((s) => (
                <Text key={s.fromMonth} style={styles.suggestLine}>
                  {formatMonth(s.fromMonth, lang)} – {s.toMonth ? formatMonth(s.toMonth, lang) : t('lifetime.setup.untilNow')}
                  {'  ·  '}
                  {s.hoursPerSession}h
                </Text>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  void replaceBaselines(
                    { ownerKind: 'category', ownerId: 'sleep' },
                    suggestions.map((s) => ({ ...s, id: uid('b') }))
                  )
                }
                style={styles.adoptBtn}
              >
                <Text style={styles.saveText}>{t('lifetime.setup.adopt')}</Text>
              </Pressable>
            </View>
          ) : null}

          {CATEGORY_KEYS.map((k) => {
            const n = savedFor(k).length;
            const isOpen = open === k;
            return (
              <View key={k} style={styles.catBlock}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  onPress={() => toggleOpen(k)}
                  style={styles.catRow}
                >
                  <View style={[styles.dot, { backgroundColor: categoryColor(k) }]} />
                  <Text style={styles.catLabel}>{t(categoryLabelKey(k))}</Text>
                  <Text style={styles.catMeta}>
                    {n > 0 ? t('lifetime.setup.periodCount', { n }) : t('lifetime.setup.noPeriods')}
                  </Text>
                  <Text style={styles.chevron}>{isOpen ? '⌃' : '⌄'}</Text>
                </Pressable>
                {isOpen ? (
                  <View style={styles.editor}>
                    <PeriodEditor
                      kind="category"
                      ownerId={k}
                      periods={draft}
                      onChange={setDraft}
                      newFrom={draft.length ? draft[draft.length - 1].fromMonth : birthMonth ?? monthOf(today)}
                      makeId={() => uid('b')}
                    />
                    {validation.overlap ? <Text style={styles.error}>{t('lifetime.setup.overlap')}</Text> : null}
                    {validation.invalidRange ? <Text style={styles.error}>{t('lifetime.setup.invalidRange')}</Text> : null}
                    {over24 ? <Text style={styles.warn}>{t('lifetime.setup.over24')}</Text> : null}
                    <Pressable
                      accessibilityRole="button"
                      onPress={saveCategory}
                      style={[styles.saveBtn, styles.saveWide, (validation.overlap || validation.invalidRange) && styles.disabled]}
                    >
                      <Text style={styles.saveText}>{t('common.save')}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 10 },
  back: { padding: 6 },
  backText: { fontSize: 26, color: color.inkSecondary, fontFamily: font.latin.regular },
  title: { flex: 1, fontSize: 26, fontFamily: font.rounded.semibold, color: color.ink },
  content: { padding: 20, paddingTop: 4, gap: 12, paddingBottom: 40 },
  card: { gap: 8 },
  cardTitle: { fontSize: 15, fontFamily: font.rounded.semibold, color: color.ink },
  desc: { fontSize: 12, color: color.inkSecondary, fontFamily: font.rounded.medium },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  flex: { flex: 1, gap: 2 },
  saveBtn: { backgroundColor: color.ink, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 16, alignItems: 'center' },
  saveWide: { alignSelf: 'stretch', borderRadius: radius.button, paddingVertical: 11 },
  saveText: { color: color.bg, fontSize: 13, fontFamily: font.rounded.bold },
  disabled: { opacity: 0.4 },
  error: { fontSize: 12, color: color.danger, fontFamily: font.rounded.medium },
  warn: { fontSize: 12, color: color.warning, fontFamily: font.rounded.medium },
  suggestion: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: categoryColor('sleep'),
    borderRadius: radius.row,
    padding: 10,
    gap: 4,
  },
  suggestTitle: { fontSize: 13, color: categoryColor('sleep'), fontFamily: font.rounded.semibold },
  suggestLine: { fontSize: 12, color: color.ink, fontFamily: font.rounded.medium, fontVariant: ['tabular-nums'] },
  adoptBtn: { alignSelf: 'flex-start', backgroundColor: categoryColor('sleep'), borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 16, marginTop: 4 },
  catBlock: { borderTopWidth: 1, borderTopColor: color.divider },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  catLabel: { flex: 1, fontSize: 14, color: color.ink, fontFamily: font.rounded.medium },
  catMeta: { fontSize: 12, color: color.inkMuted, fontFamily: font.rounded.medium },
  chevron: { width: 16, textAlign: 'center', fontSize: 14, color: color.inkMuted },
  editor: { gap: 8, paddingBottom: 12 },
});
