import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  getNoodleRecipeVisual,
  getToppingImageUrl,
  getToppingPlacement,
} from '../data/menuRecipes';
import type { SeasoningItem } from '../data/seasonings';
import { resolveMediaUrl } from '../services/api';
import type { CartItem, NoodleBase, Topping } from '../types/menu';
import { getProcedural3DToppingImage } from '../utils/topping3dGenerator';

interface NoodleShowcaseProps {
  noodles: NoodleBase[];
  allToppings: Topping[];
  selectedNoodle?: NoodleBase;
  onSelectNoodle?: (id: string) => void;
  selectedToppings: Topping[];
  selectedSeasonings?: SeasoningItem[];
  spicyLevel: number;
  isEmptyBowl: boolean;
  showFinalDish: boolean;
  onStartEmptyBowl: () => void;
  onRevealFinalDish: () => void;
  onBackToAssembly: () => void;
  onCompleteSignatureRecipe?: () => void;
  onRemoveTopping?: (id: string) => void;
  onRemoveSeasoning?: (id: string) => void;
  onBowlStirred?: () => void;
  justAddedToCart?: boolean;
  lastAddedBowl?: CartItem | null;
  onRepeatLastBowl?: () => void;
  onReloadLastBowl?: () => void;
  onGoToCart?: () => void;
}

export function ToppingThumb({
  slug,
  name,
  imageUrl,
  className = 'h-10 w-10',
}: {
  slug: string;
  name: string;
  imageUrl?: string | null;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = useMemo(
    () =>
      resolveMediaUrl(imageUrl) ??
      getToppingImageUrl(slug, name) ??
      getProcedural3DToppingImage(name, slug),
    [imageUrl, slug, name],
  );

  if (src && failedSrc !== src) {
    return (
      <div
        className={`${className} rounded-xl bg-stone-900/90 border border-amber-400/30 p-1 flex items-center justify-center shrink-0 overflow-hidden`}
      >
        <img
          src={src}
          alt={name}
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-contain rounded-lg"
        />
      </div>
    );
  }

  return (
    <div
      className={`${className} rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-xs font-extrabold text-amber-200 shrink-0`}
    >
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function SignatureBowlThumb({
  slug,
  name,
  imageUrl,
  className = 'w-full h-full',
}: {
  slug?: string;
  name: string;
  imageUrl?: string | null;
  className?: string;
}) {
  const recipe = getNoodleRecipeVisual(slug, name);
  const resolvedCustom = resolveMediaUrl(imageUrl);
  const finalSrc = resolvedCustom ?? recipe.finalDishSrc;

  return (
    <div className={`relative aspect-square ${className}`}>
      <img
        src="/cutouts/mangkok-kosong.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="h-full w-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.7)] select-none"
      />
      <div className="pointer-events-none absolute inset-[8%] rounded-full overflow-hidden shadow-[inset_0_8px_18px_rgba(0,0,0,0.5)] ring-1 ring-black/25">
        <img
          src={finalSrc}
          alt={name}
          draggable={false}
          onError={(e) => {
            const img = e.currentTarget;
            if (img.dataset.fallback) return;
            img.dataset.fallback = 'true';
            img.src = encodeURI('/mie kwetiau chilioil.jpeg');
          }}
          className={`h-full w-full object-cover ${
            resolvedCustom ? 'scale-105' : recipe.bowlCropScaleClass
          }`}
        />
        <div className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_10px_20px_rgba(0,0,0,0.45),inset_0_-6px_14px_rgba(0,0,0,0.28)]" />
      </div>
    </div>
  );
}

