import React from 'react';
import Svg, { Rect } from 'react-native-svg';

/** The pixel heart from the app icon: dark outline, red fill, darker shade and a white glint. */
const GRID = ['..OO.OO..', '.OFFOFFO.', 'OFWFFFFFO', 'OFWFFFFSO', '.OFFFFSO.', '..OFSSO..', '...OSO...', '....O....'];
const C: Record<string, string> = { O: '#24323A', F: '#F2495F', W: '#FFFFFF', S: '#C9254A' };

export function PixelHeart({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 8) / 9} viewBox="0 0 9 8">
      {GRID.flatMap((row, y) => [...row].map((c, x) => (c === '.' ? null : <Rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={C[c]} />)))}
    </Svg>
  );
}
