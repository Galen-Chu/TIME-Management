/**
 * 參數區段編輯器(DESIGN-ADDENDUM §D4 類別/§D5 專精共用):
 * 每段=起(年月)→ 迄(年月或「至今」)+ 數值步進器;
 * 類別:每日時數(0.25 步階 0–24,sessionsPerWeek 固定 7);
 * 專精:每週次數(0–14)× 每次時數(0.25–8)。
 * 驗證(重疊/迄<起/日合計>24)由呼叫端以 domain 函式判定並顯示。
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MonthField } from './month-field';
import { Stepper } from '../ui/stepper';
import { Toggle } from '../ui/toggle';
import type { Baseline } from '../../domain/lifetime';
import { color, font, radius } from '../../theme';

interface Props {
  kind: 'category' | 'pursuit';
  /** 區段所屬 owner(驗證重疊以 owner 分組,新舊區段須一致) */
  ownerId: string;
  periods: Baseline[];
  onChange: (next: Baseline[]) => void;
  /** 新增區段時的預設起月 */
  newFrom: string;
  makeId: () => string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v * 4) / 4));

export function PeriodEditor({ kind, ownerId, periods, onChange, newFrom, makeId }: Props) {
  const { t } = useTranslation();

  const patch = (i: number, p: Partial<Baseline>) =>
    onChange(periods.map((b, j) => (j === i ? { ...b, ...p } : b)));

  const add = () => {
    onChange([
      ...periods,
      {
        id: makeId(),
        ownerKind: kind,
        ownerId,
        fromMonth: newFrom,
        toMonth: null,
        sessionsPerWeek: kind === 'category' ? 7 : 3,
        hoursPerSession: kind === 'category' ? 8 : 1,
      },
    ]);
  };

  return (
    <View style={styles.wrap}>
      {periods.map((b, i) => (
        <View key={b.id} style={styles.period}>
          <View style={styles.line}>
            <Text style={styles.label}>{t('lifetime.setup.from')}</Text>
            <MonthField
              label={t('lifetime.setup.from')}
              value={b.fromMonth}
              onChange={(m) => patch(i, { fromMonth: m })}
            />
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>{t('lifetime.setup.to')}</Text>
            {b.toMonth == null ? (
              <Text style={styles.untilNow}>{t('lifetime.setup.untilNow')}</Text>
            ) : (
              <MonthField
                label={t('lifetime.setup.to')}
                value={b.toMonth}
                onChange={(m) => patch(i, { toMonth: m })}
              />
            )}
            <View style={styles.spacer} />
            <Toggle
              accessibilityLabel={t('lifetime.setup.untilNow')}
              value={b.toMonth == null}
              onChange={(v) => patch(i, { toMonth: v ? null : b.fromMonth })}
            />
          </View>

          {kind === 'category' ? (
            <View style={styles.line}>
              <Text style={styles.label}>{t('lifetime.setup.perDay')}</Text>
              <Stepper
                value={`${b.hoursPerSession}h`}
                onDecrement={() => patch(i, { hoursPerSession: clamp(b.hoursPerSession - 0.25, 0, 24) })}
                onIncrement={() => patch(i, { hoursPerSession: clamp(b.hoursPerSession + 0.25, 0, 24) })}
              />
            </View>
          ) : (
            <View style={styles.line}>
              <View style={styles.col}>
                <Text style={styles.label}>{t('lifetime.pursuit.sessionsPerWeek')}</Text>
                <Stepper
                  value={`${b.sessionsPerWeek}×`}
                  onDecrement={() => patch(i, { sessionsPerWeek: Math.max(0, b.sessionsPerWeek - 1) })}
                  onIncrement={() => patch(i, { sessionsPerWeek: Math.min(14, b.sessionsPerWeek + 1) })}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>{t('lifetime.pursuit.hoursPerSession')}</Text>
                <Stepper
                  value={`${b.hoursPerSession}h`}
                  onDecrement={() => patch(i, { hoursPerSession: clamp(b.hoursPerSession - 0.25, 0.25, 8) })}
                  onIncrement={() => patch(i, { hoursPerSession: clamp(b.hoursPerSession + 0.25, 0.25, 8) })}
                />
              </View>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={() => onChange(periods.filter((_, j) => j !== i))}
            style={styles.remove}
          >
            <Text style={styles.removeText}>{t('lifetime.setup.removePeriod')}</Text>
          </Pressable>
        </View>
      ))}

      <Pressable accessibilityRole="button" onPress={add} style={styles.addBtn}>
        <Text style={styles.addText}>＋ {t('lifetime.setup.addPeriod')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  period: {
    borderWidth: 1,
    borderColor: color.divider,
    borderRadius: radius.row,
    padding: 10,
    gap: 8,
    backgroundColor: color.bg,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  col: { gap: 4 },
  label: { minWidth: 28, fontSize: 12, color: color.inkSecondary, fontFamily: font.rounded.medium },
  untilNow: { fontSize: 14, color: color.ink, fontFamily: font.rounded.semibold },
  spacer: { flex: 1 },
  remove: { alignSelf: 'flex-end', paddingVertical: 2 },
  removeText: { fontSize: 12, color: color.danger, fontFamily: font.rounded.medium },
  addBtn: {
    alignSelf: 'flex-start',
    backgroundColor: color.track,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  addText: { fontSize: 13, color: color.ink, fontFamily: font.rounded.semibold },
});
