/**
 * 專精項目卡(DESIGN-ADDENDUM §D2-3):累積時數/目標、雙段進度條(已記錄實底+估算淡底)、
 * 里程碑膠囊、年資/持續度/預估達標三指標、「時數不等於專業」說明。
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card } from '../ui/card';
import type { Pursuit, PursuitStats } from '../../domain/lifetime';
import type { Language } from '../../i18n';
import { formatNumber, formatPercent } from '../../i18n/format';
import { categoryColor, categoryFaded, color, font, radius } from '../../theme';

interface Props {
  pursuit: Pursuit;
  stats: PursuitStats;
  lang: Language;
  onEdit: () => void;
}

export function PursuitCard({ pursuit, stats, lang, onEdit }: Props) {
  const { t } = useTranslation();
  const c = categoryColor(pursuit.category);
  const target = pursuit.targetHours;
  const recW = Math.min(1, stats.recorded / target);
  const totW = Math.min(1, stats.total / target);

  const eta = stats.reached
    ? t('lifetime.pursuit.reached')
    : stats.etaYear != null
      ? t('lifetime.pursuit.etaValue', { year: stats.etaYear })
      : t('lifetime.pursuit.noEta');

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <View style={[styles.dot, { backgroundColor: c }]} />
        <Text style={styles.name} numberOfLines={1}>
          {pursuit.name}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('lifetime.pursuit.edit')} · ${pursuit.name}`}
          onPress={onEdit}
          hitSlop={8}
          style={styles.editBtn}
        >
          <Text style={styles.editText}>✎</Text>
        </Pressable>
      </View>

      <View style={styles.amountRow}>
        <Text style={styles.big}>{t('lifetime.pursuit.hours', { hours: formatNumber(stats.total, lang) })}</Text>
        <Text style={styles.ofTarget}>{t('lifetime.pursuit.ofTarget', { target: formatNumber(target, lang) })}</Text>
      </View>

      <View style={styles.progressRow}>
        <View style={styles.track}>
          <View style={[styles.seg, { width: `${recW * 100}%`, backgroundColor: c }]} />
          <View style={[styles.seg, { width: `${(totW - recW) * 100}%`, backgroundColor: categoryFaded(pursuit.category) }]} />
        </View>
        <Text style={styles.pct}>{formatPercent(stats.progress)}</Text>
      </View>

      <View style={styles.milestones}>
        {stats.milestones.map((m) => (
          <View
            key={m.value}
            style={[styles.chip, m.reached ? { backgroundColor: c } : { backgroundColor: color.track }]}
            accessibilityLabel={
              m.reached ? `${formatNumber(m.value, lang)} · ${t('lifetime.pursuit.reached')}` : formatNumber(m.value, lang)
            }
          >
            <Text style={[styles.chipText, { color: m.reached ? '#FFFFFF' : color.inkMuted }]}>
              {formatNumber(m.value, lang)}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.metrics}>
        <Metric label={t('lifetime.pursuit.tenure')} value={t('lifetime.pursuit.tenureValue', { years: formatNumber(stats.tenureYears, lang, 1) })} />
        <Metric label={t('lifetime.pursuit.consistency')} value={formatPercent(stats.consistency)} />
        <Metric label={t('lifetime.pursuit.eta')} value={eta} />
      </View>

      <Text style={styles.disclaimer}>{t('lifetime.pursuit.disclaimer')}</Text>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  name: { flex: 1, fontSize: 15, fontFamily: font.rounded.semibold, color: color.ink },
  editBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.track, alignItems: 'center', justifyContent: 'center' },
  editText: { fontSize: 14, color: color.inkSecondary },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  big: { fontSize: 24, fontFamily: font.rounded.bold, color: color.ink, fontVariant: ['tabular-nums'] },
  ofTarget: { fontSize: 13, color: color.inkSecondary, fontFamily: font.rounded.medium, fontVariant: ['tabular-nums'] },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: color.trackSoft, overflow: 'hidden', flexDirection: 'row' },
  seg: { height: 10 },
  pct: { width: 44, textAlign: 'right', fontSize: 12, color: color.inkSecondary, fontVariant: ['tabular-nums'] },
  milestones: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: { borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10 },
  chipText: { fontSize: 11, fontFamily: font.latin.semibold, fontVariant: ['tabular-nums'] },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, backgroundColor: color.bg, borderRadius: radius.row, padding: 8, gap: 2 },
  metricLabel: { fontSize: 11, color: color.inkMuted, fontFamily: font.rounded.medium },
  metricValue: { fontSize: 13, color: color.ink, fontFamily: font.rounded.semibold },
  disclaimer: { fontSize: 12, color: color.inkMuted, fontFamily: font.rounded.medium, lineHeight: 18 },
});
