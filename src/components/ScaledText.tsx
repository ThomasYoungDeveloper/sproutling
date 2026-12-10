import React from 'react';
import { Text as RNText } from 'react-native';

/**
 * Text follows the phone's text size, up to 1.4×. Past that (the biggest Accessibility sizes) layouts
 * like pop-ups and buttons stop fitting on screen, so the app tops out there. Pop-ups also scroll (FitSheet).
 *
 * One-line text (names, titles, chips) shrinks to fit its space before it ever gets cut off with "…",
 * down to 65% of its size, so long names fit on narrow phones and with big coin counts.
 * Pass adjustsFontSizeToFit={false} to keep a fixed size.
 */
export const MAX_FONT_SCALE = 1.4;
export const MIN_FIT_SCALE = 0.65;

export function Text(props: React.ComponentProps<typeof RNText>) {
  const oneLine = props.numberOfLines === 1;
  return (
    <RNText
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...(oneLine ? { adjustsFontSizeToFit: true, minimumFontScale: MIN_FIT_SCALE } : null)}
      {...props}
    />
  );
}
