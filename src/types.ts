export interface PassportSize {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  description: string;
}

export const PASSPORT_SIZES: PassportSize[] = [
  {
    id: 'us',
    name: 'USA / India (2x2 inch)',
    widthMm: 50.8,
    heightMm: 50.8,
    description: 'Standard 2x2 inches (51x51 mm)'
  },
  {
    id: 'uk-eu',
    name: 'UK / EU / Australia',
    widthMm: 35,
    heightMm: 45,
    description: 'Standard 35x45 mm'
  },
  {
    id: 'china',
    name: 'China',
    widthMm: 33,
    heightMm: 48,
    description: 'Standard 33x48 mm'
  },
  {
    id: 'japan',
    name: 'Japan',
    widthMm: 35,
    heightMm: 45,
    description: 'Standard 35x45 mm'
  },
  {
    id: 'canada',
    name: 'Canada',
    widthMm: 50,
    heightMm: 70,
    description: 'Standard 50x70 mm'
  },
  {
    id: 'custom',
    name: 'Custom Size',
    widthMm: 35,
    heightMm: 45,
    description: 'Define your own dimensions'
  }
];

export interface PrintSheet {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
}

export const PRINT_SHEETS: PrintSheet[] = [
  { id: '4x6', name: '4x6 inch (10x15 cm)', widthMm: 101.6, heightMm: 152.4 },
  { id: 'a4', name: 'A4 Paper', widthMm: 210, heightMm: 297 },
  { id: 'single', name: 'Single Photo', widthMm: 0, heightMm: 0 }
];

export interface BackgroundColor {
  id: string;
  name: string;
  value: string;
}

export const BACKGROUND_COLORS: BackgroundColor[] = [
  { id: 'none', name: 'Original', value: 'transparent' },
  { id: 'white', name: 'White', value: '#ffffff' },
  { id: 'off-white', name: 'Off-White', value: '#f8f9fa' },
  { id: 'blue', name: 'Blue', value: '#0047ab' },
  { id: 'light-blue', name: 'Light Blue', value: '#add8e6' },
  { id: 'grey', name: 'Light Grey', value: '#e9ecef' },
];
