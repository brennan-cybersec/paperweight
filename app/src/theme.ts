// Step 4: the app's look, from my Mobbin "Sports card app" collection:
// white background, light gray rounded tiles, black selected chips and main buttons, bold type.
// Red is the one accent (Scan button, rookie badges); everything else stays black, white and gray.
import { StyleSheet } from 'react-native';

export const color = {
  bg: '#FFFFFF',
  tile: '#F2F2F2',        // gray tiles, chips, search field
  tilePressed: '#E6E6E6',
  placeholder: '#E2E2E2', // card picture still loading
  line: '#E8E8E8',        // hairlines between rows
  border: '#DADADA',      // search field outline
  text: '#111111',
  textSecondary: '#6B6B6B',
  textMuted: '#9A9A9A',
  ink: '#111111',         // selected chip, main button
  onInk: '#FFFFFF',
  accent: '#C8102E',      // classic card red
  onAccent: '#FFFFFF',
  danger: '#C8102E',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

// Apple's own font (SF Pro), heavy for titles like Whatnot's.
export const type = StyleSheet.create({
  largeTitle: { fontSize: 32, fontWeight: '800', color: color.text, letterSpacing: -0.5 },
  title: { fontSize: 22, fontWeight: '800', color: color.text, letterSpacing: -0.3 },
  section: { fontSize: 19, fontWeight: '700', color: color.text },
  headline: { fontSize: 16, fontWeight: '600', color: color.text },
  body: { fontSize: 16, color: color.text },
  callout: { fontSize: 15, color: color.textSecondary },
  caption: { fontSize: 13, color: color.textSecondary },
  tiny: { fontSize: 11, fontWeight: '700', color: color.textSecondary },
});

// a trading card is 2.5 x 3.5 inches
export const CARD_RATIO = 2.5 / 3.5;
