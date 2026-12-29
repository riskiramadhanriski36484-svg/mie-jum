import { getProcedural3DToppingImage } from '../utils/topping3dGenerator';

export interface NoodleRecipeVisual {
  plainNoodleSrc: string;
  finalDishSrc: string;
  signatureToppingSlugs: string[];
  bowlCropScaleClass: string;
}

export interface ToppingPlacement {
  imageSrc: string;
  left: string;
  top: string;
  widthPercent: number;
  rotateDeg: number;
  zIndex: number;
  opacity?: number;
  maskImage?: string;
  nestShadow?: boolean;
  blendFilter?: string;
}

export function getNoodleRecipeVisual(
  slug = '',
  name = '',
): NoodleRecipeVisual {
  const key = `${slug} ${name}`.toLowerCase();

  if (key.includes('jebew') || key.includes('mentai')) {
    return {
      plainNoodleSrc: '/cutouts/mie-jebew-polos.png',
      finalDishSrc: encodeURI('/mie jebew mentaii.jpeg'),
      signatureToppingSlugs: [
        'saus-mentai',
        'ayam-chicken',
        'pangsit-goreng',
        'daun-bawang',
        'bawang-goreng',
      ],
      bowlCropScaleClass: 'scale-[1.04] object-[50%_49%]',
    };
  }

  if (key.includes('bangladesh')) {
    return {
      plainNoodleSrc: '/cutouts/mie-bangladesh-polos.png',
      finalDishSrc: encodeURI('/mie bangladesh.jpeg'),
      signatureToppingSlugs: [
        'telur-setengah-mateng',
        'ayam-tabur',
        'pangsit-goreng',
        'daun-bawang',
        'bawang-goreng',
      ],
      bowlCropScaleClass: 'scale-[1.11] object-[51%_51%]',
    };
  }

  return {
    plainNoodleSrc: '/cutouts/kwetiau-polos.png',
    finalDishSrc: encodeURI('/mie kwetiau chilioil.jpeg'),
    signatureToppingSlugs: [
      'ayam-chicken',
      'pangsit-goreng',
      'daun-bawang',
      'bawang-goreng',
    ],
    bowlCropScaleClass: 'scale-[1.16] object-[50%_50%]',
  };
}

const FALLBACK_SLOTS: Array<{
  left: string;
  top: string;
  rotateDeg: number;
}> = [
  { left: '34%', top: '62%', rotateDeg: -10 },
  { left: '66%', top: '60%', rotateDeg: 12 },
  { left: '50%', top: '34%', rotateDeg: -4 },
  { left: '40%', top: '44%', rotateDeg: 8 },
  { left: '60%', top: '44%', rotateDeg: -8 },
];

