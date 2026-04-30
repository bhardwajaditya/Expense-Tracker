export const colors = {
  bg: '#f5f5f7',
  card: '#ffffff',
  cardBorder: '#e5e5ea',
  text: '#1c1c1e',
  textSecondary: '#6e6e73',
  textTertiary: '#a0a0a5',
  accent: '#0f6e6c',
  accentLight: '#e0f0ef',
  debit: '#c0392b',
  credit: '#27ae60',
  divider: '#d1d1d6',
} as const;

export const spacing = {
  xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32,
} as const;

export const radius = {
  sm: 6, md: 10, lg: 14,
} as const;

export const typography = {
  h1: { fontSize: 32, fontWeight: '700' as const },
  h2: { fontSize: 22, fontWeight: '700' as const },
  h3: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  caption: { fontSize: 12, fontWeight: '500' as const, color: colors.textSecondary },
};
