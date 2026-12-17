/**
 * 統計分頁「一生」分段(DESIGN-ADDENDUM §D2):人生週格、一生時間帳、專精項目、資料說明。
 * 未設定出生年月 → 空狀態+「開始設定」。數字全由 domain buildLifetimeView 計算(NFR-5)。
 * 事件變動(weekEvents 參照改變)時重新載入,確保剛確認的紀錄立即反映。
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { LifeGrid } from './life-grid';
import { PursuitCard } from './pursuit-card';
import { PursuitFormSheet } from './pursuit-form-sheet';
import { Card } from '../ui/card';
import { EmptyState } from '../ui/empty-state';
import { categoryLabelKey } from '../../domain/categories';
import { buildLifetimeView, type Pursuit } from '../../domain/lifetime';
import { formatNumber, formatPercent } from '../../i18n/format';
import { currentLanguage, useSettings } from '../../state/settings';
import { useLifetimeStore } from '../../state/lifetimeStore';
import { useTodayStore } from '../../state/todayStore';
import { categoryColor, categoryFaded, color, font, radius } from '../../theme';

export function LifetimeSection() {
  const { t } = useTranslation();
  const router = useRouter();
  const settings = useSettings((s) => s.settings);
  const lang = currentLanguage(settings);
  const today = useTodayStore((s) => s.date);
  const weekEvents = useTodayStore((s) => s.weekEvents);
  const load = useLifetimeStore((s) => s.load);
  const recorded = useLifetimeStore((s) => s.recorded);
  const baselines = useLifetimeStore((s) => s.baselines);
  const pursuits = useLifetimeStore((s) => s.pursuits);
  const dailyByPursuit = useLifetimeStore((s) => s.dailyByPursuit);
  const [editing, setEditing] = useState<Pursuit | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void load(today);
  }, [load, today, weekEvents]);

  const birthMonth = settings.birthMonth ?? null;
  const view = useMemo(
    () =>
      birthMonth
        ? buildLifetimeView({
            birthMonth,
            horizonYears: settings.lifeHorizon ?? 90,
            today,
            recorded,
            baselines,
            pursuits,
            dailyByPursuit,
          })
        : null,
    [birthMonth, settings.lifeHorizon, today, recorded, baselines, pursuits, dailyByPursuit]
  );

  if (!view) {
    return (
      <Card>
        <EmptyState
          title={t('lifetime.empty.title')}
          body={t('lifetime.empty.body')}
          ctaLabel={t('lifetime.empty.cta')}
          onCta={() => router.push('/lifetime')}
        />
      </Card>
    );
  }

  const { ledger, grid } = view;
  const maxTotal = ledger.rows[0]?.total ?? 1;

  return (
    <View style={styles.wrap}>
      {/* 卡 1:人生週格 */}
      <Card style={styles.card}>
        <Text style={styles.cardTitle}>{t('lifetime.grid.title')}</Text>
        <Text style={styles.sub}>
          {t('lifetime.grid.sub', { weeks: formatNumber(grid.weeksLived, lang), age: grid.ageYears })}
        </Text>
        <LifeGrid grid={grid} />
      </Card>

      {/* 卡 2:一生時間帳 */}
      <Card style={styles.card}>
        <Text style={styles.cardTitle}>{t('lifetime.ledger.title')}</Text>
        <Text style={styles.sub}>{t('lifetime.ledger.sub')}</Text>
        {ledger.rows.length === 0 ? (
          <Text style={styles.empty}>{t('lifetime.ledger.empty')}</Text>
        ) : (
          ledger.rows.map((r) => (
            <View key={r.key} style={styles.ledgerRow}>
              <View style={styles.ledgerHead}>
                <View style={[styles.dot, { backgroundColor: categoryColor(r.key) }]} />
                <Text style={styles.ledgerLabel}>{t(categoryLabelKey(r.key))}</Text>
                <Text style={styles.ledgerYears}>
                  {t('lifetime.ledger.years', { years: formatNumber(r.years, lang, 1) })}
                </Text>
                <Text style={styles.ledgerShare}>{t('lifetime.ledger.share', { p: formatPercent(r.shareOfLife) })}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={{ width: `${(r.recorded / maxTotal) * 100}%`, backgroundColor: categoryColor(r.key) }} />
                <View style={{ width: `${(r.estimated / maxTotal) * 100}%`, backgroundColor: categoryFaded(r.key) }} />
              </View>
            </View>
          ))
        )}
        {ledger.rows.length > 0 ? (
          <Text style={styles.footnote}>
            {t('lifetime.ledger.estimatedShare', { p: formatPercent(ledger.estimatedShare) })}
          </Text>
        ) : null}
      </Card>

      {/* 卡 3:專精項目 */}
      <Text style={styles.sectionTitle}>{t('lifetime.pursuit.title')}</Text>
      {view.pursuits.length === 0 ? (
        <Card>
          <Text style={styles.empty}>{t('lifetime.pursuit.empty')}</Text>
        </Card>
      ) : (
        view.pursuits.map(({ pursuit, stats }) => (
          <PursuitCard key={pursuit.id} pursuit={pursuit} stats={stats} lang={lang} onEdit={() => setEditing(pursuit)} />
        ))
      )}
      <Pressable accessibilityRole="button" onPress={() => setCreating(true)} style={styles.pill}>
        <Text style={styles.pillText}>＋ {t('lifetime.pursuit.add')}</Text>
      </Pressable>

      {/* 卡 4:資料說明 */}
      <Card style={styles.card}>
        <Text style={styles.note}>{t('lifetime.legend.note')}</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/lifetime')} hitSlop={6}>
          <Text style={styles.link}>{t('lifetime.adjustParams')} ›</Text>
        </Pressable>
      </Card>

      <PursuitFormSheet
        pursuit={editing}
        creating={creating}
        onClose={() => {
          setEditing(null);
          setCreating(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  card: { gap: 10 },
  cardTitle: { fontSize: 15, fontFamily: font.rounded.semibold, color: color.ink },
  sub: { fontSize: 12, color: color.inkSecondary, fontFamily: font.rounded.medium, marginTop: -6 },
  sectionTitle: { fontSize: 15, fontFamily: font.rounded.semibold, color: color.ink, marginTop: 4 },
  empty: { fontSize: 13, color: color.inkMuted, fontFamily: font.rounded.medium },
  ledgerRow: { gap: 5 },
  ledgerHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  ledgerLabel: { flex: 1, fontSize: 13, color: color.ink, fontFamily: font.rounded.medium },
  ledgerYears: { fontSize: 13, color: color.ink, fontFamily: font.rounded.semibold, fontVariant: ['tabular-nums'] },
  ledgerShare: { width: 76, textAlign: 'right', fontSize: 12, color: color.inkSecondary, fontVariant: ['tabular-nums'] },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: color.trackSoft, overflow: 'hidden', flexDirection: 'row' },
  footnote: { fontSize: 12, color: color.inkMuted, fontFamily: font.rounded.medium },
  pill: { alignSelf: 'flex-start', backgroundColor: color.track, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 16 },
  pillText: { fontSize: 13, color: color.ink, fontFamily: font.rounded.semibold },
  note: { fontSize: 13, color: color.inkSecondary, fontFamily: font.rounded.medium },
  link: { fontSize: 13, color: color.accent, fontFamily: font.rounded.semibold },
});