function clampPercent(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

export function getToppingImageUrl(slug = '', name = ''): string | null {
  const key = `${slug} ${name}`.toLowerCase();
  if (key.includes('mentai')) return '/cutouts/saus-mentai.png';
  if (key.includes('pangsit')) return '/cutouts/pangsit-topdown.png';
  if (key.includes('telur')) return '/cutouts/telur-topdown.png';
  if (key.includes('bawang goreng')) return '/cutouts/bawang-goreng-topdown.png';
  if (key.includes('daun bawang')) return '/cutouts/daun-bawang-topdown.png';
  if (key.includes('tabur')) return '/cutouts/ayam-tabur-topdown.png';
  if (
    key.includes('ayam') ||
    key.includes('chicken') ||
    key.includes('chiken')
  ) {
    return '/cutouts/ayam-chicken.png';
  }
  return null;
}

const MASK_MINCED =
  'radial-gradient(circle at 50% 50%, black 66%, rgba(0,0,0,0.82) 86%, transparent 100%)';
const MASK_SAUCE =
  'radial-gradient(ellipse 48% 46% at 50% 50%, black 66%, rgba(0,0,0,0.82) 86%, transparent 99%)';

const WARM_FOOD_FILTER =
  'brightness(0.95) contrast(1.06) saturate(1.08) sepia(0.06)';
const WARM_GARNISH_FILTER =
  'brightness(0.94) contrast(1.08) saturate(1.1) sepia(0.06)';

export function getToppingPlacement(
  slug = '',
  name = '',
  fallbackIndex = 0,
  noodleSlug = '',
  posX = 0,
  posZ = 0,
  duplicateRank = 0,
): ToppingPlacement | null {
  const cutoutSrc = getToppingImageUrl(slug, name);
  const imageSrc = cutoutSrc ?? getProcedural3DToppingImage(name, slug);
  if (!imageSrc) return null;

  const key = `${slug} ${name}`.toLowerCase();
  const noodleKey = noodleSlug.toLowerCase();
  const isBangladesh = noodleKey.includes('bangladesh');
  const isJebew = noodleKey.includes('jebew') || noodleKey.includes('mentai');
  const isKwetiau =
    noodleKey.includes('kwetiau') || noodleKey.includes('chilioil');

  const rawPlacement = (() => {
    if (key.includes('mentai')) {
      return {
        imageSrc,
        left: isJebew ? '47%' : '50%',
        top: isJebew ? '55%' : '54%',
        widthPercent: isJebew ? 55 : 48,
        rotateDeg: -3,
        zIndex: 12,
        opacity: 0.96,
        maskImage: MASK_SAUCE,
        nestShadow: true,
        blendFilter: 'brightness(0.97) contrast(1.05) saturate(1.06)',
      };
    }

    if (key.includes('pangsit')) {
      return {
        imageSrc,
        left: isBangladesh ? '68%' : isJebew ? '75%' : '73%',
        top: isBangladesh ? '25%' : isJebew ? '33%' : '31%',
        widthPercent: isBangladesh ? 27 : 26,
        rotateDeg: isBangladesh ? 14 : isJebew ? 20 : 22,
        zIndex: 14,
        nestShadow: true,
        blendFilter: WARM_FOOD_FILTER,
      };
    }

    if (key.includes('telur')) {
      return {
        imageSrc,
        left: isBangladesh ? '51%' : isKwetiau ? '64%' : isJebew ? '66%' : '50%',
        top: isBangladesh ? '49%' : isKwetiau ? '54%' : isJebew ? '58%' : '49%',
        widthPercent: isBangladesh ? 20 : 19,
        rotateDeg: 18,
        zIndex: 16,
        nestShadow: true,
        blendFilter: 'brightness(0.97) contrast(1.05) saturate(1.06)',
      };
    }

    if (key.includes('tabur')) {
      return {
        imageSrc,
        left: isBangladesh ? '67%' : isJebew ? '34%' : isKwetiau ? '34%' : '62%',
        top: isBangladesh ? '63%' : isJebew ? '64%' : isKwetiau ? '62%' : '66%',
        widthPercent: isBangladesh ? 31 : 27,
        rotateDeg: 10,
        zIndex: 13,
        maskImage: MASK_MINCED,
        nestShadow: true,
        blendFilter: WARM_FOOD_FILTER,
      };
    }

    if (
      key.includes('ayam') ||
      key.includes('chicken') ||
      key.includes('chiken')
    ) {
      if (isJebew) {
        return {
          imageSrc,
          left: '49%',
          top: '27%',
          widthPercent: 41,
          rotateDeg: 40,
          zIndex: 15,
          nestShadow: true,
          blendFilter: WARM_FOOD_FILTER,
        };
      }

      if (isKwetiau) {
        return {
          imageSrc,
          left: '40%',
          top: '34%',
          widthPercent: 42,
          rotateDeg: 174,
          zIndex: 15,
          nestShadow: true,
          blendFilter: WARM_FOOD_FILTER,
        };
      }

      return {
        imageSrc,
        left: '34%',
        top: '34%',
        widthPercent: 35,
        rotateDeg: 165,
        zIndex: 15,
        nestShadow: true,
        blendFilter: WARM_FOOD_FILTER,
      };
    }

    if (key.includes('daun bawang')) {
      return {
        imageSrc,
        left: isBangladesh ? '37%' : isJebew ? '47%' : '48%',
        top: isBangladesh ? '40%' : isJebew ? '50%' : '51%',
        widthPercent: isBangladesh ? 27 : 25,
        rotateDeg: isBangladesh ? -14 : -8,
        zIndex: 18,
        blendFilter: WARM_GARNISH_FILTER,
      };
    }

    if (key.includes('bawang goreng')) {
      return {
        imageSrc,
        left: isBangladesh ? '36%' : isJebew ? '50%' : '51%',
        top: isBangladesh ? '49%' : isJebew ? '53%' : '52%',
        widthPercent: isBangladesh ? 30 : 28,
        rotateDeg: isBangladesh ? 8 : 5,
        zIndex: 19,
        blendFilter: WARM_GARNISH_FILTER,
      };
    }

    const slot = FALLBACK_SLOTS[fallbackIndex % FALLBACK_SLOTS.length];
    const hasCustomCoords = Math.abs(posX) > 0.01 || Math.abs(posZ) > 0.01;
    const left = hasCustomCoords
      ? `${Math.round(clampPercent(50 + posX * 26, 26, 74))}%`
      : slot.left;
    const top = hasCustomCoords
      ? `${Math.round(clampPercent(50 + posZ * 26, 26, 74))}%`
      : slot.top;

    return {
      imageSrc,
      left,
      top,
      widthPercent: 25,
      rotateDeg: hasCustomCoords ? 0 : slot.rotateDeg,
      zIndex: 17 + fallbackIndex,
      nestShadow: true,
      blendFilter: WARM_FOOD_FILTER,
    };
  })();

  if (duplicateRank <= 0) {
    return rawPlacement;
  }

  const extraOffsets = [
    { dx: -11, dy: 8, rot: -16 },
    { dx: 11, dy: -7, rot: 18 },
    { dx: -8, dy: -10, rot: 26 },
    { dx: 9, dy: 9, rot: -22 },
  ];
  const off = extraOffsets[(duplicateRank - 1) % extraOffsets.length];
  const baseLeft = parseFloat(rawPlacement.left) || 50;
  const baseTop = parseFloat(rawPlacement.top) || 50;

  return {
    ...rawPlacement,
    left: `${Math.round(clampPercent(baseLeft + off.dx, 24, 76))}%`,
    top: `${Math.round(clampPercent(baseTop + off.dy, 24, 76))}%`,
    rotateDeg: rawPlacement.rotateDeg + off.rot,
    zIndex: rawPlacement.zIndex + duplicateRank,
  };
}
