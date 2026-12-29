import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  AdminOrderRecord,
  CartItem,
  OrderResponse,
  OrderTypeInput,
} from '../types/menu';
import { buildStoreWhatsAppOrderUrl } from '../utils/whatsapp';
import {
  DELIVERY_ZONES,
  getDeliveryFee,
  isValidIndonesianPhone,
  type DeliveryZoneKey,
} from '../utils/delivery';
import { ChefCookingScene } from './ChefCookingScene';
import { SignatureBowlThumb } from './NoodleShowcase';

interface OrdersHistoryPageProps {
  cartItems: CartItem[];
  orders: OrderResponse[];
  checkingCode: string | null;
  submittingCartOrder: boolean;
  defaultCustomerName: string;
  defaultCustomerPhone: string;
  defaultOrderType: OrderTypeInput;
  defaultTableOrNotes: string;
  onUpdateCartQty: (cartId: string, delta: number) => void;
  onRemoveCartItem: (cartId: string) => void;
  onClearCart: () => void;
  onLoadCartItemToBuilder: (item: CartItem) => void;
  onCheckoutCart: (info: {
    customerName: string;
    customerPhone?: string;
    orderType: OrderTypeInput;
    tableOrNotes?: string;
    deliveryZone?: DeliveryZoneKey;
    deliveryAddress?: string;
    paymentMethod?: 'MIDTRANS' | 'WHATSAPP';
  }) => Promise<void>;
  onRefreshOrder: (orderCode: string) => Promise<void>;
  onLookupOrderCode: (orderCode: string) => Promise<void>;
  onOpenSnap: (order: OrderResponse) => void;
  onGoToMenu: () => void;
  onGoToBuilder: () => void;
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatTime(iso?: string | null) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function computeCartItemUnit(item: CartItem) {
  const toppingsSum = item.toppings.reduce(
    (acc, t) => acc + t.price * Math.max(1, t.quantity ?? 1),
    0,
  );
  return item.basePrice + toppingsSum;
}

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  PAID: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  COOKING: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  COMPLETED: 'bg-teal-500/20 text-teal-200 border-teal-400/40',
  CANCELLED: 'bg-red-500/20 text-red-300 border-red-400/40',
  EXPIRED: 'bg-stone-700/40 text-stone-300 border-stone-600',
};

const STATUS_TEXT: Record<string, string> = {
  PENDING: 'Belum Bayar',
  PAID: 'Lunas (Masuk Dapur)',
  COOKING: 'Sedang Dimasak',
  COMPLETED: 'Sudah Matang!',
  CANCELLED: 'Dibatalkan',
  EXPIRED: 'Kedaluwarsa',
};

