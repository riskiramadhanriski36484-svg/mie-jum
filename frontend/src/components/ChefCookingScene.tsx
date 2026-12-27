import { useEffect, useState } from 'react';
import type { OrderResponse, OrderStatusType } from '../types/menu';
import {
  getBrowserNotificationPermission,
  requestOrderNotificationPermission,
} from '../utils/notifications';

interface ChefCookingSceneProps {
  order: OrderResponse | null;
  cartBowlCount?: number;
  checking: boolean;
  autoPolling?: boolean;
  onRefresh: () => void;
  onOpenSnap?: () => void;
}

interface StageMeta {
  title: string;
  subtitle: string;
  badgeText: string;
  badgeClass: string;
  stepIndex: number; // 0..3 (-1 = canceled/expired/idle)
}

const COOKING_ACTIVITY_LINES = [
  'Merebus mie & memanaskan wajan bumbu...',
  'Menumis rempah & chili oil hingga harum...',
  'Mengaduk mie sampai bumbu meresap rata...',
  'Menyiapkan mangkok Ayam Jago & menata topping...',
];

function getStageMeta(
  status: OrderStatusType | 'IDLE',
): StageMeta {
  switch (status) {
    case 'IDLE':
      return {
        title: 'Status Masakan: Siap Dimasak',
        subtitle:
          'Kirim pesanan dari keranjang di sebelah kiri atau cari kode pesananmu untuk memantau kematangan makanan.',
        badgeText: 'Belum Ada Pesanan Aktif',
        badgeClass: 'bg-stone-900/90 text-stone-200 border-stone-700',
        stepIndex: -1,
      };
    case 'PENDING':
      return {
        title: 'Pesanan Masuk — Menunggu Pembayaran',
        subtitle:
          'Bahan mie & topping sudah dicatat. Selesaikan pembayaran atau konfirmasi kasir agar makanan mulai dimasak.',
        badgeText: 'Menunggu Bayar',
        badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
        stepIndex: 0,
      };
    case 'PAID':
      return {
        title: 'Pembayaran Diterima — Segera Dimasak',
        subtitle:
          'Pesanan sudah masuk antrian dapur Mie Jum dan akan segera naik ke wajan.',
        badgeText: 'Lunas • Masuk Dapur',
        badgeClass: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
        stepIndex: 1,
      };
    case 'COOKING':
      return {
        title: 'Masakan Sedang Dimasak (Belum Matang)',
        subtitle:
          'Mie, bumbu rempah, dan topping pilihanmu sedang dimasak panas. Notifikasi akan muncul otomatis begitu matang!',
        badgeText: 'Sedang Dimasak',
        badgeClass: 'bg-orange-500/25 text-orange-100 border-orange-400/60',
        stepIndex: 2,
      };
    case 'COMPLETED':
      return {
        title: 'Makanan Sudah Matang & Siap Disajikan!',
        subtitle:
          'Pesanan Mie Jum kamu sudah matang sempurna di mangkok Ayam Jago. Tunjukkan kode di bawah saat mengambil makanan.',
        badgeText: 'Sudah Matang',
        badgeClass: 'bg-teal-500/30 text-teal-100 border-teal-300/70',
        stepIndex: 3,
      };
    case 'CANCELLED':
      return {
        title: 'Pesanan Dibatalkan',
        subtitle: 'Pesanan ini dibatalkan dan tidak diproses di dapur.',
        badgeText: 'Dibatalkan',
        badgeClass: 'bg-red-500/25 text-red-200 border-red-400/45',
        stepIndex: -1,
      };
    case 'EXPIRED':
      return {
        title: 'Pesanan Kedaluwarsa',
        subtitle: 'Batas waktu pembayaran habis sebelum pesanan dimasak.',
        badgeText: 'Kedaluwarsa',
        badgeClass: 'bg-stone-700/70 text-stone-200 border-stone-500',
        stepIndex: -1,
      };
  }
}

const KITCHEN_STEPS = [
  { key: 'PENDING', label: 'Masuk' },
  { key: 'PAID', label: 'Antri Masak' },
  { key: 'COOKING', label: 'Dimasak' },
  { key: 'COMPLETED', label: 'Matang!' },
];

