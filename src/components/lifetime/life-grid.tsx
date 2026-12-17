/**
 * 人生週格(DESIGN-ADDENDUM §D2-1):一列=一歲、每列 52 格;每 10 年多留一道間隔便於讀年齡。
 * 效能:同一狀態的數千格合併成「一條 SVG Path」(4 條 Path 取代 4,680 個元件)。
 * 地雷:react-native-svg web 端不可用 transform/origin prop——座標一律直接計算。
 */
import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { GRID_COLUMNS, type LifeGrid as Grid, type WeekState } from '../../domain/lifetime';
import { color, font } from '../../theme';

export const GRID_GAP = 1;
export const DECADE_GAP = 3;

/** 週格狀態色(§D2:已記錄實底、估算淡底、未來 track、本週 ink——accent 與 success 同色,改 ink 以區分) */
export const WEEK_FILL: Record<WeekState, string> = {
  recorded: color.success,
  estimated: color.successLight,
  future: color.track,
  current: color.ink,
};

/** 純幾何:各狀態的 Path d 字串與總高度 */
export function buildGridPaths(cells: readonly WeekState[], width: number): {
  d: Record<WeekState, string>;
  height: number;
  cell: number;
} {
  const cell = Math.max(1, (width - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);
  const parts: Record<WeekState, string[]> = { recorded: [], estimated: [], future: [], current: [] };
  const rows = Math.ceil(cells.length / GRID_COLUMNS);
  const rowY = (r: number) => r * (cell + GRID_GAP) + Math.floor(r / 10) * DECADE_GAP;
  const s = cell.toFixed(2);
  cells.forEach((state, i) => {
    const r = Math.floor(i / GRID_COLUMNS);
    const c = i % GRID_COLUMNS;
    const x = (c * (cell + GRID_GAP)).toFixed(2);
    const y = rowY(r).toFixed(2);
    parts[state].push(`M${x} ${y}h${s}v${s}h-${s}z`);
  });
  return {
    d: {
      recorded: parts.recorded.join(''),
      estimated: parts.estimated.join(''),
      future: parts.future.join(''),
      current: parts.current.join(''),
    },
    height: rows > 0 ? rowY(rows - 1) + cell : 0,
    cell,
  };
}

const ORDER: WeekState[] = ['future', 'estimated', 'recorded', 'current'];

export function LifeGrid({ grid }: { grid: Grid }) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width));
  const geo = width > 0 ? buildGridPaths(grid.cells, width) : null;

  return (
    <View>
      <View
        onLayout={onLayout}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('lifetime.grid.a11y', { rows: grid.rows, weeks: grid.weeksLived })}
      >
        {geo ? (
          <Svg width={width} height={geo.height}>
            {ORDER.map((k) => (geo.d[k] ? <Path key={k} d={geo.d[k]} fill={WEEK_FILL[k]} /> : null))}
          </Svg>
        ) : (
          <View style={{ height: 1 }} />
        )}
      </View>
      <View style={styles.legend}>
        {(['recorded', 'estimated', 'current', 'future'] as WeekState[]).map((k) => (
          <View key={k} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: WEEK_FILL[k] }]} />
            <Text style={styles.legendText}>{t(`lifetime.legend.${k}`)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 9, height: 9, borderRadius: 2 },
  legendText: { fontSize: 11, color: color.inkSecondary, fontFamily: font.rounded.medium },
});
