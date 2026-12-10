import React, { createContext, useContext, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

/**
 * The space the app really has on screen, measured from the app's root view.
 *
 * Use this instead of useWindowDimensions for layout. Some phones (foldables like the iPhone Duo, side
 * safe areas in landscape) report a window wider than the app is shown in, which made screens built from
 * the window size spill off the edges. Before the first measurement it falls back to the window size.
 */
type Size = { width: number; height: number; fontScale: number; scale: number };
const Ctx = createContext<{ width: number; height: number } | null>(null);

export function ScreenSizeProvider({ children }: { children: React.ReactNode }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      style={{ flex: 1 }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        const w = Math.round(width);
        const h = Math.round(height);
        if (w && h && (!size || Math.abs(size.width - w) > 1 || Math.abs(size.height - h) > 1)) setSize({ width: w, height: h });
      }}
    >
      <Ctx.Provider value={size}>{children}</Ctx.Provider>
    </View>
  );
}

export function useScreenSize(): Size {
  const win = useWindowDimensions();
  const m = useContext(Ctx);
  return { width: m ? Math.min(m.width, win.width) : win.width, height: m ? Math.min(m.height, win.height) : win.height, fontScale: win.fontScale, scale: win.scale };
}
