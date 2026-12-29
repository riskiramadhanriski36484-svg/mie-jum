import { useMemo, useState, type FormEvent } from 'react';
import { getNoodleRecipeVisual } from '../data/menuRecipes';
import type { SeasoningItem } from '../data/seasonings';
import type {
  NoodleBase,
  OrderResponse,
  OrderTypeInput,
  Topping,
} from '../types/menu';
import { buildStoreWhatsAppOrderUrl } from '../utils/whatsapp';
import {
  DELIVERY_ZONES,
  getDeliveryFee,
  isValidIndonesianPhone,
  type DeliveryZoneKey,
} from '../utils/delivery';
import { SignatureBowlThumb, ToppingThumb } from './NoodleShowcase';

export interface QuickOrderInput {
  noodleId: string;
  spicyLevel: number;
  quantity: number;
  toppingIds: string[];
  customerName: string;
  customerPhone?: string;
  orderType: OrderTypeInput;
  tableOrNotes?: string;
  deliveryZone?: DeliveryZoneKey;
  deliveryAddress?: string;
  paymentMethod?: 'MIDTRANS' | 'WHATSAPP';
}

interface AllMenuPageProps {
  noodles: NoodleBase[];
  toppings: Topping[];
  seasonings: SeasoningItem[];
  selectedNoodleId: string;
  selectedToppingCounts: Record<string, number>;
  selectedSeasoningIds: string[];
  isEmptyBowl: boolean;
  estimatedTotal: number;
  submittingOrder: boolean;
  activeOrder: OrderResponse | null;
  checkingStatus: boolean;
  defaultCustomerName: string;
  defaultCustomerPhone: string;
  defaultOrderType: OrderTypeInput;
  defaultTableOrNotes: string;
  onSelectNoodle: (id: string) => void;
  onInspectFinalDish: (id: string) => void;
  onChangeToppingQty: (id: string, delta: number) => void;
  onToggleSeasoning: (id: string) => void;
  onQuickOrder: (input: QuickOrderInput) => Promise<void>;
  onAddDirectToCart: (input: {
    noodle: NoodleBase;
    spicyLevel: number;
    quantity: number;
    selectedToppings: Topping[];
  }) => void;
  onOpenSnap: (order: OrderResponse) => void;
  onRefreshOrderStatus: (code?: string) => void;
  onGoToBuilder: () => void;
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function getDefaultOilsForNoodle(slug = '', name = ''): string[] {
  const key = `${slug} ${name}`.toLowerCase();
  if (key.includes('bangladesh')) {
    return ['Bumbu Rempah Bangladesh', 'Minyak Bawang Putih', 'Kecap Manis'];
  }
  if (key.includes('jebew') || key.includes('mentai')) {
    return ['Chili Oil Signature', 'Minyak Wijen & Lada', 'Bubuk Cabai'];
  }
  return ['Chili Oil Signature', 'Minyak Bawang Putih', 'Kecap Manis'];
}

export function AllMenuPage({
  noodles,
  toppings,
  seasonings,
  selectedNoodleId,
  selectedToppingCounts,
  selectedSeasoningIds,
  isEmptyBowl,
  estimatedTotal,
  submittingOrder,
  activeOrder,
  checkingStatus,
  defaultCustomerName,
  defaultCustomerPhone,
  defaultOrderType,
  defaultTableOrNotes,
  onSelectNoodle,
  onInspectFinalDish,
  onChangeToppingQty,
  onToggleSeasoning,
  onQuickOrder,
  onAddDirectToCart,
  onOpenSnap,
  onRefreshOrderStatus,
  onGoToBuilder,
}: AllMenuPageProps) {
  // State Pesan Langsung tanpa racik
  const [quickOrderNoodle, setQuickOrderNoodle] = useState<NoodleBase | null>(
    null,
  );
  const [quickPackageMode, setQuickPackageMode] = useState<'plain' | 'signature'>(
    'plain',
  );
  const [quickQty, setQuickQty] = useState(1);
  const [quickSpicy, setQuickSpicy] = useState(2);
  const [quickName, setQuickName] = useState(defaultCustomerName);
  const [quickPhone, setQuickPhone] = useState(defaultCustomerPhone);
  const [quickOrderType, setQuickOrderType] =
    useState<OrderTypeInput>(defaultOrderType);
  const [quickNotes, setQuickNotes] = useState(defaultTableOrNotes);
  const [quickDeliveryZone, setQuickDeliveryZone] =
    useState<DeliveryZoneKey>('CITY');
  const [quickDeliveryAddress, setQuickDeliveryAddress] = useState('');

  const quickSignatureToppings = useMemo(() => {
    if (!quickOrderNoodle) return [] as Topping[];
    const visual = getNoodleRecipeVisual(
      quickOrderNoodle.slug,
      quickOrderNoodle.name,
    );
    return visual.signatureToppingSlugs
      .map((slug) => toppings.find((t) => t.slug === slug))
      .filter((t): t is Topping => Boolean(t));
  }, [quickOrderNoodle, toppings]);

  const quickDeliveryFee = useMemo(
    () => getDeliveryFee(quickOrderType, quickDeliveryZone),
    [quickOrderType, quickDeliveryZone],
  );

  const quickOrderTotal = useMemo(() => {
    if (!quickOrderNoodle) return 0;
    const extra =
      quickPackageMode === 'signature'
        ? quickSignatureToppings.reduce((sum, t) => sum + t.price, 0)
        : 0;
    return (
      (quickOrderNoodle.basePrice + extra) * Math.max(1, quickQty) +
      quickDeliveryFee
    );
  }, [
    quickOrderNoodle,
    quickPackageMode,
    quickSignatureToppings,
    quickQty,
    quickDeliveryFee,
  ]);

  const quickPhoneValid = useMemo(
    () => isValidIndonesianPhone(quickPhone),
    [quickPhone],
  );

  const openQuickOrder = (noodle: NoodleBase) => {
    if (noodle.stock === 0) return;
    setQuickOrderNoodle(noodle);
    setQuickPackageMode('plain');
    setQuickQty(1);
    setQuickSpicy(2);
  };

  const handleSubmitQuickOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickOrderNoodle || !quickPhoneValid) return;
    if (quickOrderType === 'DELIVERY' && !quickDeliveryAddress.trim()) return;
    await onQuickOrder({
      noodleId: quickOrderNoodle.id,
      spicyLevel: quickSpicy,
      quantity: Math.max(1, quickQty),
      toppingIds:
        quickPackageMode === 'signature'
          ? quickSignatureToppings.map((t) => t.id)
          : [],
      customerName: quickName,
      customerPhone: quickPhone,
      orderType: quickOrderType,
      tableOrNotes: quickNotes,
      deliveryZone:
        quickOrderType === 'DELIVERY' ? quickDeliveryZone : undefined,
      deliveryAddress:
        quickOrderType === 'DELIVERY' ? quickDeliveryAddress.trim() : undefined,
    });
    setQuickOrderNoodle(null);
  };

  return (
    <div className="space-y-10 pb-12">
      {/* Header Menu Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-800 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            Daftar Menu Mie Jum
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Pilihan Mie, Topping &amp; Minyak Bumbu
          </h2>
          <p className="text-xs text-stone-400 mt-1">
            Bisa langsung pesan mie dari menu di bawah atau racik sendiri di mangkuk.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToBuilder}
          className="self-start sm:self-auto px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition cursor-pointer"
        >
          Buka Racik Mangkuk →
        </button>
      </div>

      {/* Status Pesanan Aktif (jika pesan langsung dari halaman Semua Menu) */}
      {activeOrder && (
        <div className="p-4 rounded-xl bg-[#141210] border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xs text-stone-400">Pesanan:</span>
              <strong className="font-mono text-sm text-white">
                {activeOrder.orderCode}
              </strong>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  activeOrder.status === 'PAID'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {activeOrder.status}
              </span>
            </div>
            <div className="text-xs text-stone-300">
              Total:{' '}
              <strong className="text-amber-300">
                {formatRupiah(activeOrder.totalAmount)}
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeOrder.snapToken && (
              <button
                type="button"
                onClick={() => onOpenSnap(activeOrder)}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-xs transition cursor-pointer"
              >
                Buka Snap Popup
              </button>
            )}
            {activeOrder.redirectUrl && (
              <a
                href={activeOrder.redirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold text-xs border border-stone-700 transition"
              >
                Halaman Midtrans
              </a>
            )}
            <button
              type="button"
              disabled={checkingStatus}
              onClick={() => onRefreshOrderStatus(activeOrder.orderCode)}
              className="px-3.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-300 font-semibold text-xs border border-stone-700 transition cursor-pointer"
            >
              {checkingStatus ? 'Mengecek...' : 'Cek Status'}
            </button>
            <a
              href={buildStoreWhatsAppOrderUrl({
                orderCode: activeOrder.orderCode,
                status: activeOrder.status,
                customerName: activeOrder.customerName,
                customerPhone: activeOrder.customerPhone ?? undefined,
                orderType: activeOrder.orderType ?? 'DINE_IN',
                tableOrNotes: activeOrder.tableOrNotes ?? undefined,
                noodleName: 'Pesanan Mie Jum',
                spicyLevel: 2,
                quantity: 1,
                toppingNames: [],
                seasoningNames: [],
                totalAmount: activeOrder.totalAmount,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 font-semibold text-xs border border-emerald-400/40 transition"
            >
              Kirim ke WhatsApp
            </a>
          </div>
        </div>
      )}

      {/* Bagian 1: Menu Mie Utama */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-stone-800/80 pb-2">
          <h3 className="text-base font-bold uppercase tracking-wider text-stone-200">
            Varian Mie Signature
          </h3>
          <span className="text-xs text-stone-400">{noodles.length} menu</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-5">
          {noodles.map((noodle) => {
            const active = !isEmptyBowl && noodle.id === selectedNoodleId;
            const visual = getNoodleRecipeVisual(noodle.slug, noodle.name);
            const sigNames = visual.signatureToppingSlugs.map(
              (slug) =>
                toppings.find((t) => t.slug === slug)?.name ??
                slug.replace(/-/g, ' '),
            );
            const oilsUsed = getDefaultOilsForNoodle(noodle.slug, noodle.name);

            return (
              <article
                key={noodle.id}
                className={`rounded-2xl overflow-hidden border transition flex flex-col justify-between bg-[#141210] ${
                  active
                    ? 'border-amber-400 ring-1 ring-amber-400/30'
                    : 'border-stone-800 hover:border-stone-700'
                }`}
              >
                <div>
                  <div className="aspect-square w-full overflow-hidden bg-[radial-gradient(circle_at_center,_#241f1a_0%,_#0d0b0a_85%)] p-2.5 sm:p-4 flex items-center justify-center">
                    <SignatureBowlThumb
                      slug={noodle.slug}
                      name={noodle.name}
                      imageUrl={noodle.imageUrl}
                      className="transition-transform duration-500 hover:scale-[1.03]"
                    />
                  </div>

                  <div className="p-2.5 sm:p-4 space-y-2 sm:space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-3">
                      <div className="space-y-1">
                        <h4 className="text-xs sm:text-base font-bold text-white leading-snug">
                          {noodle.name}
                        </h4>
                        {noodle.stock !== null &&
                          noodle.stock !== undefined && (
                            <span
                              className={`inline-block px-1.5 sm:px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold ${
                                noodle.stock === 0
                                  ? 'bg-red-500/20 text-red-300 border border-red-400/35'
                                  : 'bg-stone-900 text-stone-300 border border-stone-700'
                              }`}
                            >
                              {noodle.stock === 0
                                ? 'Stok Habis'
                                : `Sisa ${noodle.stock}`}
                            </span>
                          )}
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-amber-400 shrink-0 tabular-nums">
                        {formatRupiah(noodle.basePrice)}
                      </span>
                    </div>

                    <p className="hidden sm:block text-xs text-stone-400 leading-relaxed">
                      {noodle.description}
                    </p>

                    <div className="hidden sm:block pt-2 border-t border-stone-800/80 space-y-1.5 text-[11px]">
                      <div className="text-stone-400">
                        <span className="text-stone-300 font-semibold">
                          Topping asli:
                        </span>{' '}
                        {sigNames.join(', ')}
                      </div>
                      <div className="text-stone-400">
                        <span className="text-amber-300/90 font-semibold">
                          Minyak &amp; bumbu:
                        </span>{' '}
                        {oilsUsed.join(', ')}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-2.5 sm:px-4 pb-2.5 sm:pb-4 pt-1 space-y-1.5 sm:space-y-2">
                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      disabled={noodle.stock === 0}
                      onClick={() => openQuickOrder(noodle)}
                      className="py-2 px-1.5 sm:py-2.5 sm:px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-stone-950 font-bold text-[10px] sm:text-xs transition cursor-pointer"
                    >
                      {noodle.stock === 0 ? 'Habis' : 'Pesan'}
                    </button>
                    <button
                      type="button"
                      disabled={noodle.stock === 0}
                      onClick={() => {
                        const sigToppings = visual.signatureToppingSlugs
                          .map((slug) => toppings.find((t) => t.slug === slug))
                          .filter((t): t is Topping => Boolean(t))
                          .filter((t) => t.stock !== 0);
                        onAddDirectToCart({
                          noodle,
                          spicyLevel: 2,
                          quantity: 1,
                          selectedToppings: sigToppings,
                        });
                      }}
                      className="py-2 px-1.5 sm:py-2.5 sm:px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-45 disabled:cursor-not-allowed border border-emerald-400/45 text-emerald-200 font-bold text-[10px] sm:text-xs transition cursor-pointer"
                    >
                      + Keranjang
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNoodle(noodle.id);
                        onGoToBuilder();
                      }}
                      className={`py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-lg text-[10px] sm:text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-amber-500/20 border border-amber-400 text-amber-200'
                          : 'bg-stone-800 hover:bg-stone-700 text-stone-100'
                      }`}
                    >
                      {active ? 'Diracik' : 'Racik'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onInspectFinalDish(noodle.id);
                        onGoToBuilder();
                      }}
                      className="py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-lg text-[10px] sm:text-xs font-semibold border border-stone-700 hover:border-amber-400/60 text-stone-200 hover:text-amber-200 transition cursor-pointer"
                    >
                      Sajian
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Bagian 2: Daftar Minyak & Bumbu */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-stone-800/80 pb-2">
          <div>
            <h3 className="text-base font-bold uppercase tracking-wider text-stone-200">
              Minyak &amp; Bumbu Racikan
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Klik untuk menuangkan minyak atau bumbu langsung ke dalam mangkuk.
            </p>
          </div>
          <span className="text-xs text-stone-400">Gratis</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3.5">
          {seasonings.map((bumbu) => {
            const active =
              !isEmptyBowl && selectedSeasoningIds.includes(bumbu.id);
            return (
              <button
                key={bumbu.id}
                type="button"
                onClick={() => onToggleSeasoning(bumbu.id)}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-xl border text-left transition cursor-pointer bg-[#141210] ${
                  active
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-stone-800 hover:border-stone-700'
                }`}
              >
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <div className="h-10 w-10 sm:h-14 sm:w-14 rounded-lg bg-stone-900 border border-stone-800 p-1 sm:p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={bumbu.imageSrc}
                      alt={bumbu.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs sm:text-sm font-semibold text-white leading-tight line-clamp-1">
                      {bumbu.name}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-amber-300/90 font-medium line-clamp-1">
                      {bumbu.forNoodles}
                    </div>
                    <p className="hidden sm:block text-[11px] text-stone-400 line-clamp-2">
                      {bumbu.description}
                    </p>
                  </div>
                </div>
                <span
                  className={`self-end sm:self-auto px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-semibold shrink-0 ${
                    active
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-300'
                  }`}
                >
                  {active ? 'Terpakai' : 'Pakai'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bagian 3: Daftar Topping */}
      <section className="space-y-4">
        <div className="border-b border-stone-800/80 pb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-base font-bold uppercase tracking-wider text-stone-200">
            Topping
          </h3>
          <span className="text-[11px] text-stone-400">
            Klik ulang / tombol + untuk porsi ganda
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          {toppings.map((topping) => {
            const count = !isEmptyBowl ? (selectedToppingCounts[topping.id] ?? 0) : 0;
            const checked = count > 0;
            const depleted = topping.stock === 0;
            const maxedOut =
              topping.stock !== null &&
              topping.stock !== undefined &&
              count >= topping.stock;
            return (
              <div
                key={topping.id}
                role="button"
                tabIndex={depleted ? -1 : 0}
                aria-disabled={depleted}
                onClick={() => {
                  if (!depleted && !maxedOut) {
                    onChangeToppingQty(topping.id, 1);
                  }
                }}
                onKeyDown={(e) => {
                  if (
                    (e.key === 'Enter' || e.key === ' ') &&
                    !depleted &&
                    !maxedOut
                  ) {
                    e.preventDefault();
                    onChangeToppingQty(topping.id, 1);
                  }
                }}
                className={`flex items-center justify-between gap-1.5 sm:gap-2.5 p-2 sm:p-3 rounded-xl border text-left transition bg-[#141210] select-none ${
                  depleted
                    ? 'opacity-45 border-stone-800 cursor-not-allowed'
                    : checked
                    ? 'border-amber-400 bg-amber-500/10 cursor-pointer'
                    : 'border-stone-800 hover:border-stone-700 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <ToppingThumb
                    slug={topping.slug}
                    name={topping.name}
                    imageUrl={topping.imageUrl}
                    className="h-9 w-9 sm:h-12 sm:w-12"
                  />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-white leading-snug line-clamp-2">
                      {topping.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      <span className="text-[11px] sm:text-xs font-bold text-amber-400 tabular-nums">
                        +{formatRupiah(topping.price)}
                      </span>
                      {topping.stock !== null && topping.stock !== undefined && (
                        <span className="text-[9px] sm:text-[10px] text-stone-400">
                          {topping.stock === 0
                            ? '• Habis'
                            : `• Sisa ${topping.stock}`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {depleted ? (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 bg-red-950/60 text-red-300">
                    ×
                  </span>
                ) : checked ? (
                  <div
                    className="inline-flex items-center gap-0.5 rounded-lg bg-stone-900 border border-amber-400/50 p-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onChangeToppingQty(topping.id, -1)}
                      aria-label={`Kurangi ${topping.name}`}
                      className="h-5 w-5 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-xs flex items-center justify-center cursor-pointer"
                    >
                      −
                    </button>
                    <span className="px-1 text-[11px] font-extrabold text-amber-300 tabular-nums">
                      {count}
                    </span>
                    <button
                      type="button"
                      disabled={maxedOut}
                      onClick={() => onChangeToppingQty(topping.id, 1)}
                      aria-label={`Tambah ${topping.name}`}
                      className="h-5 w-5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-bold text-xs flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <span className="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-semibold shrink-0 bg-stone-800 text-stone-300">
                    +
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Bar Ringkasan Bawah */}
      <div className="p-4 rounded-xl bg-[#141210] border border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-stone-300">
          Racikan aktif:{' '}
          <strong className="text-white">
            {isEmptyBowl
              ? 0
              : Object.values(selectedToppingCounts).reduce((a, b) => a + b, 0)}{' '}
            topping
          </strong>
          ,{' '}
          <strong className="text-white">
            {selectedSeasoningIds.length} bumbu
          </strong>{' '}
          — Total{' '}
          <strong className="text-amber-400">
            {formatRupiah(estimatedTotal)}
          </strong>
        </div>
        <button
          type="button"
          onClick={onGoToBuilder}
          className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition cursor-pointer"
        >
          Lihat di Mangkuk &amp; Pesan →
        </button>
      </div>

      {/* Modal Pesan Langsung Tanpa Racik */}
      {quickOrderNoodle && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitQuickOrder}
            className="w-full max-w-lg rounded-2xl bg-[#161412] border border-amber-500/35 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-800">
              <div className="flex items-center gap-3">
                <SignatureBowlThumb
                  slug={quickOrderNoodle.slug}
                  name={quickOrderNoodle.name}
                  imageUrl={quickOrderNoodle.imageUrl}
                  className="h-12 w-12 shrink-0"
                />
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold">
                    Pesan Langsung
                  </p>
                  <h4 className="text-base font-bold text-white">
                    {quickOrderNoodle.name}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickOrderNoodle(null)}
                className="px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Pilihan Paket */}
              <div>
                <span className="block text-xs text-stone-400 mb-2">
                  Pilih Penyajian
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setQuickPackageMode('plain')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      quickPackageMode === 'plain'
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-stone-800 bg-stone-950/70 text-stone-300 hover:border-stone-700'
                    }`}
                  >
                    <div className="text-xs font-bold">Mie Saja (Original)</div>
                    <div className="text-xs font-bold text-amber-300 mt-1">
                      {formatRupiah(quickOrderNoodle.basePrice)}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuickPackageMode('signature')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      quickPackageMode === 'signature'
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-stone-800 bg-stone-950/70 text-stone-300 hover:border-stone-700'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      Komplit Topping Asli
                    </div>
                    <div className="text-[10px] text-stone-400 mt-0.5 line-clamp-1">
                      {quickSignatureToppings.map((t) => t.name).join(', ')}
                    </div>
                    <div className="text-xs font-bold text-amber-300 mt-1">
                      {formatRupiah(
                        quickOrderNoodle.basePrice +
                          quickSignatureToppings.reduce(
                            (sum, t) => sum + t.price,
                            0,
                          ),
                      )}
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-stone-400 mb-1">
                    Level Pedas:{' '}
                    <span className="text-amber-400 font-bold">
                      {quickSpicy}/5
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    value={quickSpicy}
                    onChange={(e) => setQuickSpicy(Number(e.target.value))}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs text-stone-400 mb-1">
                    Jumlah Porsi
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={quickQty}
                    onChange={(e) =>
                      setQuickQty(Math.max(1, Number(e.target.value)))
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-700 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-stone-400 mb-1">
                    Nama Pemesan
                  </label>
                  <input
                    type="text"
                    required
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-stone-400 mb-1">
                    No. HP / WA (Notif Matang)
                  </label>
                  <input
                    type="text"
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    placeholder="081234567890"
                    className={`w-full px-3 py-2 rounded-lg bg-stone-950 border text-sm ${
                      quickPhoneValid ? 'border-stone-700' : 'border-red-500'
                    }`}
                  />
                  {!quickPhoneValid && (
                    <p className="text-[10px] text-red-300 mt-1">
                      Gunakan format 08... atau 628... (9-15 digit).
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-stone-400 mb-1">
                    Tipe Pesanan
                  </label>
                  <select
                    value={quickOrderType}
                    onChange={(e) =>
                      setQuickOrderType(e.target.value as OrderTypeInput)
                    }
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm"
                  >
                    <option value="DINE_IN">Dine In</option>
                    <option value="TAKEAWAY">Takeaway</option>
                    <option value="DELIVERY">Delivery (Antar)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-stone-400 mb-1">
                    Meja / Catatan
                  </label>
                  <input
                    type="text"
                    value={quickNotes}
                    onChange={(e) => setQuickNotes(e.target.value)}
                    placeholder="Contoh: Meja 01"
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm"
                  />
                </div>
              </div>

              {quickOrderType === 'DELIVERY' && (
                <div className="p-3 rounded-xl bg-stone-950/90 border border-amber-500/30 space-y-2.5">
                  <div>
                    <label className="block text-xs text-amber-300 font-semibold mb-1">
                      Area &amp; Ongkos Kirim
                    </label>
                    <select
                      value={quickDeliveryZone}
                      onChange={(e) =>
                        setQuickDeliveryZone(e.target.value as DeliveryZoneKey)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-xs text-white"
                    >
                      {DELIVERY_ZONES.map((z) => (
                        <option key={z.key} value={z.key}>
                          {z.label} — +{formatRupiah(z.fee)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-stone-300 mb-1">
                      Alamat Pengantaran Lengkap *
                    </label>
                    <input
                      type="text"
                      required
                      value={quickDeliveryAddress}
                      onChange={(e) => setQuickDeliveryAddress(e.target.value)}
                      placeholder="Jl. Merdeka No. 12, Patokan dekat masjid..."
                      className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-xs text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-4 bg-stone-950/90 border-t border-stone-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-stone-400">
                  Total Bayar
                  {quickDeliveryFee > 0 &&
                    ` (termasuk ongkir ${formatRupiah(quickDeliveryFee)})`}
                </div>
                <div className="text-lg font-bold text-amber-400">
                  {formatRupiah(quickOrderTotal)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onAddDirectToCart({
                      noodle: quickOrderNoodle,
                      spicyLevel: quickSpicy,
                      quantity: Math.max(1, quickQty),
                      selectedToppings:
                        quickPackageMode === 'signature'
                          ? quickSignatureToppings
                          : [],
                    });
                    setQuickOrderNoodle(null);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-amber-400/40 text-amber-200 font-bold text-xs transition cursor-pointer"
                >
                  + Masuk Keranjang
                </button>
                <button
                  type="button"
                  disabled={
                    submittingOrder ||
                    !quickPhoneValid ||
                    (quickOrderType === 'DELIVERY' &&
                      !quickDeliveryAddress.trim())
                  }
                  onClick={() => {
                    void (async () => {
                      await onQuickOrder({
                        noodleId: quickOrderNoodle.id,
                        spicyLevel: quickSpicy,
                        quantity: Math.max(1, quickQty),
                        toppingIds:
                          quickPackageMode === 'signature'
                            ? quickSignatureToppings.map((t) => t.id)
                            : [],
                        customerName: quickName,
                        customerPhone: quickPhone,
                        orderType: quickOrderType,
                        tableOrNotes: quickNotes,
                        deliveryZone:
                          quickOrderType === 'DELIVERY'
                            ? quickDeliveryZone
                            : undefined,
                        deliveryAddress:
                          quickOrderType === 'DELIVERY'
                            ? quickDeliveryAddress.trim()
                            : undefined,
                        paymentMethod: 'WHATSAPP',
                      });
                      setQuickOrderNoodle(null);
                    })();
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-50 border border-emerald-400/40 text-emerald-200 font-bold text-xs transition cursor-pointer"
                >
                  Pesan via WA
                </button>
                <button
                  type="submit"
                  disabled={
                    submittingOrder ||
                    !quickPhoneValid ||
                    (quickOrderType === 'DELIVERY' &&
                      !quickDeliveryAddress.trim())
                  }
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-bold text-sm transition cursor-pointer"
                >
                  {submittingOrder ? 'Memproses...' : 'Pesan & Bayar'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