export function NoodleShowcase({
  noodles,
  allToppings,
  selectedNoodle,
  onSelectNoodle,
  selectedToppings,
  selectedSeasonings = [],
  spicyLevel,
  isEmptyBowl,
  showFinalDish,
  onStartEmptyBowl,
  onRevealFinalDish,
  onBackToAssembly,
  onCompleteSignatureRecipe,
  onRemoveTopping,
  onRemoveSeasoning,
  onBowlStirred,
  justAddedToCart = false,
  lastAddedBowl = null,
  onRepeatLastBowl,
  onReloadLastBowl,
  onGoToCart,
}: NoodleShowcaseProps) {
  const [bowlBroken, setBowlBroken] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [extraSpinDeg, setExtraSpinDeg] = useState(0);
  const [tilt3D, setTilt3D] = useState(false);
  const [hoverTilt, setHoverTilt] = useState({ rx: 0, ry: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isStirring, setIsStirring] = useState(false);
  const [stirredForKey, setStirredForKey] = useState<string | null>(null);
  const [stirTossActive, setStirTossActive] = useState(false);

  const dragStartRef = useRef<{ x: number; startTotalAngle: number } | null>(
    null,
  );
  const stirTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (stirTimerRef.current) {
        window.clearTimeout(stirTimerRef.current);
      }
    };
  }, []);

  const activeToppings = useMemo(
    () => (isEmptyBowl ? [] : selectedToppings),
    [isEmptyBowl, selectedToppings],
  );
  const activeSeasonings = useMemo(
    () => (isEmptyBowl ? [] : selectedSeasonings),
    [isEmptyBowl, selectedSeasonings],
  );
  const contentKey = `${selectedNoodle?.id ?? ''}-${activeToppings
    .map((t) => t.id)
    .join(',')}-${activeSeasonings.map((s) => s.id).join(',')}-${isEmptyBowl}`;
  const isStirred = stirredForKey === contentKey;

  const hasNoodle = !isEmptyBowl && Boolean(selectedNoodle);
  const hasAnyContent =
    !isEmptyBowl &&
    (Boolean(selectedNoodle) ||
      activeToppings.length > 0 ||
      activeSeasonings.length > 0);

  const recipeVisual = useMemo(
    () =>
      selectedNoodle
        ? getNoodleRecipeVisual(selectedNoodle.slug, selectedNoodle.name)
        : null,
    [selectedNoodle],
  );

  const signatureProgress = useMemo(() => {
    if (!recipeVisual || !hasNoodle) {
      return { matched: 0, total: 0, missingNames: [] as string[] };
    }
    const selectedSlugs = new Set(activeToppings.map((t) => t.slug));
    const total = recipeVisual.signatureToppingSlugs.length;
    const missingSlugs = recipeVisual.signatureToppingSlugs.filter(
      (slug) => !selectedSlugs.has(slug),
    );
    const missingNames = missingSlugs.map(
      (slug) =>
        allToppings.find((t) => t.slug === slug)?.name ??
        slug.replace(/-/g, ' '),
    );
    return {
      matched: total - missingSlugs.length,
      total,
      missingNames,
    };
  }, [recipeVisual, hasNoodle, activeToppings, allToppings]);

  const statusText = useMemo(() => {
    if (isEmptyBowl || !hasAnyContent) return 'MANGKOK KOSONG';
    if (isStirring) return 'MENGADUK & MERACIK MIE...';
    if (showFinalDish && selectedNoodle) {
      return `HASIL AKHIR ASLI • ${selectedNoodle.name}`;
    }
    if (!hasNoodle) return 'MANGKOK + TOPPING';
    if (isStirred) return `SUDAH DIADUK • ${selectedNoodle?.name ?? 'MIE JUM'}`;
    return `MERACIK • ${selectedNoodle?.name ?? 'MIE JUM'}`;
  }, [
    isEmptyBowl,
    hasAnyContent,
    isStirring,
    showFinalDish,
    selectedNoodle,
    hasNoodle,
    isStirred,
  ]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Abaikan jika user mengklik tombol topping di dalam mangkok
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      startTotalAngle: rotationDeg + extraSpinDeg,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (tilt3D) {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      setHoverTilt({
        rx: Math.max(-1, Math.min(1, -ny)),
        ry: Math.max(-1, Math.min(1, nx)),
      });
    }

    if (!dragStartRef.current) return;
    const deltaX = e.clientX - dragStartRef.current.x;
    const raw = Math.round(dragStartRef.current.startTotalAngle + deltaX * 1.1);
    const normalized = ((raw % 360) + 360) % 360;
    const turns = Math.floor(raw / 360) * 360;
    setRotationDeg(normalized);
    setExtraSpinDeg(turns);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handlePointerLeave = () => {
    setHoverTilt({ rx: 0, ry: 0 });
  };

  const handleSpin360 = () => {
    setExtraSpinDeg((prev) => prev + 360);
  };

  const handleResetRotation = () => {
    setRotationDeg(0);
    setExtraSpinDeg(0);
  };

  const handleQuickToss = () => {
    if (isStirring || !hasAnyContent || showFinalDish) return;
    if (stirTimerRef.current) window.clearTimeout(stirTimerRef.current);
    const keySnapshot = contentKey;
    setStirTossActive(true);
    setIsStirring(true);
    stirTimerRef.current = window.setTimeout(() => {
      setIsStirring(false);
      setStirTossActive(false);
      setStirredForKey(keySnapshot);
      stirTimerRef.current = null;
      onBowlStirred?.();
    }, 1050);
  };

  const handleRevealOriginal = () => {
    if (isStirring) return;
    onRevealFinalDish();
  };

  const spiceIntensity = Math.min(1, Math.max(0, spicyLevel / 5));

  return (
    <div className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-stone-900/95 shadow-2xl">
      {/* Kanvas Utama Mangkok */}
      <div className="relative min-h-[430px] sm:min-h-[480px] w-full overflow-hidden bg-[radial-gradient(circle_at_center,_#29231e_0%,_#14110f_72%,_#0c0a09_100%)] select-none flex flex-col justify-between p-4 sm:p-5">
        {/* Bar Atas: Status & Tombol Mode */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase border ${
                showFinalDish && hasNoodle
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-black/80 text-amber-300 border-amber-400/30'
              }`}
            >
              {statusText}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTilt3D((v) => !v);
                setHoverTilt({ rx: 0, ry: 0 });
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                tilt3D
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                  : 'bg-black/75 border-stone-700 text-stone-300 hover:bg-stone-800'
              }`}
            >
              {tilt3D ? 'Sudut 3D ✓' : 'Sudut 3D'}
            </button>

            {hasNoodle && !showFinalDish && (
              <button
                type="button"
                disabled={isStirring}
                onClick={handleRevealOriginal}
                className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 disabled:opacity-70 text-stone-950 transition cursor-pointer"
                title="Lihat foto penyajian asli menu Mie Jum"
              >
                Lihat Menu Asli
              </button>
            )}

            {showFinalDish && hasNoodle && (
              <button
                type="button"
                onClick={onBackToAssembly}
                className="px-3 py-1 rounded-full text-xs font-semibold bg-black/80 hover:bg-stone-800 text-amber-200 border border-amber-400/40 transition cursor-pointer"
              >
                Ubah Racikan
              </button>
            )}

            {hasAnyContent && (
              <button
                type="button"
                onClick={onStartEmptyBowl}
                className="px-3 py-1 rounded-full text-xs font-semibold bg-black/80 hover:bg-stone-800 text-stone-200 border border-stone-700 transition cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>
        </div>

        {/* Area Tengah: Mangkok Interaktif yang Bisa Diputar 0°-360° */}
        <div className="relative my-3 flex flex-col items-center justify-center">
          {/* Alas Meja & Bayangan Statis */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            style={{
              perspective: '920px',
            }}
            className={`relative flex items-center justify-center touch-none py-2 ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            title="Geser kiri/kanan untuk memutar mangkuk 360°"
          >
            {/* Bayangan mangkok di atas meja */}
            <div
              style={{
                transform: tilt3D
                  ? `translate(${hoverTilt.ry * -8}px, ${10 + hoverTilt.rx * 4}px) scale(1.04, 0.94)`
                  : 'translate(0px, 0px) scale(0.95)',
              }}
              className="pointer-events-none absolute -bottom-2 w-[230px] sm:w-[300px] h-10 rounded-full bg-black/75 blur-xl transition-transform duration-300"
            />

              {/* Container 1: 3D Tilt + Interactive Cursor Parallax (responsif di HP & Laptop) */}
            <div
              style={{
                transform: tilt3D
                  ? `rotateX(${24 + hoverTilt.rx * 7}deg) rotateY(${hoverTilt.ry * 9}deg) scale(0.96)`
                  : 'rotateX(0deg) rotateY(0deg) scale(1)',
              }}
              className="relative w-[240px] h-[240px] sm:w-[320px] sm:h-[320px] transition-transform duration-300 ease-out"
            >
              {/* Container 2: Putaran Mangkok 360° */}
              <div
                style={{
                  transform: `rotateZ(${rotationDeg + extraSpinDeg}deg)`,
                }}
                className={`relative h-full w-full rounded-full ${
                  isDragging
                    ? ''
                    : 'transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]'
                }`}
              >
              {/* Layer 1: Mangkok Kosong Ayam Jago (selalu jadi wadah utama) */}
              <div
                className={`relative h-full w-full flex items-center justify-center ${
                  stirTossActive ? 'animate-bowl-shake' : ''
                }`}
              >
                {!bowlBroken ? (
                  <img
                    src="/cutouts/mangkok-kosong.png"
                    alt="Mangkok Kosong Ayam Jago Mie Jum"
                    onError={() => setBowlBroken(true)}
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-[0_22px_32px_rgba(0,0,0,0.8)] pointer-events-none select-none"
                  />
                ) : (
                  <div className="h-full w-full rounded-full border-4 border-red-500/60 bg-stone-100 shadow-inner" />
                )}

                {showFinalDish && hasNoodle && recipeVisual ? (
                  /* Hasil Akhir Asli di Dalam Mangkok Ayam Jago */
                  <div className="pointer-events-none absolute inset-[8%] rounded-full overflow-hidden shadow-[inset_0_12px_26px_rgba(0,0,0,0.52),0_4px_14px_rgba(0,0,0,0.35)] ring-1 ring-black/25 animate-final-reveal">
                    <img
                      key={selectedNoodle?.id ?? 'final'}
                      src={
                        resolveMediaUrl(selectedNoodle?.imageUrl) ??
                        recipeVisual.finalDishSrc
                      }
                      alt={selectedNoodle?.name ?? 'Hasil Akhir Mie Jum'}
                      draggable={false}
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.dataset.fallback) return;
                        img.dataset.fallback = 'true';
                        img.src = encodeURI('/mie kwetiau chilioil.jpeg');
                      }}
                      className={`h-full w-full object-cover ${
                        selectedNoodle?.imageUrl
                          ? 'scale-105'
                          : recipeVisual.bowlCropScaleClass
                      } transition-all duration-500`}
                    />
                    <div className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_14px_28px_rgba(0,0,0,0.48),inset_0_-8px_18px_rgba(0,0,0,0.32)]" />
                  </div>
                ) : (
                  /* Area Isi Mangkok (terklip rapi di dalam bibir keramik mangkok) */
                  <div
                    style={{ clipPath: 'circle(43.2% at 50% 50%)' }}
                    className={`absolute inset-0 ${
                      isStirring ? 'animate-noodle-stir' : ''
                    }`}
                  >
                    {/* Layer 2: Mie Dasar Polos Mengisi Penuh Cekungan Mangkok */}
                    {hasNoodle && recipeVisual && (
                      <div
                        style={{
                          left: '50%',
                          top: '50.5%',
                          width: '84%',
                          zIndex: 8,
                        }}
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                      >
                        <img
                          key={selectedNoodle?.id}
                          src={recipeVisual.plainNoodleSrc}
                          alt={selectedNoodle?.name ?? 'Mie Dasar'}
                          draggable={false}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          style={{
                            maskImage:
                              'radial-gradient(ellipse 46% 43% at 50% 49%, black 70%, rgba(0,0,0,0.82) 88%, transparent 99%)',
                            WebkitMaskImage:
                              'radial-gradient(ellipse 46% 43% at 50% 49%, black 70%, rgba(0,0,0,0.82) 88%, transparent 99%)',
                            filter: isStirred
                              ? 'brightness(0.95) contrast(1.08) saturate(1.16)'
                              : undefined,
                          }}
                          className="w-full h-auto object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)] animate-noodle-settle transition-[filter] duration-500"
                        />
                      </div>
                    )}

                    {/* Layer 3: Efek Chili Oil & Remah Cabai Sesuai Level Pedas + Kilau Teraduk */}
                    {hasNoodle && (spicyLevel > 0 || isStirred) && (
                      <div
                        style={{
                          opacity:
                            (spicyLevel > 0 ? 0.16 + spiceIntensity * 0.28 : 0.08) +
                            (isStirred ? 0.12 : 0),
                          zIndex: 10,
                        }}
                        className="pointer-events-none absolute inset-[12%] rounded-full bg-[radial-gradient(circle,_rgba(220,38,38,0.52)_0%,_rgba(234,88,12,0.24)_52%,_transparent_78%)] mix-blend-multiply transition-opacity duration-500"
                      />
                    )}

                    {/* Layer 3.5: Bumbu-Bumbu Asli (Minyak, Pasta Rempah, Kecap, Cabai) di Dalam Mangkok */}
                    {!isEmptyBowl &&
                      activeSeasonings.map((bumbu, bIdx) => {
                        const isLiquid =
                          bumbu.overlayStyle === 'chili-oil' ||
                          bumbu.overlayStyle === 'garlic-oil' ||
                          bumbu.overlayStyle === 'kecap' ||
                          bumbu.overlayStyle === 'sesame';
                        return (
                          <button
                            key={bumbu.id}
                            type="button"
                            onClick={() => onRemoveSeasoning?.(bumbu.id)}
                            title={`${bumbu.name} — klik untuk melepas dari mangkok`}
                            style={{
                              left: bumbu.left,
                              top: bumbu.top,
                              width: `${
                                hasNoodle
                                  ? bumbu.widthPercent + (isStirred ? 22 : 8)
                                  : Math.max(36, bumbu.widthPercent - 4)
                              }%`,
                              zIndex: 11 + (bIdx % 2),
                            }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer focus:outline-none group/bumbu transition-all duration-500"
                          >
                            <div className="w-full animate-drop-in transition-transform duration-200 group-hover/bumbu:scale-105">
                              <img
                                src={bumbu.imageSrc}
                                alt={bumbu.name}
                                draggable={false}
                                style={{
                                  transform: `rotate(${
                                    bumbu.rotateDeg + (isStirred ? 35 : 0)
                                  }deg)`,
                                  opacity: hasNoodle
                                    ? isStirred
                                      ? isLiquid
                                        ? 0.52
                                        : 0.68
                                      : isLiquid
                                      ? 0.84
                                      : 0.92
                                    : 0.96,
                                  maskImage: hasNoodle
                                    ? 'radial-gradient(ellipse 47% 46% at 50% 50%, black 58%, rgba(0,0,0,0.75) 82%, transparent 98%)'
                                    : undefined,
                                  WebkitMaskImage: hasNoodle
                                    ? 'radial-gradient(ellipse 47% 46% at 50% 50%, black 58%, rgba(0,0,0,0.75) 82%, transparent 98%)'
                                    : undefined,
                                }}
                                className={`w-full h-auto object-contain ${
                                  hasNoodle && isLiquid
                                    ? 'mix-blend-normal drop-shadow-[0_3px_8px_rgba(0,0,0,0.4)]'
                                    : 'drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]'
                                }`}
                              />
                            </div>
                          </button>
                        );
                      })}

                    {/* Layer 4: Topping-Topping Masuk & Menyatu dengan Mie di Mangkok */}
                    {!isEmptyBowl &&
                      (() => {
                        const seenCounts: Record<string, number> = {};
                        return activeToppings.map((topping, idx) => {
                          const duplicateRank = seenCounts[topping.id] ?? 0;
                          seenCounts[topping.id] = duplicateRank + 1;
                          const instanceKey = `${topping.id}-${duplicateRank}`;
                          const placement = getToppingPlacement(
                            topping.slug,
                            topping.name,
                            idx,
                            selectedNoodle?.slug,
                            topping.posX,
                            topping.posZ,
                            duplicateRank,
                          );

                          if (!placement) {
                            const fallbackAngles = [
                              { left: '38%', top: '60%' },
                              { left: '62%', top: '60%' },
                              { left: '50%', top: '36%' },
                              { left: '42%', top: '48%' },
                            ];
                            const pos =
                              fallbackAngles[idx % fallbackAngles.length];
                            return (
                              <button
                                key={instanceKey}
                                type="button"
                                onClick={() => onRemoveTopping?.(topping.id)}
                                title={`Klik untuk kurangi 1x ${topping.name}`}
                                style={{
                                  left: pos.left,
                                  top: pos.top,
                                  zIndex: 19 + idx,
                                }}
                                className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer focus:outline-none"
                              >
                                <span className="inline-block px-2.5 py-1 rounded-full bg-amber-500 text-stone-950 font-bold text-[10px] shadow-lg hover:scale-110 transition animate-drop-in">
                                  {topping.name}
                                </span>
                              </button>
                            );
                          }

                          return (
                            <button
                              key={instanceKey}
                              type="button"
                              onClick={() => onRemoveTopping?.(topping.id)}
                              title={`${topping.name} — klik untuk kurangi 1x dari mangkok`}
                              style={{
                                left: placement.left,
                                top: placement.top,
                                width: `${placement.widthPercent}%`,
                                zIndex: placement.zIndex,
                                opacity: placement.opacity ?? 1,
                              }}
                              className="absolute -translate-x-1/2 -translate-y-1/2 group/item focus:outline-none cursor-pointer"
                            >
                              <div className="relative w-full animate-drop-in transition-transform duration-200 group-hover/item:scale-105">
                                {/* Bayangan kontak agar topping terasa tenggelam/menempel di atas mie */}
                                {hasNoodle && placement.nestShadow && (
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -inset-x-[6%] top-[14%] -bottom-[10%] rounded-full bg-[radial-gradient(ellipse_at_50%_58%,rgba(16,6,1,0.72)_0%,rgba(24,10,3,0.34)_48%,transparent_76%)] blur-[2px]"
                                  />
                                )}
                                <img
                                  src={
                                    resolveMediaUrl(topping.imageUrl) ??
                                    placement.imageSrc
                                  }
                                  alt={topping.name}
                                  draggable={false}
                                  style={{
                                    transform: `rotate(${placement.rotateDeg}deg)`,
                                    filter: hasNoodle
                                      ? placement.blendFilter
                                      : undefined,
                                    maskImage: hasNoodle
                                      ? placement.maskImage
                                      : undefined,
                                    WebkitMaskImage: hasNoodle
                                      ? placement.maskImage
                                      : undefined,
                                  }}
                                  className="relative w-full h-auto object-contain drop-shadow-[0_6px_12px_rgba(12,5,1,0.65)]"
                                />
                                {/* Sedikit pantulan warna kuah/chili oil di bagian bawah topping agar menyatu */}
                                {hasNoodle && spicyLevel > 0 && placement.nestShadow && (
                                  <div
                                    aria-hidden="true"
                                    style={{
                                      opacity: 0.14 + spiceIntensity * 0.18,
                                    }}
                                    className="pointer-events-none absolute inset-[8%] rounded-full bg-[radial-gradient(ellipse_at_50%_75%,rgba(185,28,28,0.55)_0%,rgba(194,65,12,0.22)_50%,transparent_78%)] mix-blend-multiply"
                                  />
                                )}
                              </div>
                            </button>
                          );
                        });
                      })()}
                  </div>
                )}

                {/* Kilau Studio Dinamis Saat Mode Sudut 3D Aktif */}
                {tilt3D && (
                  <div
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle at ${50 + hoverTilt.ry * 30}% ${
                        34 - hoverTilt.rx * 25
                      }%, rgba(255,248,231,0.14) 0%, transparent 56%)`,
                    }}
                    className="pointer-events-none absolute inset-0 rounded-full"
                  />
                )}
              </div>
              </div>
            </div>

            {/* Overlay Sumpit Mengaduk & Uap Panas Saat Mengocok / Mengaduk Mie */}
            {isStirring && (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                <div className="animate-chopstick-stir -translate-y-4">
                  <svg
                    viewBox="0 0 120 120"
                    className="h-28 w-28 sm:h-36 sm:w-36 drop-shadow-[0_12px_20px_rgba(0,0,0,0.7)]"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M52 74 L98 14"
                      stroke="#d97706"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M52 74 L98 14"
                      stroke="#fde68a"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeOpacity="0.6"
                    />
                    <path
                      d="M64 78 L112 24"
                      stroke="#b45309"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M64 78 L112 24"
                      stroke="#fcd34d"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeOpacity="0.55"
                    />
                  </svg>
                </div>
                <span className="absolute bottom-3 px-3 py-1 rounded-full bg-black/80 border border-amber-400/50 text-[11px] font-bold text-amber-300 shadow-lg">
                  Mengaduk bumbu &amp; mie...
                </span>
              </div>
            )}
          </div>

          {/* Kontrol Interaktif Mangkuk: Aduk & Putaran 360° */}
          <div className="mt-4 w-full max-w-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-2 rounded-2xl bg-stone-950/85 border border-stone-800/90 backdrop-blur-md shadow-xl">
            <div className="flex items-center gap-1.5 shrink-0">
              {hasAnyContent && !showFinalDish && (
                <button
                  type="button"
                  disabled={isStirring}
                  onClick={handleQuickToss}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-60 border border-stone-700/80 text-orange-300 font-semibold text-xs whitespace-nowrap transition active:scale-95 cursor-pointer"
                  title="Aduk dan kocok racikan di dalam mangkok"
                >
                  <svg
                    viewBox="0 0 20 20"
                    className={`h-3.5 w-3.5 ${isStirring ? 'animate-spin' : ''}`}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 13c1.5 2.4 4.2 3.8 7 3.5 3-.3 5.3-2.6 5.5-5.6M16 7c-1.5-2.4-4.2-3.8-7-3.5-3 .3-5.3 2.6-5.5 5.6"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>{isStirring ? 'Mengaduk...' : 'Aduk Mie'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSpin360}
                aria-label="Putar mangkuk"
                title="Putar mangkuk"
                className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-stone-950 font-bold shadow-md shadow-amber-500/15 transition active:scale-95 cursor-pointer"
              >
                <svg
                  viewBox="0 0 20 20"
                  className="h-4 w-4"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6M16.5 3.5v3.2h-3.2"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>

            <div className="flex-1 flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-stone-900/70 border border-stone-800/80">
              <input
                type="range"
                min={0}
                max={360}
                value={rotationDeg}
                onChange={(e) => setRotationDeg(Number(e.target.value))}
                aria-label="Geser sudut mangkuk"
                style={{
                  background: `linear-gradient(to right, #f59e0b ${Math.round(
                    (rotationDeg / 360) * 100,
                  )}%, #292524 ${Math.round((rotationDeg / 360) * 100)}%)`,
                }}
                className="bowl-range flex-1 cursor-pointer"
              />
              {rotationDeg !== 0 && (
                <button
                  type="button"
                  onClick={handleResetRotation}
                  title="Kembalikan posisi mangkuk"
                  className="inline-flex items-center justify-center px-2 py-1 rounded-lg text-[11px] font-bold bg-stone-800 hover:bg-stone-700 text-amber-300 cursor-pointer transition"
                >
                  ↺
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bagian Bawah Kanvas: Panduan Kosong / Progress Menu Asli */}
        <div className="relative z-20 space-y-2.5 pt-2">
          {(isEmptyBowl || !hasNoodle) && (
            <div className="space-y-2.5">
              {justAddedToCart && lastAddedBowl && (
                <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-400/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-0.5 text-left">
                    <p className="text-xs font-bold text-emerald-200">
                      ✓ {lastAddedBowl.noodleName} (
                      {lastAddedBowl.toppings.reduce(
                        (s, t) => s + (t.quantity ?? 1),
                        0,
                      )}{' '}
                      topping, {lastAddedBowl.seasonings.length} bumbu) masuk Keranjang Makanan!
                    </p>
                    <p className="text-[11px] text-emerald-100/80">
                      Mangkok dikosongkan lagi untuk racikan baru.{' '}
                      <strong className="text-white">
                        Ingin pesan yang sama?
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {onRepeatLastBowl && (
                      <button
                        type="button"
                        onClick={onRepeatLastBowl}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
                      >
                        + Tambah Pesanan yang Sama
                      </button>
                    )}
                    {onReloadLastBowl && (
                      <button
                        type="button"
                        onClick={onReloadLastBowl}
                        className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 font-semibold text-xs cursor-pointer"
                      >
                        Muat ke Mangkuk
                      </button>
                    )}
                    {onGoToCart && (
                      <button
                        type="button"
                        onClick={onGoToCart}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-100 font-bold text-xs cursor-pointer"
                      >
                        Buka Keranjang →
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-2xl bg-black/65 border border-amber-500/25 text-center space-y-2">
                <p className="text-xs font-semibold text-stone-200">
                  {isEmptyBowl
                    ? 'Mangkok siap diisi racikan baru — pilih varian mie di bawah atau topping di sebelah kanan:'
                    : 'Topping sudah masuk mangkok! Sekarang pilih varian mie dasarnya:'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {noodles.map((noodle) => (
                    <button
                      key={noodle.id}
                      type="button"
                      onClick={() => onSelectNoodle?.(noodle.id)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-xs font-semibold text-amber-200 transition cursor-pointer"
                    >
                      + Masukkan {noodle.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {hasNoodle && signatureProgress.total > 0 && (
            <div className="p-3.5 rounded-2xl bg-stone-950/85 border border-stone-800/90 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-white">
                      {selectedNoodle?.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                        signatureProgress.matched === signatureProgress.total
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-400/25'
                      }`}
                    >
                      {signatureProgress.matched}/{signatureProgress.total}{' '}
                      topping asli
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-400 leading-snug">
                    {isStirred
                      ? `Racikan dengan ${activeToppings.length} topping & ${activeSeasonings.length} bumbu sudah teraduk & masuk Keranjang Makanan.`
                      : signatureProgress.matched === signatureProgress.total
                      ? 'Topping signature lengkap! Aduk sekarang untuk langsung dimasukkan ke Keranjang Makanan.'
                      : `Kurang untuk Menu Asli: ${signatureProgress.missingNames.join(', ')}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!showFinalDish && hasAnyContent && (
                    <button
                      type="button"
                      disabled={isStirring}
                      onClick={handleQuickToss}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-stone-950 font-bold text-xs whitespace-nowrap transition shadow-md shadow-emerald-500/20 cursor-pointer"
                    >
                      {isStirring
                        ? 'Mengaduk Mie...'
                        : isStirred
                        ? 'Aduk Lagi (+ Keranjang)'
                        : 'Aduk & Masuk Keranjang'}
                    </button>
                  )}

                  {justAddedToCart && onGoToCart && (
                    <button
                      type="button"
                      onClick={onGoToCart}
                      className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs whitespace-nowrap transition cursor-pointer"
                    >
                      Buka Keranjang →
                    </button>
                  )}

                  {signatureProgress.matched < signatureProgress.total &&
                    onCompleteSignatureRecipe && (
                      <button
                        type="button"
                        onClick={onCompleteSignatureRecipe}
                        className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-amber-400/40 text-amber-200 font-semibold text-xs whitespace-nowrap transition cursor-pointer"
                      >
                        Lengkapi Menu
                      </button>
                    )}

                  {!showFinalDish && (
                    <button
                      type="button"
                      onClick={handleRevealOriginal}
                      className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-semibold text-xs whitespace-nowrap transition cursor-pointer"
                    >
                      Menu Asli
                    </button>
                  )}
                </div>
              </div>

              {/* Progress Bar Kelengkapan Menu */}
              <div className="h-1 w-full rounded-full bg-stone-900 overflow-hidden">
                <div
                  style={{
                    width: `${Math.round(
                      (signatureProgress.matched / signatureProgress.total) *
                        100,
                    )}%`,
                  }}
                  className={`h-full rounded-full transition-all duration-500 ${
                    signatureProgress.matched === signatureProgress.total
                      ? 'bg-emerald-400'
                      : 'bg-gradient-to-r from-amber-500 to-orange-400'
                  }`}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Daftar Bahan di Mangkuk */}
      <div className="p-4 bg-stone-950/95 border-t border-stone-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">
            Isi Mangkok Saat Ini (
            {(hasNoodle ? 1 : 0) +
              activeToppings.length +
              activeSeasonings.length}{' '}
            bahan)
          </span>
          <span className="text-[11px] text-amber-400">
            Klik bahan untuk melepas
          </span>
        </div>

        {!hasNoodle &&
        activeToppings.length === 0 &&
        activeSeasonings.length === 0 ? (
          <p className="text-xs text-stone-500">
            Mangkok kosong. Masukkan mie dasar, bumbu, atau topping untuk
            melihat perubahan secara langsung.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {hasNoodle && selectedNoodle && (
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-800 border border-amber-500/40 text-xs font-semibold text-amber-200">
                <span>🍜</span>
                <span>{selectedNoodle.name}</span>
              </span>
            )}
            {activeSeasonings.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onRemoveSeasoning?.(b.id)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-orange-500/15 hover:bg-red-950/60 border border-orange-400/40 text-xs text-orange-100 transition cursor-pointer"
              >
                <img
                  src={b.imageSrc}
                  alt={b.name}
                  className="h-4 w-4 rounded object-contain shrink-0"
                />
                <span>{b.name}</span>
                <span>×</span>
              </button>
            ))}
            {Array.from(
              activeToppings
                .reduce((map, t) => {
                  const curr = map.get(t.id);
                  if (curr) {
                    curr.count += 1;
                  } else {
                    map.set(t.id, { topping: t, count: 1 });
                  }
                  return map;
                }, new Map<string, { topping: Topping; count: number }>())
                .values(),
            ).map(({ topping, count }, i) => (
              <button
                key={topping.id}
                type="button"
                onClick={() => onRemoveTopping?.(topping.id)}
                title="Klik untuk mengurangi 1"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-red-950/60 border border-amber-400/40 text-xs text-amber-100 transition cursor-pointer"
              >
                <span className="font-bold text-amber-300">#{i + 1}</span>
                <span>{topping.name}</span>
                {count > 1 && (
                  <span className="px-1.5 py-0.2 rounded bg-amber-400/25 text-amber-200 font-bold">
                    ×{count}
                  </span>
                )}
                <span>×</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
