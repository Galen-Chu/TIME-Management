/**
 * 年月輸入(DESIGN-ADDENDUM §D4/§D5):年=4 位數字輸入框、月=步進器(1–12 環繞)。
 * 不引入日期選擇器依賴;只在年份為合法 4 位數時回報變更(值格式 'YYYY-MM')。
 */
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Stepper } from '../ui/stepper';
import { color, font, radius } from '../../theme';

interface Props {
  value: string; // 'YYYY-MM'
  onChange: (m: string) => void;
  /** 無障礙標籤前綴(如「起」「出生年月」) */
  label: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function MonthField({ value, onChange, label }: Props) {
  const { t } = useTranslation();
  const [year, setYear] = useState(value.slice(0, 4));
  const month = Number(value.slice(5, 7)) || 1;

  useEffect(() => setYear(value.slice(0, 4)), [value]);

  const commitYear = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 4);
    setYear(digits);
    if (digits.length === 4) onChange(`${digits}-${pad2(month)}`);
  };

  const shiftMonth = (d: number) => {
    const next = ((month - 1 + d + 12) % 12) + 1;
    onChange(`${year.length === 4 ? year : value.slice(0, 4)}-${pad2(next)}`);
  };

  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel={`${label} · ${t('lifetime.setup.year')}`}
        value={year}
        onChangeText={commitYear}
        keyboardType="number-pad"
        maxLength={4}
        style={styles.year}
      />
      <Stepper
        value={pad2(month)}
        onDecrement={() => shiftMonth(-1)}
        onIncrement={() => shiftMonth(1)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  year: {
    width: 68,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: color.divider,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 15,
    fontFamily: font.latin.medium,
    color: color.ink,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
