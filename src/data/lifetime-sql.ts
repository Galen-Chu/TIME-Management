/**
 * 一生儀表板 SQL 聚合(FR-LIFE;NFR-3:彙總在 SQLite 端完成,不全量載入事件)。
 * 純字串建構,與 expo-sqlite 解耦——Jest 以 node:sqlite 實跑驗證口徑與 domain 一致。
 *
 * 時長口徑同 domain/events.ts durationOf:跨午夜 = 24 - start + end;0.25 步階。
 * `end` 為 SQL 關鍵字,運算式中一律加引號。
 */

/** 單筆事件時長(小時)運算式 */
export const DURATION_SQL =
  'ROUND((CASE WHEN "end" >= start THEN "end" - start ELSE 24 - start + "end" END) * 4) / 4.0';

/** 已記錄日(有任一已確認事件;升序) */
export const LOGGED_DATES_SQL =
  'SELECT DISTINCT date FROM events WHERE predicted = 0 AND date <= ? ORDER BY date';

/** 各類別已確認累積時數 */
export const SUM_BY_CATEGORY_SQL =
  `SELECT category, SUM(${DURATION_SQL}) AS hours FROM events ` +
  'WHERE predicted = 0 AND date <= ? GROUP BY category';

/**
 * 專精命中逐日時數:類別相同且 label 含任一關鍵字(instr,不用 LIKE 免跳脫萬用字元)。
 * keywords 須已小寫(parseKeywords);SQLite lower() 僅轉 ASCII,中文不受影響。
 */
export function dailyMatchingSql(keywordCount: number): string {
  const kw =
    keywordCount > 0
      ? ` AND (${Array.from({ length: keywordCount }, () => 'instr(lower(label), ?) > 0').join(' OR ')})`
      : '';
  return (
    `SELECT date, SUM(${DURATION_SQL}) AS hours FROM events ` +
    `WHERE predicted = 0 AND date <= ? AND category = ?${kw} ` +
    'GROUP BY date ORDER BY date'
  );
}