export function ChefCookingScene({
  order,
  cartBowlCount = 0,
  checking,
  autoPolling = false,
  onRefresh,
  onOpenSnap,
}: ChefCookingSceneProps) {
  const [activityIdx, setActivityIdx] = useState(0);
  const [notifPermission, setNotifPermission] = useState(
    getBrowserNotificationPermission,
  );

  const effectiveStatus = order ? order.status : 'IDLE';
  const meta = getStageMeta(effectiveStatus);

  const isCooking = effectiveStatus === 'COOKING';
  const isPaid = effectiveStatus === 'PAID';
  const isCompleted = effectiveStatus === 'COMPLETED';
  const isPending = effectiveStatus === 'PENDING';
  const isCancelled =
    effectiveStatus === 'CANCELLED' || effectiveStatus === 'EXPIRED';

  useEffect(() => {
    if (!isCooking && !isPaid) return;
    const timer = window.setInterval(() => {
      setActivityIdx((prev) => (prev + 1) % COOKING_ACTIVITY_LINES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [isCooking, isPaid]);

  const handleEnableNotifications = async () => {
    const perm = await requestOrderNotificationPermission();
    setNotifPermission(perm);
  };

  const dishImageSrc = isCompleted
    ? '/images/dish-ready.jpg'
    : '/images/dish-cooking.jpg';

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition-all duration-500 ${
        isCompleted
          ? 'border-teal-400/55 bg-[#121615] shadow-xl shadow-teal-500/10'
          : isCooking || isPaid
          ? 'border-amber-400/45 bg-[#141210] shadow-xl shadow-amber-500/10'
          : 'border-stone-800 bg-[#141210]'
      }`}
    >
      {/* Visual Masakan: Belum Matang / Dimasak -> Makanan Matang */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-950">
        <img
          key={dishImageSrc}
          src={dishImageSrc}
          alt={meta.title}
          className={`h-full w-full object-cover transition-all duration-700 ${
            isCancelled
              ? 'grayscale opacity-45'
              : effectiveStatus === 'IDLE'
              ? 'brightness-75 saturate-90'
              : isCooking || isPaid
              ? 'scale-[1.03]'
              : 'scale-100'
          }`}
        />

        <div
          className={`pointer-events-none absolute inset-0 ${
            isCompleted
              ? 'bg-gradient-to-t from-[#121615] via-transparent to-black/35'
              : 'bg-gradient-to-t from-[#141210] via-transparent to-black/40'
          }`}
        />

        {(isCooking || isPaid) && (
          <div className="pointer-events-none absolute -bottom-6 inset-x-10 h-20 rounded-full bg-orange-500/30 blur-2xl animate-heat-pulse" />
        )}

        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold border backdrop-blur-md ${meta.badgeClass}`}
          >
            {meta.badgeText}
          </span>

          {order ? (
            <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-full bg-black/75 border border-stone-700 text-amber-300 backdrop-blur-md">
              {order.orderCode}
            </span>
          ) : cartBowlCount > 0 ? (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/75 border border-amber-500/40 text-amber-200 backdrop-blur-md">
              {cartBowlCount} porsi siap dipesan
            </span>
          ) : null}
        </div>

        {(isCooking || isPaid) && (
          <div className="absolute bottom-3 left-3 right-3 px-3 py-2 rounded-xl bg-black/75 border border-amber-400/30 backdrop-blur-md flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-orange-400 animate-ping shrink-0" />
            <span className="text-xs font-medium text-amber-100 truncate">
              {COOKING_ACTIVITY_LINES[activityIdx]}
            </span>
          </div>
        )}
      </div>

      {/* Ringkasan Status & Tiket Matang */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
            {meta.title}
          </h3>
          <p className="text-xs text-stone-400 leading-relaxed">
            {meta.subtitle}
          </p>
        </div>

        {order && !isCancelled && (
          <div className="grid grid-cols-4 gap-2">
            {KITCHEN_STEPS.map((step, idx) => {
              const reached = meta.stepIndex >= idx;
              const current = meta.stepIndex === idx;
              return (
                <div key={step.key} className="space-y-1">
                  <div
                    className={`h-2 rounded-full transition-all duration-500 ${
                      reached
                        ? isCompleted
                          ? 'bg-teal-400'
                          : current
                          ? 'bg-amber-400 animate-pulse'
                          : 'bg-amber-500'
                        : 'bg-stone-800'
                    }`}
                  />
                  <div
                    className={`text-[11px] font-semibold leading-tight ${
                      reached
                        ? isCompleted
                          ? 'text-teal-200'
                          : 'text-amber-200'
                        : 'text-stone-500'
                    }`}
                  >
                    {step.label}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {order && isCompleted && (
          <div className="p-3.5 rounded-xl bg-teal-950/60 border border-teal-400/50 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-teal-200">
                🔔 Pesanan Sudah Matang
              </span>
              <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded bg-teal-400 text-stone-950">
                {order.orderCode}
              </span>
            </div>
            <p className="text-[11px] text-teal-100/90">
              Pemesan: <strong>{order.customerName}</strong>
              {order.orderType ? ` (${order.orderType})` : ''}
              {order.tableOrNotes ? ` • ${order.tableOrNotes}` : ''}. Tunjukkan
              kode ini saat mengambil makananmu!
            </p>
          </div>
        )}

        {order && (
          <div className="flex flex-wrap items-center gap-2">
            {isPending && onOpenSnap && (
              <button
                type="button"
                onClick={onOpenSnap}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs transition cursor-pointer"
              >
                Bayar Sekarang (Midtrans)
              </button>
            )}
            <button
              type="button"
              disabled={checking}
              onClick={onRefresh}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs border transition cursor-pointer ${
                isCompleted
                  ? 'bg-teal-500/20 hover:bg-teal-500/30 border-teal-400/40 text-teal-200'
                  : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-amber-300'
              }`}
            >
              {checking
                ? 'Mengecek Status...'
                : isCompleted
                ? 'Refresh Status'
                : 'Cek Status Masakan'}
            </button>
            {notifPermission === 'default' && !isCompleted && !isCancelled && (
              <button
                type="button"
                onClick={() => void handleEnableNotifications()}
                className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition cursor-pointer"
              >
                🔔 Aktifkan Notif Matang
              </button>
            )}
            {notifPermission === 'granted' && !isCompleted && !isCancelled && (
              <span className="text-[11px] font-semibold text-emerald-300">
                🔔 Notif aktif
              </span>
            )}
            {autoPolling && !isCompleted && !isCancelled && (
              <span className="text-[11px] text-stone-400 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                Live 6 dtk
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
