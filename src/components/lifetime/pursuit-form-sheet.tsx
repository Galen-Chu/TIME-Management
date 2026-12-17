/**
 * 專精項目表單(DESIGN-ADDENDUM §D5;沿用事件/排程表單版型):
 * 名稱、類別膠囊、標籤關鍵字(+即時命中天數預覽)、開始年月、目標時數、歷史區段;刪除:儲存 1:2。
 * 刪除只移除項目與其區段,不動任何事件紀錄。
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MonthField } from './month-field';
import { PeriodEditor } from './period-editor';
import { BottomSheet } from '../ui/bottom-sheet';
import { CategoryChip } from '../ui/category-chip';
import { Stepper } from '../ui/stepper';
import { CATEGORY_KEYS, type CategoryKey } from '../../domain/categories';
import {
  DEFAULT_TARGET_HOURS,
  isValidMonth,
  monthOf,
  validateBaselines,
  type Baseline,
  type Pursuit,
} from '../../domain/lifetime';
import { currentLanguage, useSettings } from '../../state/settings';
import { useLifetimeStore } from '../../state/lifetimeStore';
import { useTodayStore } from '../../state/todayStore';
import { formatNumber } from '../../i18n/format';
import { uid } from '../../utils/uid';
import { color, font, radius } from '../../theme';

interface Props {
  pursuit: Pursuit | null;
  creating: boolean;
  onClose: () => void;
}

function blank(today: string): Pursuit {
  return {
    id: '',
    name: '',
    category: 'exercise',
    keywords: '',
    startMonth: monthOf(today),
    targetHours: DEFAULT_TARGET_HOURS,
    createdAt: 0,
  };
}

const clampTarget = (n: number) => Math.min(20000, Math.max(100, n));

export function PursuitFormSheet({ pursuit, creating, onClose }: Props) {
  const { t } = useTranslation();
  const lang = currentLanguage(useSettings((s) => s.settings));
  const today = useTodayStore((s) => s.date);
  const allBaselines = useLifetimeStore((s) => s.baselines);
  const savePursuit = useLifetimeStore((s) => s.savePursuit);
  const removePursuit = useLifetimeStore((s) => s.removePursuit);
  const replaceBaselines = useLifetimeStore((s) => s.replaceBaselines);
  const previewMatchDays = useLifetimeStore((s) => s.previewMatchDays);

  const [draft, setDraft] = useState<Pursuit>(() => blank(today));
  const [periods, setPeriods] = useState<Baseline[]>([]);
  const [matchDays, setMatchDays] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);

  const visible = pursuit != null || creating;

  useEffect(() => {
    if (pursuit) {
      setDraft({ ...pursuit });
      setPeriods(allBaselines.filter((b) => b.ownerKind === 'pursuit' && b.ownerId === pursuit.id).map((b) => ({ ...b })));
    } else if (creating) {
      setDraft(blank(today));
      setPeriods([]);
    }
    setTouched(false);
    // 只在開啟/切換對象時初始化草稿(baselines 變動不覆蓋編輯中內容)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pursuit, creating]);

  // 關鍵字命中預覽(輸入停頓 300ms 後查詢)
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const h = setTimeout(() => {
      void previewMatchDays(draft.category, draft.keywords, today).then((n) => alive && setMatchDays(n));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [visible, draft.category, draft.keywords, today, previewMatchDays]);

  const validation = useMemo(() => validateBaselines(periods), [periods]);
  const nameMissing = draft.name.trim() === '';
  const canSave = !nameMissing && isValidMonth(draft.startMonth) && !validation.overlap && !validation.invalidRange;

  const handleSave = async () => {
    setTouched(true);
    if (!canSave) return;
    const id = draft.id || uid('p');
    await savePursuit({ ...draft, id, name: draft.name.trim(), createdAt: draft.createdAt || Date.now() });
    await replaceBaselines({ ownerKind: 'pursuit', ownerId: id }, periods);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
        <Text style={styles.sheetTitle}>{pursuit ? t('lifetime.pursuit.edit') : t('lifetime.pursuit.add')}</Text>

        <Text style={styles.fieldLabel}>{t('lifetime.pursuit.name')}</Text>
        <TextInput
          accessibilityLabel={t('lifetime.pursuit.name')}
          value={draft.name}
          onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))}
          style={styles.input}
        />
        {touched && nameMissing ? <Text style={styles.error}>{t('lifetime.pursuit.nameRequired')}</Text> : null}

        <Text style={styles.fieldLabel}>{t('lifetime.pursuit.category')}</Text>
        <View style={styles.chips}>
          {CATEGORY_KEYS.map((k) => (
            <CategoryChip
              key={k}
              category={k}
              selected={draft.category === k}
              onPress={(c: CategoryKey) => setDraft((d) => ({ ...d, category: c }))}
            />
          ))}
        </View>

        <Text style={styles.fieldLabel}>{t('lifetime.pursuit.keywords')}</Text>
        <TextInput
          accessibilityLabel={t('lifetime.pursuit.keywords')}
          value={draft.keywords}
          onChangeText={(v) => setDraft((d) => ({ ...d, keywords: v }))}
          style={styles.input}
        />
        <Text style={styles.hint}>{t('lifetime.pursuit.keywordsHint')}</Text>
        {matchDays != null ? (
          <Text style={styles.preview}>{t('lifetime.pursuit.matchPreview', { n: formatNumber(matchDays, lang) })}</Text>
        ) : null}

        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={styles.fieldLabel}>{t('lifetime.pursuit.startMonth')}</Text>
            <MonthField
              label={t('lifetime.pursuit.startMonth')}
              value={draft.startMonth}
              onChange={(m) => setDraft((d) => ({ ...d, startMonth: m }))}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.fieldLabel}>{t('lifetime.pursuit.target')}</Text>
            <Stepper
              value={formatNumber(draft.targetHours, lang)}
              onDecrement={() => setDraft((d) => ({ ...d, targetHours: clampTarget(d.targetHours - 500) }))}
              onIncrement={() => setDraft((d) => ({ ...d, targetHours: clampTarget(d.targetHours + 500) }))}
            />
          </View>
        </View>

        <Text style={styles.fieldLabel}>{t('lifetime.pursuit.periods')}</Text>
        <PeriodEditor
          kind="pursuit"
          ownerId={draft.id || 'new'}
          periods={periods}
          onChange={setPeriods}
          newFrom={periods.length ? periods[periods.length - 1].fromMonth : draft.startMonth}
          makeId={() => uid('b')}
        />
        {validation.overlap ? <Text style={styles.error}>{t('lifetime.setup.overlap')}</Text> : null}
        {validation.invalidRange ? <Text style={styles.error}>{t('lifetime.setup.invalidRange')}</Text> : null}

        <View style={styles.actions}>
          {pursuit && (
            <Pressable
              accessibilityRole="button"
              style={[styles.btn, styles.btnSecondary]}
              onPress={async () => {
                await removePursuit(pursuit.id);
                onClose();
              }}
            >
              <Text style={styles.btnSecondaryText}>{t('common.delete')}</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
            style={[styles.btn, styles.btnPrimary, pursuit && { flex: 2 }, !canSave && touched && styles.btnDisabled]}
            onPress={handleSave}
          >
            <Text style={styles.btnPrimaryText}>{t('common.save')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 640 },
  wrap: { padding: 20, paddingTop: 8, gap: 10 },
  sheetTitle: { fontSize: 20, fontFamily: font.rounded.semibold, color: color.ink },
  fieldLabel: { fontSize: 13, color: color.inkSecondary, fontFamily: font.rounded.medium },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: color.divider,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: font.rounded.medium,
    color: color.ink,
  },
  hint: { fontSize: 12, color: color.inkMuted, fontFamily: font.rounded.medium },
  preview: { fontSize: 12, color: color.success, fontFamily: font.rounded.semibold },
  error: { fontSize: 12, color: color.danger, fontFamily: font.rounded.medium },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row2: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  col: { gap: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8, marginBottom: 8 },
  btn: { flex: 1, borderRadius: radius.button, paddingVertical: 14, alignItems: 'center' },
  btnPrimary: { backgroundColor: color.ink },
  btnDisabled: { opacity: 0.4 },
  btnPrimaryText: { color: color.bg, fontFamily: font.rounded.bold, fontSize: 15 },
  btnSecondary: { backgroundColor: color.track },
  btnSecondaryText: { color: color.inkSecondary, fontFamily: font.rounded.semibold, fontSize: 15 },
});
