export interface SeasoningItem {
  id: string;
  name: string;
  description: string;
  forNoodles: string;
  imageSrc: string;
  left: string;
  top: string;
  widthPercent: number;
  rotateDeg: number;
  overlayStyle:
    | 'chili-oil'
    | 'rempah'
    | 'garlic-oil'
    | 'kecap'
    | 'chili-flakes'
    | 'sesame';
}

export function getSeasoningImageUrl(name = ''): string {
  const key = name.toLowerCase();
  if (key.includes('chili oil') || key.includes('minyak cabai')) {
    return '/cutouts/bumbu-chili-oil.png';
  }
  if (
    key.includes('bubuk cabai') ||
    key.includes('cabai') ||
    key.includes('boncabe') ||
    key.includes('lada') && key.includes('cabai')
  ) {
    return '/cutouts/bumbu-bubuk-cabai.png';
  }
  if (key.includes('kecap') || key.includes('saos') || key.includes('saus')) {
    return '/cutouts/bumbu-kecap-manis.png';
  }
  if (key.includes('wijen') || key.includes('sesame') || key.includes('truffle')) {
    return '/cutouts/bumbu-minyak-wijen.png';
  }
  if (key.includes('bawang') || key.includes('minyak') || key.includes('garlic')) {
    return '/cutouts/bumbu-minyak-bawang.png';
  }
  return '/cutouts/bumbu-rempah.png';
}

export const DEFAULT_SEASONINGS: SeasoningItem[] = [
  {
    id: 'chili-oil-signature',
    name: 'Chili Oil Signature',
    description: 'Minyak cabai sangrai dengan serpihan cabai & biji cabai asli.',
    forNoodles: 'Kwetiau & Jebew',
    imageSrc: '/cutouts/bumbu-chili-oil.png',
    left: '51%',
    top: '52%',
    widthPercent: 48,
    rotateDeg: -8,
    overlayStyle: 'chili-oil',
  },
  {
    id: 'bumbu-rempah-bangladesh',
    name: 'Bumbu Rempah Bangladesh',
    description: 'Pasta rempah kari pekat hangat khas Mie Bangladesh.',
    forNoodles: 'Mie Bangladesh',
    imageSrc: '/cutouts/bumbu-rempah.png',
    left: '48%',
    top: '50%',
    widthPercent: 42,
    rotateDeg: 10,
    overlayStyle: 'rempah',
  },
  {
    id: 'minyak-bawang-gurih',
    name: 'Minyak Bawang Putih',
    description: 'Minyak keemasan dengan cincangan bawang putih goreng gurih.',
    forNoodles: 'Semua Varian Mie',
    imageSrc: '/cutouts/bumbu-minyak-bawang.png',
    left: '47%',
    top: '53%',
    widthPercent: 44,
    rotateDeg: 16,
    overlayStyle: 'garlic-oil',
  },
  {
    id: 'kecap-manis-karamel',
    name: 'Kecap Manis Pedas',
    description: 'Siraman kecap manis karamel kental penyeimbang rasa.',
    forNoodles: 'Bangladesh & Kwetiau',
    imageSrc: '/cutouts/bumbu-kecap-manis.png',
    left: '53%',
    top: '54%',
    widthPercent: 40,
    rotateDeg: -14,
    overlayStyle: 'kecap',
  },
  {
    id: 'bubuk-cabai-sangrai',
    name: 'Bubuk Cabai Sangrai',
    description: 'Taburan serpihan cabai kasar sangrai untuk pedas ekstra.',
    forNoodles: 'Semua Varian Mie',
    imageSrc: '/cutouts/bumbu-bubuk-cabai.png',
    left: '49%',
    top: '48%',
    widthPercent: 40,
    rotateDeg: 6,
    overlayStyle: 'chili-flakes',
  },
  {
    id: 'minyak-wijen-panggang',
    name: 'Minyak Wijen & Lada',
    description: 'Minyak wijen panggang dengan taburan wijen & lada hitam.',
    forNoodles: 'Jebew & Kwetiau',
    imageSrc: '/cutouts/bumbu-minyak-wijen.png',
    left: '52%',
    top: '49%',
    widthPercent: 43,
    rotateDeg: -12,
    overlayStyle: 'sesame',
  },
];
