// Drinkpicks design tokens. Exact values from the build brief, section 5.
export const colors = {
  ink: '#140D0F',
  deepInk: '#0D0809',
  surface: '#1E1416',
  raised: '#2C1E21',
  line: '#3A282C',
  burgundy: '#8C2A36',
  oxblood: '#6B1A26',
  oxbloodDark: '#4A1A22',
  brass: '#C5A26B',
  champagne: '#E2CDA4',
  cream: '#F3EADF',
  mist: '#BCADA3',
  dust: '#8E7E77',
  wineRose: '#D98F97',
  sage: '#A9BBA5',
  // Accent (Glen, Dec 15: Vetreria emerald). Main actions only, about a tenth of a screen.
  // Text on it is ink: 7:1 contrast. Cream on emerald fails WCAG.
  emerald: '#23B781',
  onEmerald: '#140D0F',
  tabBar: '#100A0B',
  tabBarBorder: '#2A1D20',
  selectedChipText: '#1C1012',
  chipText: '#E6D9CC',
  // Prototype extras
  heroSub: '#CDBDB1',
  iconTile: '#26181B',
  backWall: '#0F090A',
  shelfTop: '#55202A',
  shelfBottom: '#2A1216',
  shelfHighlight: 'rgba(243,234,223,0.12)',
  wallLight: 'rgba(150,44,58,0.26)',
} as const;

export type ColorToken = keyof typeof colors;

export const radius = { card: 16, input: 12, pill: 26, chip: 999, tile: 12 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
export const hit = { min: 44 } as const;

// Level thresholds. "low" is below 25% (liquid line turns wineRose).
export const LOW_LEVEL = 0.25;