export function OrdersHistoryPage({
  cartItems,
  orders,
  checkingCode,
  submittingCartOrder,
  defaultCustomerName,
  defaultCustomerPhone,
  defaultOrderType,
  defaultTableOrNotes,
  onUpdateCartQty,
  onRemoveCartItem,
  onClearCart,
  onLoadCartItemToBuilder,
  onCheckoutCart,
  onRefreshOrder,
  onLookupOrderCode,
  onOpenSnap,
  onGoToMenu,
  onGoToBuilder,
}: OrdersHistoryPageProps) {
  const [searchCode, setSearchCode] = useState('');
  const [selectedOrderCode, setSelectedOrderCode] = useState<string | null>(
    null,
  );

  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [customerPhone, setCustomerPhone] = useState(defaultCustomerPhone);
  const [orderType, setOrderType] =
    useState<OrderTypeInput>(defaultOrderType);
  const [tableOrNotes, setTableOrNotes] = useState(defaultTableOrNotes);
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZoneKey>('CITY');
  const [deliveryAddress, setDeliveryAddress] = useState('');

  const focusedOrder = useMemo(() => {
    if (orders.length === 0) return null;
    if (selectedOrderCode) {
      const matched = orders.find((o) => o.orderCode === selectedOrderCode);
      if (matched) return matched;
    }
    return orders[0] ?? null;
  }, [orders, selectedOrderCode]);

  const shouldAutoPoll = Boolean(
    focusedOrder &&
      (focusedOrder.status === 'PENDING' ||
        focusedOrder.status === 'PAID' ||
        focusedOrder.status === 'COOKING'),
  );

  // Pantau otomatis status masakan dari Chef/Admin setiap 6 detik saat pesanan sedang diproses
  useEffect(() => {
    if (!focusedOrder || !shouldAutoPoll) return;
    const timer = window.setInterval(() => {
      void onRefreshOrder(focusedOrder.orderCode);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [focusedOrder, shouldAutoPoll, onRefreshOrder]);

  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) =>
          sum + computeCartItemUnit(item) * Math.max(1, item.quantity),
        0,
      ),
    [cartItems],
  );

  const deliveryFee = useMemo(
    () =>
      cartItems.length > 0 ? getDeliveryFee(orderType, deliveryZone) : 0,
    [cartItems.length, orderType, deliveryZone],
  );

  const cartTotal = cartSubtotal + deliveryFee;
  const phoneValid = useMemo(
    () => isValidIndonesianPhone(customerPhone),
    [customerPhone],
  );

  const totalBowlCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + Math.max(1, item.quantity), 0),
    [cartItems],
  );

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchCode.trim().toUpperCase();
    if (!trimmed) return;
    await onLookupOrderCode(trimmed);
    setSelectedOrderCode(trimmed);
    setSearchCode('');
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0 || !phoneValid) return;
    if (orderType === 'DELIVERY' && !deliveryAddress.trim()) return;
    setSelectedOrderCode(null);
    await onCheckoutCart({
      customerName: customerName.trim() || 'Pelanggan Mie Jum',
      customerPhone: customerPhone.trim() || undefined,
      orderType,
      tableOrNotes: tableOrNotes.trim() || undefined,
      deliveryZone: orderType === 'DELIVERY' ? deliveryZone : undefined,
      deliveryAddress:
        orderType === 'DELIVERY' ? deliveryAddress.trim() : undefined,
    });
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header Keranjang Makanan */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-800 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            Pesanan &amp; Status Masakan
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
            Keranjang Makanan
          </h2>
          <p className="text-xs text-stone-400 mt-1">
            Periksa kembali racikan atau menu yang dipesan, kirim pesanan, dan lihat status masakan hingga matang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {cartItems.length > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-stone-900 border border-stone-800 text-xs">
              <span className="text-stone-400">Total Keranjang: </span>
              <strong className="text-amber-400 tabular-nums">
                {formatRupiah(cartTotal)}
              </strong>
            </div>
          )}
          <button
            type="button"
            onClick={onGoToMenu}
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-xs font-semibold text-stone-200 cursor-pointer"
          >
            + Pilih Menu
          </button>
          <button
            type="button"
            onClick={onGoToBuilder}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
          >
            + Racik Mangkuk
          </button>
        </div>
      </div>

      {/* Layout Terpadu: Kiri (Keranjang + Checkout + Riwayat), Kanan (Status Masakan jika ada pesanan aktif) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KOLOM KIRI */}
        <div
          className={`${
            focusedOrder ? 'lg:col-span-7' : 'lg:col-span-12'
          } space-y-6`}
        >
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-stone-200">
                  Isi Keranjang
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-stone-900 border border-stone-800 text-[11px] font-semibold text-amber-300">
                  {totalBowlCount} porsi
                </span>
              </div>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={onClearCart}
                  className="text-xs font-semibold text-stone-400 hover:text-red-300 transition cursor-pointer"
                >
                  Kosongkan Keranjang
                </button>
              )}
            </div>

            {cartItems.length === 0 ? (
              <div className="p-7 rounded-2xl bg-[#141210] border border-stone-800 text-center space-y-3">
                <div className="mx-auto h-12 w-12 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-center text-amber-400">
                  <svg
                    viewBox="0 0 20 20"
                    className="h-6 w-6"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 4h2l1.6 7.5a1.2 1.2 0 0 0 1.2.95h6.8a1.2 1.2 0 0 0 1.15-.88L17 6.5H5.6"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="8" cy="15.5" r="1.2" fill="currentColor" />
                    <circle cx="14.5" cy="15.5" r="1.2" fill="currentColor" />
                  </svg>
                </div>
                <p className="text-sm font-semibold text-stone-200">
                  Keranjang makanan masih kosong
                </p>
                <p className="text-xs text-stone-400 max-w-md mx-auto leading-relaxed">
                  Pilih menu langsung di <strong className="text-amber-300">Semua Menu</strong> atau aduk racikanmu di <strong className="text-amber-300">Racik Mangkuk</strong> untuk mengisi keranjang.
                </p>
                <div className="pt-1 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={onGoToMenu}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
                  >
                    Buka Semua Menu
                  </button>
                  <button
                    type="button"
                    onClick={onGoToBuilder}
                    className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold text-xs border border-stone-700 cursor-pointer"
                  >
                    Racik Mangkuk
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-3">
                  {cartItems.map((item) => {
                    const unitPrice = computeCartItemUnit(item);
                    const lineTotal = unitPrice * Math.max(1, item.quantity);

                    return (
                      <div
                        key={item.cartId}
                        className="p-4 rounded-2xl bg-[#141210] border border-stone-800/95 hover:border-stone-700 transition flex flex-col sm:flex-row gap-4"
                      >
                        <div className="w-20 h-20 rounded-2xl bg-[radial-gradient(circle_at_center,_#241f1a_0%,_#0d0b0a_85%)] border border-stone-800 p-1.5 shrink-0 mx-auto sm:mx-0">
                          <SignatureBowlThumb
                            slug={item.noodleSlug}
                            name={item.noodleName}
                            imageUrl={item.noodleImageUrl}
                          />
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    item.source === 'racik'
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                                      : 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                                  }`}
                                >
                                  {item.source === 'racik'
                                    ? 'Hasil Racik & Aduk'
                                    : 'Pesan Langsung'}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-900 border border-stone-700 text-stone-300">
                                  Pedas {item.spicyLevel}/5
                                </span>
                              </div>
                              <h4 className="text-base font-bold text-white">
                                {item.noodleName}
                              </h4>
                            </div>

                            <div className="text-right">
                              <div className="text-sm font-black text-amber-400 tabular-nums">
                                {formatRupiah(lineTotal)}
                              </div>
                              <div className="text-[11px] text-stone-500 tabular-nums">
                                {formatRupiah(unitPrice)} / porsi
                              </div>
                            </div>
                          </div>

                          <div className="text-xs text-stone-300">
                            <span className="text-stone-400">Topping:</span>{' '}
                            {item.toppings.length > 0
                              ? item.toppings
                                  .map((t) =>
                                    (t.quantity ?? 1) > 1
                                      ? `${t.name} ×${t.quantity}`
                                      : t.name,
                                  )
                                  .join(', ')
                              : 'Original tanpa tambahan topping'}
                          </div>

                          {item.seasonings.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-stone-400">
                                Bumbu:
                              </span>
                              {item.seasonings.map((s) => (
                                <span
                                  key={s.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-stone-900 border border-stone-800 text-[11px] text-orange-200"
                                >
                                  <img
                                    src={s.imageSrc}
                                    alt={s.name}
                                    className="h-3.5 w-3.5 rounded object-contain"
                                  />
                                  {s.name}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-800/70">
                            <div className="inline-flex items-center rounded-xl bg-stone-950 border border-stone-800 p-0.5">
                              <button
                                type="button"
                                onClick={() => onUpdateCartQty(item.cartId, -1)}
                                className="h-7 w-7 rounded-lg text-stone-300 hover:bg-stone-800 font-bold text-sm cursor-pointer"
                                aria-label="Kurangi porsi"
                              >
                                −
                              </button>
                              <span className="px-3 text-xs font-bold text-white tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateCartQty(item.cartId, 1)}
                                className="h-7 w-7 rounded-lg text-stone-300 hover:bg-stone-800 font-bold text-sm cursor-pointer"
                                aria-label="Tambah porsi"
                              >
                                +
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onUpdateCartQty(item.cartId, 1)}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-semibold cursor-pointer"
                              >
                                + Pesan yang Sama
                              </button>
                              <button
                                type="button"
                                onClick={() => onLoadCartItemToBuilder(item)}
                                className="px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-semibold cursor-pointer"
                              >
                                Lihat di Mangkuk
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveCartItem(item.cartId)}
                                className="px-2.5 py-1 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-200 text-[11px] font-semibold cursor-pointer"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Form Checkout Terpadu di Kolom Kiri */}
                <form
                  onSubmit={handleCheckoutSubmit}
                  className="rounded-2xl bg-[#141210] border border-amber-500/30 p-5 space-y-4"
                >
                  <div>
                    <h4 className="text-base font-bold text-white">
                      Kirim Pesanan ke Dapur
                    </h4>
                    <p className="text-xs text-stone-400 mt-0.5">
                      Isi nama &amp; nomor WhatsApp agar otomatis dikabari ketika masakan sudah matang.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <div>
                      <label className="block text-[11px] sm:text-xs text-stone-400 mb-1">
                        Nama Pemesan
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-2.5 sm:px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs sm:text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] sm:text-xs text-stone-400 mb-1">
                        No. WA (Notif Matang)
                      </label>
                      <input
                        type="text"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Contoh: 081234567890"
                        className={`w-full px-3 py-2 rounded-lg bg-stone-950 border text-sm text-white ${
                          phoneValid ? 'border-stone-700' : 'border-red-500'
                        }`}
                      />
                      {!phoneValid && (
                        <p className="text-[10px] text-red-300 mt-1">
                          Format nomor WA harus 08... atau 628... (9-15 digit).
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <div>
                      <label className="block text-[11px] sm:text-xs text-stone-400 mb-1">
                        Tipe Pesanan
                      </label>
                      <select
                        value={orderType}
                        onChange={(e) =>
                          setOrderType(e.target.value as OrderTypeInput)
                        }
                        className="w-full px-2.5 sm:px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs sm:text-sm text-white"
                      >
                        <option value="DINE_IN">Dine In</option>
                        <option value="TAKEAWAY">Takeaway</option>
                        <option value="DELIVERY">Delivery (Antar)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] sm:text-xs text-stone-400 mb-1">
                        Meja / Catatan
                      </label>
                      <input
                        type="text"
                        value={tableOrNotes}
                        onChange={(e) => setTableOrNotes(e.target.value)}
                        placeholder="Contoh: Meja 02"
                        className="w-full px-2.5 sm:px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs sm:text-sm text-white"
                      />
                    </div>
                  </div>

                  {orderType === 'DELIVERY' && (
                    <div className="p-3 rounded-xl bg-stone-950/90 border border-amber-500/30 space-y-2.5">
                      <div>
                        <label className="block text-xs text-amber-300 font-semibold mb-1">
                          Area &amp; Ongkos Kirim
                        </label>
                        <select
                          value={deliveryZone}
                          onChange={(e) =>
                            setDeliveryZone(e.target.value as DeliveryZoneKey)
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
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Nama jalan, nomor rumah, dan patokan..."
                          className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-xs text-white"
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-stone-800 space-y-1">
                    {deliveryFee > 0 && (
                      <div className="flex items-center justify-between text-xs text-stone-400">
                        <span>Ongkos Kirim</span>
                        <span className="tabular-nums">
                          +{formatRupiah(deliveryFee)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-stone-300">
                        Total ({totalBowlCount} mangkok)
                      </span>
                      <span className="text-xl font-black text-amber-400 tabular-nums">
                        {formatRupiah(cartTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={
                        submittingCartOrder ||
                        !phoneValid ||
                        (orderType === 'DELIVERY' && !deliveryAddress.trim())
                      }
                      className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-50 text-stone-950 font-bold text-xs sm:text-sm transition cursor-pointer shadow-lg shadow-amber-500/20"
                    >
                      {submittingCartOrder
                        ? 'Mengirim...'
                        : 'Buat Pesanan & Bayar (Midtrans)'}
                    </button>

                    <button
                      type="button"
                      disabled={
                        submittingCartOrder ||
                        !phoneValid ||
                        (orderType === 'DELIVERY' && !deliveryAddress.trim())
                      }
                      onClick={() => {
                        setSelectedOrderCode(null);
                        void onCheckoutCart({
                          customerName:
                            customerName.trim() || 'Pelanggan Mie Jum',
                          customerPhone: customerPhone.trim() || undefined,
                          orderType,
                          tableOrNotes: tableOrNotes.trim() || undefined,
                          deliveryZone:
                            orderType === 'DELIVERY' ? deliveryZone : undefined,
                          deliveryAddress:
                            orderType === 'DELIVERY'
                              ? deliveryAddress.trim()
                              : undefined,
                          paymentMethod: 'WHATSAPP',
                        });
                      }}
                      className="w-full py-3 px-4 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-50 border border-emerald-400/40 text-emerald-200 font-bold text-xs transition cursor-pointer"
                    >
                      Kirim ke WhatsApp (Masuk Admin)
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>

          {/* Riwayat Pesanan & Pencarian Kode */}
          <section className="space-y-3 pt-2 border-t border-stone-800/80">
            <h3 className="text-sm font-bold uppercase tracking-wider text-stone-300">
              Riwayat &amp; Cek Kode Pesanan
            </h3>

            <form
              onSubmit={handleLookup}
              className="p-3 rounded-2xl bg-[#141210] border border-stone-800 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Masukkan kode pesanan (contoh: MIE-...)"
                className="flex-1 px-3 py-2 rounded-xl bg-stone-950 border border-stone-700 text-xs sm:text-sm text-white placeholder:text-stone-500"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-amber-300 font-semibold text-xs whitespace-nowrap cursor-pointer"
              >
                Cek Status
              </button>
            </form>

            {orders.length > 0 && (
              <div className="space-y-3">
                {orders.map((order) => {
                  const detailed = order as Partial<AdminOrderRecord>;
                  const items = detailed.items ?? [];
                  const primaryItem = items[0];
                  const isChecking = checkingCode === order.orderCode;
                  const isFocused = focusedOrder?.orderCode === order.orderCode;

                  return (
                    <div
                      key={order.orderCode}
                      className={`p-4 rounded-2xl bg-[#141210] border space-y-2.5 transition ${
                        isFocused
                          ? 'border-amber-400/50 ring-1 ring-amber-400/20'
                          : 'border-stone-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800/80 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs sm:text-sm font-bold text-white">
                            {order.orderCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              STATUS_STYLE[order.status] ??
                              'bg-stone-800 text-stone-300 border-stone-700'
                            }`}
                          >
                            {STATUS_TEXT[order.status] ?? order.status}
                          </span>
                          {order.createdAt && (
                            <span className="text-[11px] text-stone-400">
                              {formatTime(order.createdAt)}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-black text-amber-400 tabular-nums">
                          {formatRupiah(order.totalAmount)}
                        </div>
                      </div>

                      <div className="text-xs text-stone-300 space-y-1">
                        <div>
                          <span className="text-stone-400">Pemesan:</span>{' '}
                          <strong className="text-white">
                            {order.customerName}
                          </strong>
                          {order.customerPhone
                            ? ` • ${order.customerPhone}`
                            : ''}
                          {order.tableOrNotes ? ` • ${order.tableOrNotes}` : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isFocused && (
                          <button
                            type="button"
                            onClick={() => setSelectedOrderCode(order.orderCode)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-semibold text-xs cursor-pointer"
                          >
                            Lihat Status Masakan →
                          </button>
                        )}
                        {order.status === 'PENDING' && order.snapToken && (
                          <button
                            type="button"
                            onClick={() => onOpenSnap(order)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
                          >
                            Bayar Snap
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isChecking}
                          onClick={() => void onRefreshOrder(order.orderCode)}
                          className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-300 font-semibold text-xs border border-stone-700 cursor-pointer"
                        >
                          {isChecking ? 'Memperbarui...' : 'Cek Status'}
                        </button>
                        <a
                          href={buildStoreWhatsAppOrderUrl({
                            orderCode: order.orderCode,
                            status: order.status,
                            customerName: order.customerName,
                            customerPhone: order.customerPhone ?? undefined,
                            orderType: order.orderType ?? 'DINE_IN',
                            tableOrNotes: order.tableOrNotes ?? undefined,
                            noodleName:
                              primaryItem?.noodleBase.name ?? 'Pesanan Mie Jum',
                            spicyLevel: primaryItem?.spicyLevel ?? 2,
                            quantity: primaryItem?.quantity ?? 1,
                            toppingNames:
                              primaryItem?.toppings.map((t) => t.topping.name) ??
                              [],
                            seasoningNames: [],
                            totalAmount: order.totalAmount,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 font-semibold text-xs border border-emerald-400/40 transition"
                        >
                          WhatsApp
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* KOLOM KANAN: Hanya tampil ketika ada pesanan yang sedang dipantau */}
        {focusedOrder && (
          <aside
            id="dapur-chef"
            className={`lg:col-span-5 lg:sticky lg:top-4 space-y-3 ${
              cartItems.length === 0 ? 'order-first lg:order-last' : ''
            }`}
          >
            <ChefCookingScene
              order={focusedOrder}
              cartBowlCount={totalBowlCount}
              checking={checkingCode === focusedOrder.orderCode}
              autoPolling={shouldAutoPoll}
              onRefresh={() => {
                void onRefreshOrder(focusedOrder.orderCode);
              }}
              onOpenSnap={
                focusedOrder.snapToken
                  ? () => onOpenSnap(focusedOrder)
                  : undefined
              }
            />
          </aside>
        )}
      </div>
    </div>
  );
}
