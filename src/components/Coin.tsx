import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from './ScaledText';
import { shortNumber } from '../lib/shortNumber';

const COIN = require('../../assets/items/coin.png');

/** The game's gold coin (cut from the coin pile art). */
export default function Coin({ size = 18 }: { size?: number }) {
  return <Image source={COIN} style={{ width: size * 1.08, height: size * 1.08 }} resizeMode="contain" accessibilityElementsHidden importantForAccessibility="no" />;
}

/** Prices show short from 1,000 up: 1.5K, 4K, 1.2M. */
const short = (c: React.ReactNode) => (typeof c === 'number' ? shortNumber(c) : typeof c === 'string' && /^\d{1,3}(,\d{3})+$|^\d+$/.test(c) ? shortNumber(Number(c.replace(/,/g, ''))) : c);

/** A coin and an amount side by side, e.g. a price tag. */
export function CoinText({ children, style, size = 15 }: { children: React.ReactNode; style?: StyleProp<TextStyle>; size?: number }) {
  return (
    <View style={styles.row}>
      <Coin size={size} />
      <Text style={style}>{short(children)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 4 } });
