import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  getSeasoningImageUrl,
  type SeasoningItem,
} from '../data/seasonings';
import {
  api,
  getStoredAdminToken,
  UnauthorizedAdminError,
} from '../services/api';
import type {
  AdminOrderRecord,
  AdminOrdersSummary,
  AdminSystemStatus,
  NoodleBase,
  OrderStatusType,
  Topping,
} from '../types/menu';
import { playOrderReadyChime } from '../utils/notifications';
import {
  buildCustomerWhatsAppUpdateUrl,
  buildStoreGeneralWhatsAppUrl,
} from '../utils/whatsapp';
import { SignatureBowlThumb, ToppingThumb } from './NoodleShowcase';

interface AdminPageProps {
  onMenuMutated: () => Promise<void>;
  onBackToStore?: () => void;
}

function parseStockInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Math.floor(Number(trimmed));
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

function exportOrdersToCsv(orders: AdminOrderRecord[]) {
  const headers = [
    'Kode Pesanan',
    'Waktu Dibuat',
    'Status',
    'Tipe Pesanan',
    'Nama Pelanggan',
    'No HP / WA',
    'Alamat Delivery',
    'Ongkir (Rp)',
    'Total (Rp)',
    'Detail Item',
    'Catatan / Bumbu',
  ];

  const rows = orders.map((order) => {
    const itemSummary = order.items
      .map((item) => {
        const toppings =
          item.toppings.length > 0
            ? ` [${item.toppings
                .map((t) =>
                  t.quantity > 1
                    ? `${t.topping.name} x${t.quantity}`
                    : t.topping.name,
                )
                .join(', ')}]`
            : '';
        return `${item.noodleBase.name} x${item.quantity} (Pedas ${item.spicyLevel}/5)${toppings}`;
      })
      .join('; ');

    return [
      order.orderCode,
      new Date(order.createdAt).toLocaleString('id-ID'),
      order.status,
      order.orderType,
      order.customerName,
      order.customerPhone ?? '-',
      order.deliveryAddress ?? '-',
      order.deliveryFee ?? 0,
      order.totalAmount,
      itemSummary,
      order.tableOrNotes ?? '-',
    ]
      .map(csvCell)
      .join(',');
  });

  const csvContent = `\uFEFF${headers.map(csvCell).join(',')}\n${rows.join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `laporan-mie-jum-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function printKitchenReceipt(order: AdminOrderRecord) {
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) return;

  const itemsHtml = order.items
    .map((item) => {
      const toppingText =
        item.toppings.length > 0
          ? `<div style="font-size:11px;color:#444;margin-top:2px;">+ Topping: ${escapeHtml(
              item.toppings
                .map((t) =>
                  t.quantity > 1
                    ? `${t.topping.name} ×${t.quantity}`
                    : t.topping.name,
                )
                .join(', '),
            )}</div>`
          : '';
      return `
        <div style="border-bottom:1px dashed #999;padding:6px 0;">
          <div style="display:flex;justify-content:space-between;font-weight:700;">
            <span>${escapeHtml(item.noodleBase.name)} x${item.quantity}</span>
            <span>Rp ${item.subtotal.toLocaleString('id-ID')}</span>
          </div>
          <div style="font-size:11px;color:#333;">Level Pedas: ${item.spicyLevel}/5</div>
          ${toppingText}
        </div>
      `;
    })
    .join('');

  const deliveryFeeRow =
    (order.deliveryFee ?? 0) > 0
      ? `<div style="display:flex;justify-content:space-between;font-size:12px;margin-top:4px;"><span>Ongkir Delivery</span><span>Rp ${(order.deliveryFee ?? 0).toLocaleString('id-ID')}</span></div>`
      : '';

  const addressBlock = order.deliveryAddress
    ? `<div><strong>Alamat:</strong> ${escapeHtml(order.deliveryAddress)}</div>`
    : '';

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Struk ${escapeHtml(order.orderCode)}</title>
  <style>
    body { font-family: 'Courier New', monospace; width: 290px; margin: 12px auto; color: #111; font-size: 12px; line-height: 1.45; }
    h1 { font-size: 16px; text-align: center; margin: 0 0 2px; }
    .sub { text-align: center; font-size: 11px; border-bottom: 1px solid #111; padding-bottom: 6px; margin-bottom: 8px; }
    .meta div { margin-bottom: 2px; }
    .total { display: flex; justify-content: space-between; font-size: 15px; font-weight: 700; border-top: 2px solid #111; padding-top: 6px; margin-top: 8px; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <h1>MIE JUM</h1>
  <div class="sub">STRUK DAPUR &amp; PESANAN</div>
  <div class="meta">
    <div><strong>Kode:</strong> ${escapeHtml(order.orderCode)}</div>
    <div><strong>Waktu:</strong> ${escapeHtml(new Date(order.createdAt).toLocaleString('id-ID'))}</div>
    <div><strong>Tipe:</strong> ${escapeHtml(order.orderType)}</div>
    <div><strong>Pemesan:</strong> ${escapeHtml(order.customerName)}</div>
    ${order.customerPhone ? `<div><strong>WA:</strong> ${escapeHtml(order.customerPhone)}</div>` : ''}
    ${addressBlock}
    ${order.tableOrNotes ? `<div><strong>Catatan/Bumbu:</strong> ${escapeHtml(order.tableOrNotes)}</div>` : ''}
  </div>
  <div style="margin-top:8px;border-top:1px solid #111;padding-top:4px;">
    ${itemsHtml}
  </div>
  ${deliveryFeeRow}
  <div class="total">
    <span>TOTAL</span>
    <span>Rp ${order.totalAmount.toLocaleString('id-ID')}</span>
  </div>
  <div style="text-align:center;margin-top:14px;font-size:11px;">Terima kasih sudah memesan Mie Jum!</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const STATUS_BADGE: Record<OrderStatusType, string> = {
  PENDING: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  PAID: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  COOKING: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  COMPLETED: 'bg-teal-500/20 text-teal-200 border-teal-400/40',
  CANCELLED: 'bg-red-500/20 text-red-300 border-red-400/40',
  EXPIRED: 'bg-stone-700/40 text-stone-300 border-stone-600',
};

const STATUS_LABEL: Record<OrderStatusType, string> = {
  PENDING: 'Belum Bayar',
  PAID: 'Sudah Lunas',
  COOKING: 'Sedang Dimasak',
  COMPLETED: 'Sudah Matang',
  CANCELLED: 'Dibatalkan',
  EXPIRED: 'Kedaluwarsa',
};

const ORDER_TYPE_LABEL: Record<string, string> = {
  DINE_IN: 'Makan di Tempat',
  TAKEAWAY: 'Bungkus',
  DELIVERY: 'Diantar',
};

const FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'PENDING', label: 'Belum Bayar' },
  { value: 'PAID', label: 'Sudah Lunas' },
  { value: 'COOKING', label: 'Sedang Dimasak' },
  { value: 'COMPLETED', label: 'Sudah Matang' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
];

export function AdminPage({
  onMenuMutated,
  onBackToStore,
}: AdminPageProps) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [adminTab, setAdminTab] = useState<'orders' | 'catalog'>('orders');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [summary, setSummary] = useState<AdminOrdersSummary>({
    totalRevenuePaid: 0,
    todayRevenue: 0,
    pendingRevenue: 0,
    totalOrders: 0,
    paidCount: 0,
    cookingCount: 0,
    completedCount: 0,
    pendingCount: 0,
    cancelledCount: 0,
  });
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [confirmResetOrders, setConfirmResetOrders] = useState(false);
  const [resettingOrders, setResettingOrders] = useState(false);
  const [autoWaOnReady, setAutoWaOnReady] = useState(false);
  const [readyWaActionUrl, setReadyWaActionUrl] = useState<{
    orderCode: string;
    customerName: string;
    url: string;
  } | null>(null);
  const prevTotalOrdersRef = useRef<number | null>(null);
  const [newOrderCountBadge, setNewOrderCountBadge] = useState(0);

  const [adminNoodles, setAdminNoodles] = useState<NoodleBase[]>([]);
  const [adminToppings, setAdminToppings] = useState<Topping[]>([]);
  const [adminSeasonings, setAdminSeasonings] = useState<SeasoningItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [systemStatus, setSystemStatus] = useState<AdminSystemStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form tambah mie baru
  const [newNoodleName, setNewNoodleName] = useState('');
  const [newNoodlePrice, setNewNoodlePrice] = useState(18000);
  const [newNoodleStock, setNewNoodleStock] = useState('');
  const [newNoodleDesc, setNewNoodleDesc] = useState('');
  const [newNoodleImageUrl, setNewNoodleImageUrl] = useState('');
  const [uploadingImageKey, setUploadingImageKey] = useState<string | null>(null);
  const [savingNoodle, setSavingNoodle] = useState(false);

  // Form tambah topping baru
  const [newToppingName, setNewToppingName] = useState('');
  const [newToppingPrice, setNewToppingPrice] = useState(5000);
  const [newToppingStock, setNewToppingStock] = useState('');
  const [newToppingImageUrl, setNewToppingImageUrl] = useState('');
  const [savingTopping, setSavingTopping] = useState(false);

  // Form tambah bumbu
  const [newBumbuName, setNewBumbuName] = useState('');
  const [newBumbuFor, setNewBumbuFor] = useState('Semua Varian Mie');
  const [newBumbuNote, setNewBumbuNote] = useState('');
  const [savingBumbu, setSavingBumbu] = useState(false);

  // Inline menu & topping edits (nama, harga, stok, deskripsi, foto)
  const [noodleNameDrafts, setNoodleNameDrafts] = useState<
    Record<string, string>
  >({});
  const [noodlePriceDrafts, setNoodlePriceDrafts] = useState<
    Record<string, number>
  >({});
  const [noodleStockDrafts, setNoodleStockDrafts] = useState<
    Record<string, string>
  >({});
  const [noodleDescDrafts, setNoodleDescDrafts] = useState<
    Record<string, string>
  >({});
  const [noodleImageDrafts, setNoodleImageDrafts] = useState<
    Record<string, string>
  >({});
  const [toppingNameDrafts, setToppingNameDrafts] = useState<
    Record<string, string>
  >({});
  const [toppingPriceDrafts, setToppingPriceDrafts] = useState<
    Record<string, number>
  >({});
  const [toppingStockDrafts, setToppingStockDrafts] = useState<
    Record<string, string>
  >({});
  const [toppingImageDrafts, setToppingImageDrafts] = useState<
    Record<string, string>
  >({});

  const handleAdminError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof UnauthorizedAdminError) {
      setAuthenticated(false);
      setLoginError(
        'Sesi admin berakhir atau tidak valid. Silakan login kembali.',
      );
      return;
    }
    setErrorMsg(err instanceof Error ? err.message : fallback);
  }, []);

  useEffect(() => {
    let mounted = true;
    const checkSession = async () => {
      const token = getStoredAdminToken();
      if (!token) {
        if (mounted) {
          setAuthenticated(false);
          setCheckingAuth(false);
        }
        return;
      }
      try {
        await api.verifyAdminSession();
        if (mounted) setAuthenticated(true);
      } catch {
        api.adminLogout();
        if (mounted) setAuthenticated(false);
      } finally {
        if (mounted) setCheckingAuth(false);
      }
    };
    void checkSession();
    return () => {
      mounted = false;
    };
  }, []);

  const loadOrders = useCallback(
    async (filter = statusFilter, silent = false) => {
      if (!silent) setLoadingOrders(true);
      setErrorMsg(null);
      try {
        const data = await api.getAdminOrders(filter);
        const nextTotal = data.summary.totalOrders;
        if (
          prevTotalOrdersRef.current !== null &&
          nextTotal > prevTotalOrdersRef.current
        ) {
          const diff = nextTotal - prevTotalOrdersRef.current;
          setNewOrderCountBadge((c) => c + diff);
          setNotice(`${diff} pesanan baru masuk ke dapur Mie Jum!`);
          playOrderReadyChime();
        }
        prevTotalOrdersRef.current = nextTotal;
        setOrders(data.orders);
        setSummary(data.summary);
      } catch (err) {
        handleAdminError(err, 'Gagal memuat data pesanan admin');
      } finally {
        if (!silent) setLoadingOrders(false);
      }
    },
    [handleAdminError, statusFilter],
  );

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const data = await api.getAdminMenu();
      setAdminNoodles(data.noodles);
      setAdminToppings(data.toppings);
      setAdminSeasonings(data.seasonings ?? []);
      setNoodleNameDrafts(
        Object.fromEntries(data.noodles.map((n) => [n.id, n.name])),
      );
      setNoodlePriceDrafts(
        Object.fromEntries(data.noodles.map((n) => [n.id, n.basePrice])),
      );
      setNoodleStockDrafts(
        Object.fromEntries(
          data.noodles.map((n) => [
            n.id,
            n.stock === null || n.stock === undefined ? '' : String(n.stock),
          ]),
        ),
      );
      setNoodleDescDrafts(
        Object.fromEntries(data.noodles.map((n) => [n.id, n.description ?? ''])),
      );
      setNoodleImageDrafts(
        Object.fromEntries(data.noodles.map((n) => [n.id, n.imageUrl ?? ''])),
      );
      setToppingNameDrafts(
        Object.fromEntries(data.toppings.map((t) => [t.id, t.name])),
      );
      setToppingPriceDrafts(
        Object.fromEntries(data.toppings.map((t) => [t.id, t.price])),
      );
      setToppingStockDrafts(
        Object.fromEntries(
          data.toppings.map((t) => [
            t.id,
            t.stock === null || t.stock === undefined ? '' : String(t.stock),
          ]),
        ),
      );
      setToppingImageDrafts(
        Object.fromEntries(data.toppings.map((t) => [t.id, t.imageUrl ?? ''])),
      );
    } catch (err) {
      handleAdminError(err, 'Gagal memuat katalog admin');
    } finally {
      setLoadingCatalog(false);
    }
  }, [handleAdminError]);

  const loadSystemStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const status = await api.getAdminSystemStatus();
      setSystemStatus(status);
    } catch {
      // Non-fatal diagnostic banner
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    void loadOrders(statusFilter);
  }, [authenticated, loadOrders, statusFilter]);

  useEffect(() => {
    if (!authenticated || adminTab !== 'orders') return;
    const timer = window.setInterval(() => {
      void loadOrders(statusFilter, true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [adminTab, authenticated, loadOrders, statusFilter]);

  useEffect(() => {
    if (!authenticated) return;
    void loadCatalog();
    void loadSystemStatus();
  }, [authenticated, loadCatalog, loadSystemStatus]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      await api.adminLogin(loginUsername.trim(), loginPassword);
      setLoginPassword('');
      setAuthenticated(true);
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Username atau password admin salah.',
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    api.adminLogout();
    setAuthenticated(false);
    setLoginPassword('');
  };

  const handleStatusChange = async (
    orderId: string,
    nextStatus: OrderStatusType,
  ) => {
    setUpdatingOrderId(orderId);
    setErrorMsg(null);
    setNotice(null);
    setReadyWaActionUrl(null);
    try {
      const updated = await api.updateOrderStatus(orderId, nextStatus);
      const waInfo = updated.waNotification;
      const waStatusSuffix = waInfo
        ? waInfo.sent
          ? ` — Notif WA otomatis terkirim via Fonnte ke ${waInfo.target}!`
          : ` — Fonnte belum terkirim (${waInfo.reason ?? 'cek device Fonnte'}), gunakan tombol WA manual.`
        : '';
      setNotice(
        `Pesanan ${updated.orderCode} diperbarui ke ${STATUS_LABEL[nextStatus]}.${waStatusSuffix}`,
      );
      if (nextStatus === 'COMPLETED') {
        const waUrl = buildCustomerWhatsAppUpdateUrl(updated);
        if (waUrl) {
          setReadyWaActionUrl({
            orderCode: updated.orderCode,
            customerName: updated.customerName,
            url: waUrl,
          });
          if (autoWaOnReady && !waInfo?.sent) {
            window.open(waUrl, '_blank', 'noopener,noreferrer');
          }
        }
      }
      await loadOrders(statusFilter);
    } catch (err) {
      handleAdminError(err, 'Gagal memperbarui status pesanan');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: AdminOrderRecord) => {
    setUpdatingOrderId(order.id);
    setErrorMsg(null);
    setNotice(null);
    try {
      await api.deleteAdminOrder(order.id);
      setNotice(`Pesanan ${order.orderCode} dihapus dari daftar admin.`);
      await loadOrders(statusFilter);
    } catch (err) {
      handleAdminError(err, 'Gagal menghapus pesanan');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleClearAllOrders = async () => {
    setResettingOrders(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await api.clearAdminOrders();
      prevTotalOrdersRef.current = 0;
      setConfirmResetOrders(false);
      setNotice(
        `${res.deletedCount} data pesanan uji coba dihapus. Catatan uang masuk di-reset ke Rp 0.`,
      );
      await loadOrders('ALL');
    } catch (err) {
      handleAdminError(err, 'Gagal mereset data pesanan');
    } finally {
      setResettingOrders(false);
    }
  };

  const handleUploadImage = async (
    key: string,
    file: File | undefined,
    onDone: (imageUrl: string) => void,
  ) => {
    if (!file) return;
    setUploadingImageKey(key);
    setErrorMsg(null);
    try {
      const res = await api.uploadAdminImage(file);
      onDone(res.imageUrl);
      setNotice('Foto produk berhasil diunggah!');
    } catch (err) {
      handleAdminError(err, 'Gagal mengunggah foto produk');
    } finally {
      setUploadingImageKey(null);
    }
  };

  const handleCreateNoodle = async (e: FormEvent) => {
    e.preventDefault();
    if (!newNoodleName.trim()) return;
    setSavingNoodle(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const slug = toSlug(newNoodleName) || `mie-${Date.now()}`;
      const created = await api.createNoodle({
        name: newNoodleName.trim(),
        slug,
        basePrice: Number(newNoodlePrice),
        stock: parseStockInput(newNoodleStock),
        description: newNoodleDesc.trim() || undefined,
        imageUrl: newNoodleImageUrl.trim() || undefined,
        isAvailable: true,
      });
      setNewNoodleName('');
      setNewNoodlePrice(18000);
      setNewNoodleStock('');
      setNewNoodleDesc('');
      setNewNoodleImageUrl('');
      setNotice(`Menu "${created.name}" beserta fotonya berhasil ditambahkan.`);
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menambah varian mie');
    } finally {
      setSavingNoodle(false);
    }
  };

  const handleToggleNoodle = async (noodle: NoodleBase) => {
    try {
      await api.updateNoodle(noodle.id, { isAvailable: !noodle.isAvailable });
      setNotice(
        `${noodle.name} ${!noodle.isAvailable ? 'diaktifkan' : 'dinonaktifkan'}.`,
      );
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal mengubah status mie');
    }
  };

  const handleSaveNoodle = async (noodle: NoodleBase) => {
    const nextName = (noodleNameDrafts[noodle.id] ?? noodle.name).trim() || noodle.name;
    const nextPrice = Number(noodlePriceDrafts[noodle.id] ?? noodle.basePrice);
    const nextStock = parseStockInput(noodleStockDrafts[noodle.id] ?? '');
    const nextDesc = (noodleDescDrafts[noodle.id] ?? noodle.description ?? '').trim();
    const nextImage = (noodleImageDrafts[noodle.id] ?? noodle.imageUrl ?? '').trim();
    try {
      await api.updateNoodle(noodle.id, {
        name: nextName,
        basePrice: nextPrice,
        stock: nextStock,
        description: nextDesc || undefined,
        imageUrl: nextImage || undefined,
      });
      setNotice(
        `Menu "${nextName}" diperbarui (${formatRupiah(nextPrice)}${nextStock === null ? ', stok tanpa batas' : `, stok ${nextStock}`}).`,
      );
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menyimpan perubahan menu');
    }
  };

  const handleDeleteNoodle = async (noodle: NoodleBase) => {
    try {
      const res = await api.deleteNoodle(noodle.id);
      setNotice(
        res.archived
          ? `${noodle.name} memiliki riwayat pesanan sehingga diarsipkan (nonaktif).`
          : `${noodle.name} dihapus permanen.`,
      );
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menghapus varian mie');
    }
  };

  const handleCreateTopping = async (e: FormEvent) => {
    e.preventDefault();
    if (!newToppingName.trim()) return;
    setSavingTopping(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const slug = toSlug(newToppingName) || `topping-${Date.now()}`;
      const created = await api.createTopping({
        name: newToppingName.trim(),
        slug,
        price: Number(newToppingPrice),
        stock: parseStockInput(newToppingStock),
        model3dUrl: `/models/topping-${slug}.glb`,
        imageUrl: newToppingImageUrl.trim() || undefined,
        posX: 0,
        posY: 0.25,
        posZ: 0,
        isAvailable: true,
      });
      setNewToppingName('');
      setNewToppingPrice(5000);
      setNewToppingStock('');
      setNewToppingImageUrl('');
      setNotice(`Topping "${created.name}" berhasil ditambahkan.`);
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menambah topping');
    } finally {
      setSavingTopping(false);
    }
  };

  const handleToggleTopping = async (topping: Topping) => {
    try {
      await api.updateTopping(topping.id, { isAvailable: !topping.isAvailable });
      setNotice(
        `${topping.name} ${!topping.isAvailable ? 'diaktifkan' : 'dinonaktifkan'}.`,
      );
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal mengubah status topping');
    }
  };

  const handleSaveTopping = async (topping: Topping) => {
    const nextName =
      (toppingNameDrafts[topping.id] ?? topping.name).trim() || topping.name;
    const nextPrice = Number(toppingPriceDrafts[topping.id] ?? topping.price);
    const nextStock = parseStockInput(toppingStockDrafts[topping.id] ?? '');
    const nextImage = (toppingImageDrafts[topping.id] ?? topping.imageUrl ?? '').trim();
    try {
      await api.updateTopping(topping.id, {
        name: nextName,
        price: nextPrice,
        stock: nextStock,
        imageUrl: nextImage || undefined,
      });
      setNotice(
        `Topping "${nextName}" diperbarui menjadi ${formatRupiah(nextPrice)}${nextStock === null ? '' : ` (stok ${nextStock})`}.`,
      );
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menyimpan perubahan topping');
    }
  };

  const handleDeleteTopping = async (topping: Topping) => {
    try {
      const res = await api.deleteTopping(topping.id);
      setNotice(
        res.archived
          ? `${topping.name} pernah dipesan sehingga dinonaktifkan (arsip).`
          : `${topping.name} dihapus dari menu.`,
      );
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menghapus topping');
    }
  };

  const handleCreateBumbu = async (e: FormEvent) => {
    e.preventDefault();
    if (!newBumbuName.trim()) return;
    setSavingBumbu(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const created = await api.createSeasoning({
        name: newBumbuName.trim(),
        description: newBumbuNote.trim() || 'Racikan bumbu & minyak tambahan.',
        forNoodles: newBumbuFor.trim() || 'Semua Varian Mie',
      });
      setNotice(
        `Bumbu "${created.name}" disimpan ke database & langsung tampil di web pelanggan.`,
      );
      setNewBumbuName('');
      setNewBumbuNote('');
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menambah bumbu');
    } finally {
      setSavingBumbu(false);
    }
  };

  const handleDeleteBumbu = async (bumbu: SeasoningItem) => {
    try {
      await api.deleteSeasoning(bumbu.id);
      setNotice(`Bumbu "${bumbu.name}" dihapus dari database.`);
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal menghapus bumbu');
    }
  };

  const handleResetBumbu = async () => {
    try {
      await api.resetSeasonings();
      setNotice('Daftar bumbu di database dikembalikan ke default Mie Jum.');
      await Promise.all([loadCatalog(), onMenuMutated()]);
    } catch (err) {
      handleAdminError(err, 'Gagal mereset bumbu default');
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="rounded-2xl bg-stone-900/90 border border-stone-800 px-6 py-5 text-sm text-stone-300">
          Memeriksa sesi admin...
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl bg-stone-900/95 border border-stone-800 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-1.5 text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-400 mx-auto mb-1">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-6 h-6"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-400">
              Portal Khusus Pengelola
            </p>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Login Admin Mie Jum
            </h2>
            <p className="text-xs text-stone-400">
              Masuk untuk mengelola menu, memantau uang masuk, dan memperbarui status pesanan.
            </p>
          </div>

          {loginError && (
            <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-3.5 py-2.5 text-xs text-red-200">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-stone-300">
                Email atau Username Admin
              </span>
              <input
                type="text"
                required
                autoComplete="username"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="admin@miejum.com atau admin"
                className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-stone-300">Password</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Masukkan password admin"
                className="w-full rounded-xl bg-stone-950 border border-stone-700 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-50 text-stone-950 font-bold text-sm transition cursor-pointer shadow-lg shadow-amber-500/20"
            >
              {loggingIn ? 'Memverifikasi...' : 'Masuk ke Dashboard Admin'}
            </button>
          </form>

          {onBackToStore && (
            <div className="pt-2 border-t border-stone-800/80 text-center">
              <button
                type="button"
                onClick={onBackToStore}
                className="text-xs font-semibold text-stone-400 hover:text-amber-300 transition cursor-pointer"
              >
                ← Kembali ke Halaman Pelanggan Mie Jum
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header Admin (2 baris terstruktur agar rapi di semua ukuran layar) */}
      <div className="space-y-4 border-b border-stone-800 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-400">
              Panel Pengelola Mie Jum
            </p>
            <h2 className="text-2xl font-bold text-white tracking-tight mt-0.5">
              Dashboard Admin
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildStoreGeneralWhatsAppUrl(
                'Halo Admin Mie Jum, cek pesanan masuk.',
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-semibold transition whitespace-nowrap"
            >
              WhatsApp Toko
            </a>

            {onBackToStore && (
              <button
                type="button"
                onClick={onBackToStore}
                className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
              >
                ← Web Pelanggan
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-400/40 text-red-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
            >
              Keluar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-stone-900 p-1 border border-stone-800">
            <button
              type="button"
              onClick={() => setAdminTab('orders')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                adminTab === 'orders'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              Pesanan &amp; Uang Masuk
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('catalog')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                adminTab === 'catalog'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              Kelola Menu, Topping &amp; Bumbu
            </button>
          </div>

          {adminTab === 'orders' && summary.totalOrders > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {confirmResetOrders ? (
                <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-red-950/70 border border-red-500/40 text-xs">
                  <span className="text-red-200 font-medium">
                    Hapus semua {summary.totalOrders} riwayat pesanan?
                  </span>
                  <button
                    type="button"
                    disabled={resettingOrders}
                    onClick={() => void handleClearAllOrders()}
                    className="px-2.5 py-1 rounded-lg bg-red-500 hover:bg-red-400 text-white font-bold cursor-pointer"
                  >
                    {resettingOrders ? 'Menghapus...' : 'Ya, Reset ke Rp 0'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOrders(false)}
                    className="px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetOrders(true)}
                  className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-red-950/50 border border-stone-800 hover:border-red-500/40 text-stone-300 hover:text-red-200 text-xs font-semibold transition cursor-pointer"
                >
                  Bersihkan Data Uji Coba (Reset Rp 0)
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-500/40 text-red-200 text-sm">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>{notice}</span>
          {readyWaActionUrl && (
            <a
              href={readyWaActionUrl.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs transition"
            >
              📲 Kirim Notif WA ke {readyWaActionUrl.customerName}
            </a>
          )}
        </div>
      )}

      {/* Ringkasan Koneksi Sistem Produksi (Midtrans & Fonnte) */}
      <div className="p-3.5 rounded-2xl bg-[#141210] border border-stone-800/90 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-900 border border-stone-800">
            <span className="text-stone-400">Midtrans:</span>
            <span
              className={`font-bold ${
                systemStatus?.midtransMode === 'PRODUCTION'
                  ? 'text-emerald-300'
                  : 'text-amber-300'
              }`}
            >
              {systemStatus?.midtransMode ?? 'SANDBOX'}
            </span>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-900 border border-stone-800">
            <span
              className={`h-2 w-2 rounded-full ${
                systemStatus?.fonnte.connected
                  ? 'bg-emerald-400'
                  : 'bg-red-400'
              }`}
            />
            <span className="text-stone-400">Fonnte WA:</span>
            <span
              className={`font-bold ${
                systemStatus?.fonnte.connected
                  ? 'text-emerald-300'
                  : 'text-amber-300'
              }`}
            >
              {systemStatus
                ? systemStatus.fonnte.connected
                  ? `Terhubung${systemStatus.fonnte.device ? ` (${systemStatus.fonnte.device})` : ''}`
                  : systemStatus.fonnte.label
                : 'Memeriksa...'}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={checkingStatus}
          onClick={() => void loadSystemStatus()}
          className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 font-semibold cursor-pointer"
        >
          {checkingStatus ? 'Mengecek...' : 'Cek Koneksi'}
        </button>
      </div>

      {/* Ringkasan Uang Masuk (Bahasa Sederhana & Jelas Asalnya) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#141210] border border-emerald-500/35">
          <div className="text-xs font-semibold text-stone-300">
            Total Uang Masuk (Lunas)
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-1 tabular-nums">
            {formatRupiah(summary.totalRevenuePaid)}
          </div>
          <div className="text-[11px] text-stone-400 mt-1 leading-snug">
            Dari {summary.paidCount + summary.cookingCount + summary.completedCount}{' '}
            pesanan lunas / dimasak / selesai
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#141210] border border-amber-500/30">
          <div className="text-xs font-semibold text-stone-300">
            Uang Masuk Hari Ini
          </div>
          <div className="text-2xl font-black text-amber-400 mt-1 tabular-nums">
            {formatRupiah(summary.todayRevenue)}
          </div>
          <div className="text-[11px] text-stone-400 mt-1">
            Total semua pesanan tercatat: {summary.totalOrders}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#141210] border border-stone-800">
          <div className="text-xs font-semibold text-stone-300">
            Belum Dibayar
          </div>
          <div className="text-2xl font-black text-amber-300 mt-1 tabular-nums">
            {formatRupiah(summary.pendingRevenue)}
          </div>
          <div className="text-[11px] text-stone-400 mt-1">
            {summary.pendingCount} pesanan menunggu bayar
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#141210] border border-stone-800">
          <div className="text-xs font-semibold text-stone-300">
            Antrian Dapur Chef
          </div>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-xl font-black text-sky-300 tabular-nums">
              {summary.cookingCount} dimasak
            </span>
            <span className="text-xl font-black text-teal-300 tabular-nums">
              {summary.completedCount} matang
            </span>
          </div>
          <div className="text-[11px] text-stone-400 mt-1">
            {summary.cancelledCount} dibatalkan / kedaluwarsa
          </div>
        </div>
      </div>

      {adminTab === 'orders' ? (
        <section className="space-y-4">
          {/* Filter & Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    statusFilter === opt.value
                      ? 'bg-amber-500 text-stone-950 border-amber-400'
                      : 'bg-stone-900 border-stone-800 text-stone-300 hover:border-stone-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoWaOnReady}
                  onChange={(e) => setAutoWaOnReady(e.target.checked)}
                  className="accent-emerald-500 rounded cursor-pointer"
                />
                <span>Auto-buka WA pembeli saat Matang</span>
              </label>
              {newOrderCountBadge > 0 && (
                <button
                  type="button"
                  onClick={() => setNewOrderCountBadge(0)}
                  className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold animate-pulse cursor-pointer"
                >
                  🔔 {newOrderCountBadge} Pesanan Baru
                </button>
              )}
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-stone-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Auto-sync 8 dtk
              </span>
              <button
                type="button"
                disabled={orders.length === 0}
                onClick={() => {
                  exportOrdersToCsv(orders);
                  setNotice(
                    `Laporan CSV berisi ${orders.length} pesanan berhasil diunduh.`,
                  );
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 border border-emerald-400/40 text-xs font-semibold text-emerald-200 cursor-pointer"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewOrderCountBadge(0);
                  void loadOrders(statusFilter);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-stone-200 cursor-pointer"
              >
                Muat Ulang
              </button>
            </div>
          </div>

          {loadingOrders ? (
            <p className="text-sm text-stone-400">Memuat daftar pesanan...</p>
          ) : orders.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#141210] border border-stone-800 text-center text-sm text-stone-400">
              Belum ada pesanan masuk pada filter ini.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const customerWaUrl = buildCustomerWhatsAppUpdateUrl(order);
                const isBusy = updatingOrderId === order.id;

                return (
                  <div
                    key={order.id}
                    className="p-4 rounded-2xl bg-[#141210] border border-stone-800 space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-stone-800/80 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-white">
                          {order.orderCode}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            STATUS_BADGE[order.status]
                          }`}
                        >
                          {STATUS_LABEL[order.status]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-[11px] text-stone-300">
                          {ORDER_TYPE_LABEL[order.orderType] ?? order.orderType}
                        </span>
                        <span className="text-xs text-stone-400">
                          {formatDateTime(order.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-col sm:items-end gap-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              order.status === 'PAID' ||
                              order.status === 'COOKING' ||
                              order.status === 'COMPLETED'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                                : 'bg-stone-800 text-stone-400 border border-stone-700'
                            }`}
                          >
                            {order.status === 'PAID' ||
                            order.status === 'COOKING' ||
                            order.status === 'COMPLETED'
                              ? '✓ Masuk Omzet'
                              : 'Belum Masuk Omzet'}
                          </span>
                          <span className="text-lg font-black text-amber-400 tabular-nums">
                            {formatRupiah(order.totalAmount)}
                          </span>
                        </div>
                        {order.paidAt && (
                          <div className="text-[10px] text-emerald-300">
                            Lunas pada: {formatDateTime(order.paidAt)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Detail Pelanggan & Item */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                      <div className="lg:col-span-4 space-y-1 text-stone-300">
                        <div>
                          <span className="text-stone-400">Pemesan:</span>{' '}
                          <strong className="text-white">
                            {order.customerName}
                          </strong>
                        </div>
                        {order.customerPhone && (
                          <div>
                            <span className="text-stone-400">HP/WA:</span>{' '}
                            {order.customerPhone}
                          </div>
                        )}
                        {order.deliveryAddress && (
                          <div>
                            <span className="text-stone-400">Alamat:</span>{' '}
                            <span className="text-stone-200">
                              {order.deliveryAddress}
                            </span>
                            {(order.deliveryFee ?? 0) > 0 && (
                              <span className="ml-1.5 text-[11px] text-amber-300 font-semibold">
                                (Ongkir {formatRupiah(order.deliveryFee ?? 0)})
                              </span>
                            )}
                          </div>
                        )}
                        {order.tableOrNotes && (
                          <div>
                            <span className="text-stone-400">Catatan/Bumbu:</span>{' '}
                            <span className="text-amber-200">
                              {order.tableOrNotes}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="lg:col-span-8 space-y-1.5">
                        {order.items.map((item) => (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-xl bg-stone-950/80 border border-stone-800/80 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold text-white">
                                {item.noodleBase.name}
                              </span>{' '}
                              <span className="text-amber-300 font-semibold">
                                × {item.quantity}
                              </span>{' '}
                              <span className="text-stone-400">
                                (Pedas {item.spicyLevel}/5)
                              </span>
                              {item.toppings.length > 0 && (
                                <div className="text-[11px] text-stone-400 mt-0.5">
                                  Topping:{' '}
                                  <span className="text-stone-200">
                                    {item.toppings
                                      .map((t) =>
                                        t.quantity > 1
                                          ? `${t.topping.name} ×${t.quantity}`
                                          : t.topping.name,
                                      )
                                      .join(', ')}
                                  </span>
                                </div>
                              )}
                            </div>
                            <span className="font-bold text-stone-200 tabular-nums">
                              {formatRupiah(item.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Tombol Pengelolaan Langkah Demi Langkah */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-800/80">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {order.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleStatusChange(order.id, 'PAID')
                              }
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-stone-950 font-bold text-xs cursor-pointer"
                            >
                              1. Terima Pembayaran (Lunas)
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleStatusChange(order.id, 'COOKING')
                              }
                              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 font-semibold text-xs cursor-pointer"
                            >
                              Langsung Masak
                            </button>
                          </>
                        )}

                        {order.status === 'PAID' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleStatusChange(order.id, 'COOKING')
                            }
                            className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-stone-950 font-bold text-xs cursor-pointer"
                          >
                            2. Mulai Masak di Dapur
                          </button>
                        )}

                        {order.status === 'COOKING' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleStatusChange(order.id, 'COMPLETED')
                            }
                            className="px-3.5 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 disabled:opacity-50 text-stone-950 font-bold text-xs cursor-pointer"
                          >
                            3. Tandai Matang (Notif Pembeli)
                          </button>
                        )}

                        {order.status === 'COMPLETED' && (
                          <span className="px-3 py-1.5 rounded-lg bg-teal-500/15 border border-teal-400/35 text-teal-200 font-semibold text-xs">
                            ✓ Matang &amp; Pembeli Sudah Dinotifikasi
                          </span>
                        )}

                        {order.status !== 'CANCELLED' &&
                          order.status !== 'COMPLETED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleStatusChange(order.id, 'CANCELLED')
                              }
                              className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 border border-red-400/30 text-red-300 font-semibold text-xs cursor-pointer"
                            >
                              Batalkan
                            </button>
                          )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => printKitchenReceipt(order)}
                          className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 font-semibold text-xs cursor-pointer transition"
                        >
                          Cetak Struk
                        </button>
                        {customerWaUrl && (
                          <a
                            href={customerWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition"
                          >
                            Kabari WA Pelanggan
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteOrder(order)}
                          className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-red-950/70 border border-stone-800 hover:border-red-500/40 text-stone-400 hover:text-red-200 font-semibold text-xs cursor-pointer transition"
                          title="Hapus pesanan ini"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* Tab 2: Kelola Menu Mie, Foto Produk, Harga, Topping & Bumbu */
        <div className="space-y-8">
          {/* 1. Kelola Varian Mie + Upload Foto + Ubah Harga/Nama/Deskripsi */}
          <section className="p-4 sm:p-5 rounded-2xl bg-[#141210] border border-stone-800 space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">
                Kelola Menu Mie &amp; Foto Produk ({adminNoodles.length})
              </h3>
              <p className="text-xs text-stone-400 mt-0.5">
                Tambah menu baru dengan foto produk dari HP/komputer, atau ubah nama, harga, deskripsi, dan foto menu yang sudah ada.
              </p>
            </div>

            <form
              onSubmit={handleCreateNoodle}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3.5 rounded-xl bg-stone-950/70 border border-stone-800"
            >
              <div className="sm:col-span-4 flex items-center gap-3">
                <SignatureBowlThumb
                  slug={toSlug(newNoodleName) || 'baru'}
                  name={newNoodleName.trim() || 'Menu Baru'}
                  imageUrl={newNoodleImageUrl || undefined}
                  className="h-14 w-14 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <label className="block text-xs text-stone-400 mb-1">
                    Nama Menu Mie Baru
                  </label>
                  <input
                    type="text"
                    required
                    value={newNoodleName}
                    onChange={(e) => setNewNoodleName(e.target.value)}
                    placeholder="Contoh: Mie Goreng Chili Padi"
                    className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-400 mb-1">
                  Harga (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={newNoodlePrice}
                  onChange={(e) => setNewNoodlePrice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-stone-400 mb-1">
                  Stok
                </label>
                <input
                  type="number"
                  min={0}
                  value={newNoodleStock}
                  onChange={(e) => setNewNoodleStock(e.target.value)}
                  placeholder="∞"
                  title="Kosongkan untuk stok tanpa batas"
                  className="w-full px-2.5 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-400 mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  value={newNoodleDesc}
                  onChange={(e) => setNewNoodleDesc(e.target.value)}
                  placeholder="Mie kenyal pedas..."
                  className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                />
              </div>
              <div className="sm:col-span-3 space-y-1.5">
                <label className="block text-xs text-stone-400">
                  Foto Produk
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-amber-300 cursor-pointer">
                    <span>
                      {uploadingImageKey === 'new-noodle'
                        ? 'Mengunggah...'
                        : 'Pilih Foto'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e: ChangeEvent<HTMLInputElement>) => {
                        void handleUploadImage(
                          'new-noodle',
                          e.target.files?.[0],
                          (url) => setNewNoodleImageUrl(url),
                        );
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={savingNoodle || uploadingImageKey === 'new-noodle'}
                    className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-bold text-xs cursor-pointer"
                  >
                    {savingNoodle ? 'Menyimpan...' : '+ Tambah Menu'}
                  </button>
                </div>
              </div>
            </form>

            {loadingCatalog ? (
              <p className="text-xs text-stone-400">Memuat varian mie...</p>
            ) : (
              <div className="space-y-3">
                {adminNoodles.map((noodle) => {
                  const previewImg = noodleImageDrafts[noodle.id] ?? noodle.imageUrl ?? '';
                  return (
                    <div
                      key={noodle.id}
                      className="p-3.5 rounded-xl bg-stone-950/60 border border-stone-800 space-y-3"
                    >
                      <div className="flex flex-col md:flex-row md:items-center gap-3">
                        <div className="flex items-center gap-3 shrink-0">
                          <SignatureBowlThumb
                            slug={noodle.slug}
                            name={noodle.name}
                            imageUrl={previewImg || undefined}
                            className="h-16 w-16 shrink-0"
                          />
                          <label className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[11px] font-semibold text-amber-200 cursor-pointer">
                            {uploadingImageKey === `noodle-${noodle.id}`
                              ? 'Mengunggah...'
                              : 'Ganti Foto'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                                void handleUploadImage(
                                  `noodle-${noodle.id}`,
                                  e.target.files?.[0],
                                  (url) =>
                                    setNoodleImageDrafts((prev) => ({
                                      ...prev,
                                      [noodle.id]: url,
                                    })),
                                );
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>

                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] text-stone-400 mb-1">
                              Nama Menu{' '}
                              <span
                                className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  noodle.isAvailable
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-stone-800 text-stone-400'
                                }`}
                              >
                                {noodle.isAvailable ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </label>
                            <input
                              type="text"
                              value={noodleNameDrafts[noodle.id] ?? noodle.name}
                              onChange={(e) =>
                                setNoodleNameDrafts((prev) => ({
                                  ...prev,
                                  [noodle.id]: e.target.value,
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-xs text-white"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-stone-400 mb-1">
                              Harga (Rp)
                            </label>
                            <input
                              type="number"
                              step={500}
                              min={0}
                              value={
                                noodlePriceDrafts[noodle.id] ?? noodle.basePrice
                              }
                              onChange={(e) =>
                                setNoodlePriceDrafts((prev) => ({
                                  ...prev,
                                  [noodle.id]: Number(e.target.value),
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-xs text-amber-300 font-bold"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-stone-400 mb-1">
                              Stok Harian
                            </label>
                            <input
                              type="number"
                              min={0}
                              placeholder="∞"
                              value={noodleStockDrafts[noodle.id] ?? ''}
                              onChange={(e) =>
                                setNoodleStockDrafts((prev) => ({
                                  ...prev,
                                  [noodle.id]: e.target.value,
                                }))
                              }
                              className={`w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border text-xs font-bold ${
                                noodle.stock === 0
                                  ? 'border-red-500/60 text-red-300'
                                  : 'border-stone-700 text-stone-200'
                              }`}
                            />
                          </div>

                          <div className="sm:col-span-4">
                            <label className="block text-[11px] text-stone-400 mb-1">
                              Deskripsi
                            </label>
                            <input
                              type="text"
                              value={
                                noodleDescDrafts[noodle.id] ??
                                noodle.description ??
                                ''
                              }
                              onChange={(e) =>
                                setNoodleDescDrafts((prev) => ({
                                  ...prev,
                                  [noodle.id]: e.target.value,
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-xs text-stone-200"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-stone-800/70">
                        <button
                          type="button"
                          onClick={() => void handleSaveNoodle(noodle)}
                          className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                        >
                          Simpan Menu &amp; Harga
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleNoodle(noodle)}
                          className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold cursor-pointer"
                        >
                          {noodle.isAvailable ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNoodle(noodle)}
                          className="px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 text-xs font-semibold cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Kelola Topping + Foto + Harga */}
          <section className="p-4 sm:p-5 rounded-2xl bg-[#141210] border border-stone-800 space-y-4">
            <h3 className="text-base font-bold text-white">
              Kelola Topping, Foto &amp; Harga ({adminToppings.length})
            </h3>

            <form
              onSubmit={handleCreateTopping}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3.5 rounded-xl bg-stone-950/70 border border-stone-800"
            >
              <div className="sm:col-span-5 flex items-center gap-3">
                <ToppingThumb
                  slug={toSlug(newToppingName) || 'admin-preview'}
                  name={newToppingName.trim() || 'Topping'}
                  imageUrl={newToppingImageUrl || undefined}
                  className="h-12 w-12"
                />
                <div className="flex-1 min-w-0">
                  <label className="block text-xs text-stone-400 mb-1">
                    Nama Topping Baru
                  </label>
                  <input
                    type="text"
                    required
                    value={newToppingName}
                    onChange={(e) => setNewToppingName(e.target.value)}
                    placeholder="Contoh: Keju Mozzarella, Bakso"
                    className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-400 mb-1">
                  Harga (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={newToppingPrice}
                  onChange={(e) => setNewToppingPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-stone-400 mb-1">
                  Stok
                </label>
                <input
                  type="number"
                  min={0}
                  value={newToppingStock}
                  onChange={(e) => setNewToppingStock(e.target.value)}
                  placeholder="∞"
                  title="Kosongkan untuk stok tanpa batas"
                  className="w-full px-2.5 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                />
              </div>
              <div className="sm:col-span-4 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-amber-300 cursor-pointer">
                  <span>
                    {uploadingImageKey === 'new-topping'
                      ? 'Mengunggah...'
                      : 'Foto (Opsional)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      void handleUploadImage(
                        'new-topping',
                        e.target.files?.[0],
                        (url) => setNewToppingImageUrl(url),
                      );
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingTopping || uploadingImageKey === 'new-topping'}
                  className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-bold text-xs cursor-pointer"
                >
                  {savingTopping ? 'Menyimpan...' : '+ Tambah Topping'}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {adminToppings.map((topping) => {
                const topImg = toppingImageDrafts[topping.id] ?? topping.imageUrl ?? '';
                return (
                  <div
                    key={topping.id}
                    className="p-3 rounded-xl bg-stone-950/60 border border-stone-800 space-y-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <ToppingThumb
                        slug={topping.slug}
                        name={topping.name}
                        imageUrl={topImg || undefined}
                        className="h-11 w-11"
                      />
                      <div className="flex-1 grid grid-cols-12 gap-2">
                        <div className="col-span-5">
                          <input
                            type="text"
                            value={toppingNameDrafts[topping.id] ?? topping.name}
                            onChange={(e) =>
                              setToppingNameDrafts((prev) => ({
                                ...prev,
                                [topping.id]: e.target.value,
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-xs text-white font-semibold"
                          />
                        </div>
                        <div className="col-span-4">
                          <input
                            type="number"
                            step={500}
                            min={0}
                            value={toppingPriceDrafts[topping.id] ?? topping.price}
                            onChange={(e) =>
                              setToppingPriceDrafts((prev) => ({
                                ...prev,
                                [topping.id]: Number(e.target.value),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-xs text-amber-300 font-bold"
                          />
                        </div>
                        <div className="col-span-3">
                          <input
                            type="number"
                            min={0}
                            placeholder="Stok ∞"
                            title="Stok harian (kosong = tanpa batas)"
                            value={toppingStockDrafts[topping.id] ?? ''}
                            onChange={(e) =>
                              setToppingStockDrafts((prev) => ({
                                ...prev,
                                [topping.id]: e.target.value,
                              }))
                            }
                            className={`w-full px-2 py-1.5 rounded-lg bg-stone-900 border text-xs font-bold ${
                              topping.stock === 0
                                ? 'border-red-500/60 text-red-300'
                                : 'border-stone-700 text-stone-200'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-stone-800/70">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            topping.isAvailable
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-stone-800 text-stone-400'
                          }`}
                        >
                          {topping.isAvailable ? 'Aktif' : 'Off'}
                        </span>
                        <label className="px-2 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-200 text-[11px] font-semibold cursor-pointer">
                          {uploadingImageKey === `topping-${topping.id}`
                            ? 'Upload...'
                            : 'Ganti Foto'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e: ChangeEvent<HTMLInputElement>) => {
                              void handleUploadImage(
                                `topping-${topping.id}`,
                                e.target.files?.[0],
                                (url) =>
                                  setToppingImageDrafts((prev) => ({
                                    ...prev,
                                    [topping.id]: url,
                                  })),
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleSaveTopping(topping)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-bold cursor-pointer"
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleTopping(topping)}
                          className="px-2 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-semibold cursor-pointer"
                        >
                          {topping.isAvailable ? 'Off' : 'On'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTopping(topping)}
                          className="px-2 py-1 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 text-[11px] font-semibold cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Kelola Bumbu-Bumbu */}
          <section className="p-5 rounded-2xl bg-[#141210] border border-stone-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Kelola Bumbu &amp; Minyak ({adminSeasonings.length})
              </h3>
              <button
                type="button"
                onClick={() => void handleResetBumbu()}
                className="text-xs text-amber-400 hover:text-amber-300 underline cursor-pointer"
              >
                Reset Bumbu Default
              </button>
            </div>

            <form
              onSubmit={handleCreateBumbu}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3.5 rounded-xl bg-stone-950/70 border border-stone-800"
            >
              <div className="sm:col-span-4 flex items-center gap-2.5">
                <img
                  src={getSeasoningImageUrl(newBumbuName)}
                  alt="Preview bumbu"
                  className="h-10 w-10 rounded-lg bg-stone-900 border border-stone-700 object-contain p-1 shrink-0"
                />
                <div className="flex-1">
                  <label className="block text-xs text-stone-400 mb-1">
                    Nama Bumbu / Minyak
                  </label>
                  <input
                    type="text"
                    required
                    value={newBumbuName}
                    onChange={(e) => setNewBumbuName(e.target.value)}
                    placeholder="Contoh: Minyak Bawang Hitam"
                    className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                  />
                </div>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-stone-400 mb-1">
                  Cocok Untuk
                </label>
                <input
                  type="text"
                  value={newBumbuFor}
                  onChange={(e) => setNewBumbuFor(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-stone-400 mb-1">
                  Keterangan
                </label>
                <input
                  type="text"
                  value={newBumbuNote}
                  onChange={(e) => setNewBumbuNote(e.target.value)}
                  placeholder="Gurih wangi khas..."
                  className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingBumbu}
                  className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-bold text-xs cursor-pointer"
                >
                  {savingBumbu ? 'Menyimpan...' : '+ Tambah Bumbu'}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {adminSeasonings.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-stone-950/60 border border-stone-800 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={b.imageSrc}
                      alt={b.name}
                      className="h-10 w-10 rounded-lg bg-stone-900 border border-stone-800 object-contain p-1 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {b.name}
                      </div>
                      <div className="text-[10px] text-amber-300">
                        {b.forNoodles}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBumbu(b)}
                    className="px-2 py-1 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Hapus
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
