import { pigmentFromHex, WHITE_GOUACHE, type Pigment } from './engine/spectral';

export interface PaletteEntry {
  name: string;
  /** Masstone: the colour at full strength on white paper. */
  hex: string;
  pigment: Pigment;
}

export type ThemeId = 'default' | 'spring' | 'autumn' | 'winter';

export interface PaletteTheme {
  id: ThemeId;
  label: string;
  entries: PaletteEntry[];
}

const entry = (name: string, hex: string): PaletteEntry => ({ name, hex, pigment: pigmentFromHex(hex) });
const white = (name: string, hex: string): PaletteEntry => ({ name, hex, pigment: WHITE_GOUACHE });

/** A small split-primary watercolour palette plus earths, neutrals and white gouache. */
export const PALETTE: PaletteEntry[] = [
  entry('Hansa Yellow', '#f6d409'),
  entry('New Gamboge', '#f0a202'),
  entry('Pyrrol Scarlet', '#e0301e'),
  entry('Quinacridone Rose', '#d0306a'),
  entry('Dioxazine Violet', '#4b2c7a'),
  entry('French Ultramarine', '#2338a8'),
  entry('Phthalo Blue', '#0e5a9c'),
  entry('Phthalo Green', '#0b6e5a'),
  entry('Sap Green', '#4f7d2a'),
  entry('Yellow Ochre', '#c8902e'),
  entry('Burnt Sienna', '#a0522d'),
  entry('Burnt Umber', '#5c3a21'),
  entry("Payne's Grey", '#3b4552'),
  entry('Lamp Black', '#1b1b1f'),
  white('White Gouache', '#f7f5ef'),
];

const SPRING: PaletteEntry[] = [
  entry('Buttercup', '#f3d56a'),
  entry('Warm Cream', '#f6e7a8'),
  entry('Cherry Blossom', '#f4a7bb'),
  entry('Petal Pink', '#e88aa8'),
  entry('Lavender', '#b9a0d4'),
  entry('Soft Lilac', '#c9b6e4'),
  entry('Sky Blue', '#7eb6d9'),
  entry('Soft Sky', '#a8d4ea'),
  entry('Fresh Leaf', '#7cbf5a'),
  entry('Botanical Green', '#4f9a4a'),
  entry('Meadow', '#8fbf6a'),
  entry('Fern', '#3d8a62'),
  entry('Willow', '#c5d9a8'),
  entry('Spring Umber', '#8a6a4a'),
  white('Cloud White', '#f7f5ef'),
];

const AUTUMN: PaletteEntry[] = [
  entry('Golden Amber', '#e0a83a'),
  entry('Yellow Ochre', '#c8902e'),
  entry('Harvest Gold', '#d4a24e'),
  entry('Rust', '#c45d1a'),
  entry('Crimson', '#a63c2a'),
  entry('Maple Red', '#b33a2a'),
  entry('Burnt Sienna', '#a0522d'),
  entry('Copper', '#c97b3a'),
  entry('Olive', '#6b7339'),
  entry('Forest Floor', '#556b2f'),
  entry('Warm Umber', '#6b4226'),
  entry('Chestnut', '#7a4e2d'),
  entry('Bark', '#5c3a21'),
  entry('Ink Brown', '#3e2723'),
  entry('Parchment', '#e8dcc4'),
];

const WINTER: PaletteEntry[] = [
  entry('Frost Blue', '#b0cde8'),
  entry('Ice', '#d4e4f7'),
  entry('Winter Sky', '#6699cc'),
  entry('Indigo', '#2c3d7a'),
  entry('Deep Indigo', '#1b2a5c'),
  entry('Pine Green', '#2f5d4a'),
  entry('Evergreen', '#3d6b58'),
  entry('Slate', '#708090'),
  entry('Silver Grey', '#a8b0b8'),
  entry('Pewter', '#8f9baa'),
  entry('Plum', '#6b3d5c'),
  entry('Deep Burgundy', '#6b2438'),
  entry('Winter Berry', '#5c3a4a'),
  entry('Midnight', '#1b3a5c'),
  white('Snow', '#f4f7fb'),
];

export const THEMES: PaletteTheme[] = [
  { id: 'default', label: 'Default', entries: PALETTE },
  { id: 'spring', label: 'Spring', entries: SPRING },
  { id: 'autumn', label: 'Autumn', entries: AUTUMN },
  { id: 'winter', label: 'Winter', entries: WINTER },
];

export const THEME_IDS: ThemeId[] = THEMES.map(t => t.id);

export const isThemeId = (v: unknown): v is ThemeId => THEME_IDS.includes(v as ThemeId);

export const themeById = (id: ThemeId): PaletteTheme => THEMES.find(t => t.id === id) ?? THEMES[0];

export const customEntry = (hex: string): PaletteEntry => entry('Custom', hex);

/** Find a named pigment by hex in the given palette, then in every theme. */
export function findPaletteEntry(hex: string, palette: PaletteEntry[] = PALETTE): PaletteEntry | undefined {
  const n = hex.toLowerCase();
  return palette.find(e => e.hex.toLowerCase() === n)
    ?? THEMES.flatMap(t => t.entries).find(e => e.hex.toLowerCase() === n);
}
