import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AdminPage } from './components/AdminPage';
import { AllMenuPage, type QuickOrderInput } from './components/AllMenuPage';
import { IntroSplash } from './components/IntroSplash';
import { MieJumLogo } from './components/MieJumLogo';
import {
  NoodleShowcase,
  SignatureBowlThumb,
  ToppingThumb,
} from './components/NoodleShowcase';
import { OrdersHistoryPage } from './components/OrdersHistoryPage';
import { getNoodleRecipeVisual } from './data/menuRecipes';
import {
  DEFAULT_SEASONINGS,
  type SeasoningItem,
} from './data/seasonings';
import { api } from './services/api';
import type {
  CartItem,
  NoodleBase,
  OrderResponse,
  OrderTypeInput,
  Topping,
} from './types/menu';
import {
  DELIVERY_ZONES,
  getDeliveryFee,
  isValidIndonesianPhone,
  type DeliveryZoneKey,
} from './utils/delivery';
import {
  playOrderReadyChime,
  requestOrderNotificationPermission,
  sendBrowserNotification,
} from './utils/notifications';
import {
  buildStoreGeneralWhatsAppUrl,
  buildStoreWhatsAppCartUrl,
  buildStoreWhatsAppOrderUrl,
} from './utils/whatsapp';

declare global {
  interface Window {
    snap?: {
      pay: (
        snapToken: string,
        callbacks?: {
          onSuccess?: (result: unknown) => void;
          onPending?: (result: unknown) => void;
          onError?: (result: unknown) => void;
          onClose?: () => void;
        },
      ) => void;
    };
  }
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

const SEASONINGS_STORAGE_KEY = 'mie_jum_seasonings_v1';
const MY_ORDERS_STORAGE_KEY = 'mie_jum_my_orders_v1';
const CART_STORAGE_KEY = 'mie_jum_cart_v1';

function loadStoredSeasonings(): SeasoningItem[] {
  if (typeof window === 'undefined') return DEFAULT_SEASONINGS;
  try {
    const raw = window.localStorage.getItem(SEASONINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SEASONINGS;
    const parsed = JSON.parse(raw) as SeasoningItem[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_SEASONINGS;
  } catch {
    return DEFAULT_SEASONINGS;
  }
}

function loadStoredOrders(): OrderResponse[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MY_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OrderResponse[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isAdminPathname() {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.startsWith('/admin');
}

export function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(isAdminPathname);
  const [showIntro, setShowIntro] = useState<boolean>(() => !isAdminPathname());
  const [activeView, setActiveView] = useState<
    'all-menu' | 'builder' | 'orders'
  >('all-menu');
  const [noodles, setNoodles] = useState<NoodleBase[]>([]);
  const [toppings, setToppings] = useState<Topping[]>([]);
  const [seasonings, setSeasonings] = useState<SeasoningItem[]>(
    loadStoredSeasonings,
  );
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Mulai dari mangkok kosong
  const [isEmptyBowl, setIsEmptyBowl] = useState<boolean>(true);
  const [showFinalDish, setShowFinalDish] = useState<boolean>(false);
  const [selectedNoodleId, setSelectedNoodleId] = useState<string>('');
  const [selectedToppingCounts, setSelectedToppingCounts] = useState<
    Record<string, number>
  >({});
  const [selectedSeasoningIds, setSelectedSeasoningIds] = useState<string[]>(
    [],
  );
  const [spicyLevel, setSpicyLevel] = useState<number>(2);
  const [quantity, setQuantity] = useState<number>(1);

  // Data pelanggan & pesanan
  const [customerName, setCustomerName] = useState('Riski');
  const [customerPhone, setCustomerPhone] = useState('081234567890');
  const [orderType, setOrderType] = useState<OrderTypeInput>('DINE_IN');
  const [tableOrNotes, setTableOrNotes] = useState('Meja 01');
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZoneKey>('NEAR');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [activeOrder, setActiveOrder] = useState<OrderResponse | null>(null);
  const [myOrders, setMyOrders] = useState<OrderResponse[]>(loadStoredOrders);
  const [readyAlertOrder, setReadyAlertOrder] = useState<OrderResponse | null>(
    null,
  );
  const announcedReadyCodesRef = useRef<Set<string>>(new Set());
  const [cartItems, setCartItems] = useState<CartItem[]>(loadStoredCart);
  const [lastAddedBowl, setLastAddedBowl] = useState<CartItem | null>(null);
  const [justAddedToCart, setJustAddedToCart] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [checkingOrderCode, setCheckingOrderCode] = useState<string | null>(
    null,
  );

  const handleFinishIntro = useCallback(() => {
    setShowIntro(false);
  }, []);

  const loadMenu = useCallback(async () => {
    setLoadingMenu(true);
    setErrorMsg(null);
    try {
      const data = await api.getMenu();
      const availableNoodles = data.noodles.filter((n) => n.isAvailable);
      const availableToppings = data.toppings.filter((t) => t.isAvailable);

      setNoodles(availableNoodles);
      setToppings(availableToppings);
      if (Array.isArray(data.seasonings) && data.seasonings.length > 0) {
        setSeasonings(data.seasonings);
      }
      setSelectedNoodleId((prev) =>
        availableNoodles.some((n) => n.id === prev) ? prev : '',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat menu dari server',
      );
    } finally {
      setLoadingMenu(false);
    }
  }, []);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    const handlePopState = () => {
      const nextIsAdmin = isAdminPathname();
      setIsAdminRoute(nextIsAdmin);
      if (nextIsAdmin) setShowIntro(false);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToPath = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    const nextIsAdmin = path.startsWith('/admin');
    setIsAdminRoute(nextIsAdmin);
    if (nextIsAdmin) {
      setShowIntro(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SEASONINGS_STORAGE_KEY,
        JSON.stringify(seasonings),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [seasonings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        MY_ORDERS_STORAGE_KEY,
        JSON.stringify(myOrders.slice(0, 25)),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [myOrders]);

  const upsertMyOrder = useCallback((order: OrderResponse) => {
    setMyOrders((prev) => {
      const existing = prev.find((item) => item.orderCode === order.orderCode);
      if (
        order.status === 'COMPLETED' &&
        (!existing || existing.status !== 'COMPLETED') &&
        !announcedReadyCodesRef.current.has(order.orderCode)
      ) {
        announcedReadyCodesRef.current.add(order.orderCode);
        setReadyAlertOrder(order);
        playOrderReadyChime();
        sendBrowserNotification(
          'Pesanan Mie Jum Sudah Matang!',
          `Kode ${order.orderCode} sudah siap diambil / disajikan.`,
        );
      } else if (
        order.status === 'COOKING' &&
        existing &&
        existing.status !== 'COOKING'
      ) {
        setInfoMsg(`Chef sedang memasak pesanan ${order.orderCode}!`);
      }

      return [
        order,
        ...prev.filter((item) => item.orderCode !== order.orderCode),
      ];
    });
  }, []);

  // Pantau status semua pesanan aktif di latar belakang (berjalan di halaman mana pun)
  useEffect(() => {
    if (isAdminRoute) return;
    const activeCodes = myOrders
      .filter(
        (o) =>
          o.status === 'PENDING' ||
          o.status === 'PAID' ||
          o.status === 'COOKING',
      )
      .slice(0, 5)
      .map((o) => o.orderCode);
    if (activeCodes.length === 0) return;

    const timer = window.setInterval(() => {
      void (async () => {
        for (const code of activeCodes) {
          try {
            const latest = await api.getOrderByCode(code);
            upsertMyOrder(latest);
            setActiveOrder((prev) =>
              prev && prev.orderCode === latest.orderCode ? latest : prev,
            );
          } catch {
            // Ignore transient poll errors
          }
        }
      })();
    }, 6000);

    return () => window.clearInterval(timer);
  }, [isAdminRoute, myOrders, upsertMyOrder]);

  const selectedNoodle = useMemo(
    () => noodles.find((n) => n.id === selectedNoodleId),
    [noodles, selectedNoodleId],
  );

  const selectedToppingEntries = useMemo(() => {
    if (isEmptyBowl) return [];
    return Object.entries(selectedToppingCounts)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const topping = toppings.find((t) => t.id === id);
        return topping ? { topping, quantity: qty } : null;
      })
      .filter((e): e is { topping: Topping; quantity: number } => Boolean(e));
  }, [isEmptyBowl, toppings, selectedToppingCounts]);

  const selectedToppings = useMemo(() => {
    if (isEmptyBowl) return [];
    return selectedToppingEntries.flatMap(({ topping, quantity: qty }) =>
      Array.from({ length: qty }, () => topping),
    );
  }, [isEmptyBowl, selectedToppingEntries]);

  const selectedToppingTotalCount = useMemo(
    () => selectedToppingEntries.reduce((sum, e) => sum + e.quantity, 0),
    [selectedToppingEntries],
  );

  const selectedSeasonings = useMemo(() => {
    if (isEmptyBowl) return [];
    return selectedSeasoningIds
      .map((id) => seasonings.find((s) => s.id === id))
      .filter((s): s is SeasoningItem => Boolean(s));
  }, [isEmptyBowl, seasonings, selectedSeasoningIds]);

  const deliveryFee = useMemo(
    () => (orderType === 'DELIVERY' ? getDeliveryFee(deliveryZone) : 0),
    [orderType, deliveryZone],
  );

  const estimatedTotal = useMemo(() => {
    const base = !isEmptyBowl ? (selectedNoodle?.basePrice ?? 0) : 0;
    const toppingsSum = selectedToppingEntries.reduce(
      (acc, e) => acc + e.topping.price * e.quantity,
      0,
    );
    return (base + toppingsSum) * Math.max(1, quantity) + deliveryFee;
  }, [isEmptyBowl, selectedNoodle, selectedToppingEntries, quantity, deliveryFee]);

  const handleSelectNoodle = (id: string) => {
    setSelectedNoodleId(id);
    setIsEmptyBowl(false);
    setInfoMsg(null);
    setShowFinalDish(false);
  };

  const handleStartEmptyBowl = () => {
    setIsEmptyBowl(true);
    setShowFinalDish(false);
    setSelectedNoodleId('');
    setSelectedToppingCounts({});
    setSelectedSeasoningIds([]);
    setInfoMsg(null);
  };

  const handleRevealFinalDish = () => {
    let targetNoodle = selectedNoodle;
    if (!targetNoodle && noodles.length > 0) {
      targetNoodle = noodles[0];
      setSelectedNoodleId(targetNoodle.id);
    }
    setIsEmptyBowl(false);
    setShowFinalDish(true);
  };

  const handleBackToAssembly = () => {
    setIsEmptyBowl(false);
    setShowFinalDish(false);
  };

  const handleCompleteSignatureRecipe = () => {
    const targetNoodle = selectedNoodle ?? noodles[0];
    if (!targetNoodle) return;
    if (!selectedNoodleId) {
      setSelectedNoodleId(targetNoodle.id);
    }
    const recipe = getNoodleRecipeVisual(targetNoodle.slug, targetNoodle.name);
    const signatureIds = recipe.signatureToppingSlugs
      .map((slug) => toppings.find((t) => t.slug === slug)?.id)
      .filter((id): id is string => Boolean(id));

    setSelectedToppingCounts((prev) => {
      const next = { ...prev };
      for (const id of signatureIds) {
        if (!next[id]) next[id] = 1;
      }
      return next;
    });
    setIsEmptyBowl(false);
    setShowFinalDish(true);
    setInfoMsg(
      `Semua topping asli ${targetNoodle.name} sudah dimasukkan ke mangkuk!`,
    );
  };

  const changeToppingQty = useCallback(
    (id: string, delta: number) => {
      const target = toppings.find((t) => t.id === id);
      const maxPerBowl =
        target && target.stock !== null && target.stock !== undefined
          ? Math.floor(target.stock / Math.max(1, quantity))
          : 10;

      const currentQty = selectedToppingCounts[id] ?? 0;
      const nextQty = Math.min(Math.max(0, maxPerBowl), Math.max(0, currentQty + delta));

      const nextCounts = { ...selectedToppingCounts };
      if (nextQty <= 0) {
        delete nextCounts[id];
      } else {
        nextCounts[id] = nextQty;
      }

      setSelectedToppingCounts(nextCounts);

      const hasToppings = Object.values(nextCounts).some((q) => q > 0);
      if (!selectedNoodleId && !hasToppings && selectedSeasoningIds.length === 0) {
        setIsEmptyBowl(true);
        setShowFinalDish(false);
        return;
      }

      setIsEmptyBowl(false);
      setShowFinalDish(false);
    },
    [toppings, quantity, selectedToppingCounts, selectedNoodleId, selectedSeasoningIds.length],
  );

  const toggleSeasoning = (id: string) => {
    const nextIds = selectedSeasoningIds.includes(id)
      ? selectedSeasoningIds.filter((item) => item !== id)
      : [...selectedSeasoningIds, id];

    setSelectedSeasoningIds(nextIds);

    if (
      !selectedNoodleId &&
      selectedToppingTotalCount === 0 &&
      nextIds.length === 0
    ) {
      setIsEmptyBowl(true);
      setShowFinalDish(false);
      return;
    }

    setIsEmptyBowl(false);
    setShowFinalDish(false);
  };

  const handleRefreshOrderStatus = useCallback(
    async (code?: string) => {
      const targetCode = code ?? activeOrder?.orderCode;
      if (!targetCode) return;

      setCheckingStatus(true);
      setCheckingOrderCode(targetCode);
      setErrorMsg(null);
      try {
        const latest = await api.getOrderByCode(targetCode);
        upsertMyOrder(latest);
        setActiveOrder((prev) =>
          !prev || prev.orderCode === latest.orderCode ? latest : prev,
        );
        setInfoMsg(`Status ${latest.orderCode}: ${latest.status}`);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memeriksa status pesanan',
        );
      } finally {
        setCheckingStatus(false);
        setCheckingOrderCode(null);
      }
    },
    [activeOrder?.orderCode, upsertMyOrder],
  );

  const handleLookupOrderCode = useCallback(
    async (orderCode: string) => {
      const trimmed = orderCode.trim().toUpperCase();
      if (!trimmed) return;
      setCheckingStatus(true);
      setCheckingOrderCode(trimmed);
      setErrorMsg(null);
      setInfoMsg(null);
      try {
        const found = await api.getOrderByCode(trimmed);
        upsertMyOrder(found);
        setActiveOrder(found);
        setInfoMsg(`Pesanan ${found.orderCode} ditemukan (${found.status}).`);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : `Pesanan dengan kode "${trimmed}" tidak ditemukan.`,
        );
      } finally {
        setCheckingStatus(false);
        setCheckingOrderCode(null);
      }
    },
    [upsertMyOrder],
  );

  const openMidtransPayment = useCallback(
    (order: OrderResponse) => {
      if (order.snapToken && window.snap?.pay) {
        window.snap.pay(order.snapToken, {
          onSuccess: () => {
            setInfoMsg('Pembayaran sukses! Memperbarui status pesanan...');
            void handleRefreshOrderStatus(order.orderCode);
          },
          onPending: () => {
            setInfoMsg(
              'Pembayaran masih PENDING. Selesaikan di Snap lalu cek status.',
            );
            void handleRefreshOrderStatus(order.orderCode);
          },
          onError: () => {
            setErrorMsg('Terjadi kendala saat membuka pembayaran Midtrans Snap.');
          },
          onClose: () => {
            setInfoMsg(
              'Popup Snap ditutup. Kamu masih bisa bayar lewat link atau cek status.',
            );
          },
        });
      } else if (order.redirectUrl) {
        window.open(order.redirectUrl, '_blank', 'noopener,noreferrer');
      }
    },
    [handleRefreshOrderStatus],
  );

  const handleCreateOrder = async (
    e: FormEvent,
    paymentMethod: 'MIDTRANS' | 'WHATSAPP' = 'MIDTRANS',
  ) => {
    e.preventDefault();
    if (!selectedNoodle) {
      setErrorMsg('Pilih varian mie terlebih dahulu.');
      return;
    }
    if (!isValidIndonesianPhone(customerPhone)) {
      setErrorMsg(
        'Format No. HP / WhatsApp tidak valid. Gunakan nomor Indonesia seperti 081234567890.',
      );
      return;
    }
    if (orderType === 'DELIVERY' && !deliveryAddress.trim()) {
      setErrorMsg(
        'Isi alamat lengkap pengantaran untuk pesanan Delivery.',
      );
      return;
    }

    setIsEmptyBowl(false);
    setSubmittingOrder(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      void requestOrderNotificationPermission();
      const bumbuSummary =
        selectedSeasonings.length > 0
          ? `Bumbu: ${selectedSeasonings.map((s) => s.name).join(', ')}`
          : '';
      const waTag = paymentMethod === 'WHATSAPP' ? 'Via WhatsApp' : '';
      const combinedNotes = [tableOrNotes.trim(), bumbuSummary, waTag]
        .filter(Boolean)
        .join(' | ');

      const createdOrder = await api.createOrder({
        customerName: customerName.trim() || 'Pelanggan Mie Jum',
        customerPhone: customerPhone.trim() || undefined,
        orderType,
        deliveryZone: orderType === 'DELIVERY' ? deliveryZone : undefined,
        deliveryAddress:
          orderType === 'DELIVERY' ? deliveryAddress.trim() : undefined,
        tableOrNotes: combinedNotes || undefined,
        paymentMethod,
        items: [
          {
            noodleBaseId: selectedNoodle.id,
            spicyLevel,
            quantity: Math.max(1, quantity),
            toppings: selectedToppingEntries.map((entry) => ({
              toppingId: entry.topping.id,
              quantity: entry.quantity,
            })),
          },
        ],
      });

      setActiveOrder(createdOrder);
      upsertMyOrder(createdOrder);
      void loadMenu();

      if (paymentMethod === 'WHATSAPP') {
        const waUrl = buildStoreWhatsAppOrderUrl({
          orderCode: createdOrder.orderCode,
          status: createdOrder.status,
          customerName: createdOrder.customerName,
          customerPhone: customerPhone.trim() || undefined,
          orderType,
          deliveryAddress:
            orderType === 'DELIVERY' ? deliveryAddress.trim() : undefined,
          deliveryFee: createdOrder.deliveryFee ?? deliveryFee,
          tableOrNotes: tableOrNotes.trim() || undefined,
          noodleName: selectedNoodle.name,
          spicyLevel,
          quantity: Math.max(1, quantity),
          toppingNames: selectedToppingEntries.map((e) =>
            e.quantity > 1
              ? `${e.topping.name} ×${e.quantity}`
              : e.topping.name,
          ),
          seasoningNames: selectedSeasonings.map((s) => s.name),
          totalAmount: createdOrder.totalAmount,
        });
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        setInfoMsg(
          `Pesanan ${createdOrder.orderCode} tercatat di Admin & diteruskan ke WhatsApp!`,
        );
      } else {
        setInfoMsg(`Pesanan ${createdOrder.orderCode} berhasil dibuat.`);
        openMidtransPayment(createdOrder);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat pesanan baru',
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleQuickOrder = async (input: QuickOrderInput) => {
    setSubmittingOrder(true);
    setErrorMsg(null);
    setInfoMsg(null);

    const paymentMethod = input.paymentMethod ?? 'MIDTRANS';

    try {
      void requestOrderNotificationPermission();
      const notes = [
        input.tableOrNotes?.trim(),
        paymentMethod === 'WHATSAPP' ? 'Via WhatsApp' : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const createdOrder = await api.createOrder({
        customerName: input.customerName.trim() || 'Pelanggan Mie Jum',
        customerPhone: input.customerPhone?.trim() || undefined,
        orderType: input.orderType,
        deliveryZone:
          input.orderType === 'DELIVERY' ? input.deliveryZone : undefined,
        deliveryAddress:
          input.orderType === 'DELIVERY'
            ? input.deliveryAddress?.trim()
            : undefined,
        tableOrNotes: notes || undefined,
        paymentMethod,
        items: [
          {
            noodleBaseId: input.noodleId,
            spicyLevel: input.spicyLevel,
            quantity: Math.max(1, input.quantity),
            toppings: input.toppingIds.map((toppingId) => ({
              toppingId,
              quantity: 1,
            })),
          },
        ],
      });

      setActiveOrder(createdOrder);
      upsertMyOrder(createdOrder);
      void loadMenu();

      if (paymentMethod === 'WHATSAPP') {
        const noodleObj = noodles.find((n) => n.id === input.noodleId);
        const topNames = input.toppingIds
          .map((tid) => toppings.find((t) => t.id === tid)?.name)
          .filter((n): n is string => Boolean(n));
        const waUrl = buildStoreWhatsAppOrderUrl({
          orderCode: createdOrder.orderCode,
          status: createdOrder.status,
          customerName: createdOrder.customerName,
          customerPhone: input.customerPhone?.trim() || undefined,
          orderType: input.orderType,
          deliveryAddress:
            input.orderType === 'DELIVERY'
              ? input.deliveryAddress?.trim()
              : undefined,
          deliveryFee: createdOrder.deliveryFee ?? 0,
          tableOrNotes: input.tableOrNotes?.trim() || undefined,
          noodleName: noodleObj?.name ?? 'Menu Mie Jum',
          spicyLevel: input.spicyLevel,
          quantity: Math.max(1, input.quantity),
          toppingNames: topNames,
          seasoningNames: [],
          totalAmount: createdOrder.totalAmount,
        });
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        setInfoMsg(
          `Pesanan ${createdOrder.orderCode} masuk ke Admin & diteruskan ke WhatsApp!`,
        );
      } else {
        setInfoMsg(`Pesanan ${createdOrder.orderCode} berhasil dibuat.`);
        openMidtransPayment(createdOrder);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat pesanan langsung',
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems]);

  const cartBowlCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + Math.max(1, item.quantity), 0),
    [cartItems],
  );

  const hasCookingOrder = useMemo(
    () =>
      myOrders.some(
        (o) => o.status === 'PAID' || o.status === 'COOKING',
      ),
    [myOrders],
  );

  const addBowlToCart = useCallback(
    (payload: {
      source: 'racik' | 'langsung';
      noodle: NoodleBase;
      spicyLevel: number;
      quantity: number;
      toppings: Array<{ topping: Topping; quantity: number }>;
      seasonings: SeasoningItem[];
      stirred?: boolean;
    }) => {
      const qtyToAdd = Math.max(1, payload.quantity);
      const toppingKey = payload.toppings
        .map((e) => `${e.topping.id}:${e.quantity}`)
        .sort()
        .join(',');
      const seasoningKey = payload.seasonings
        .map((s) => s.id)
        .sort()
        .join(',');

      setCartItems((prev) => {
        const matchIdx = prev.findIndex(
          (item) =>
            item.source === payload.source &&
            item.noodleId === payload.noodle.id &&
            item.spicyLevel === payload.spicyLevel &&
            item.toppings
              .map((t) => `${t.id}:${Math.max(1, t.quantity ?? 1)}`)
              .sort()
              .join(',') === toppingKey &&
            item.seasonings
              .map((s) => s.id)
              .sort()
              .join(',') === seasoningKey,
        );

        if (matchIdx >= 0) {
          return prev.map((item, idx) =>
            idx === matchIdx
              ? { ...item, quantity: item.quantity + qtyToAdd, stirred: payload.stirred ?? item.stirred }
              : item,
          );
        }

        const newItem: CartItem = {
          cartId: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          source: payload.source,
          noodleId: payload.noodle.id,
          noodleName: payload.noodle.name,
          noodleSlug: payload.noodle.slug,
          noodleImageUrl: payload.noodle.imageUrl ?? null,
          basePrice: payload.noodle.basePrice,
          spicyLevel: payload.spicyLevel,
          quantity: qtyToAdd,
          toppings: payload.toppings.map((e) => ({
            id: e.topping.id,
            name: e.topping.name,
            slug: e.topping.slug,
            price: e.topping.price,
            quantity: e.quantity,
          })),
          seasonings: payload.seasonings.map((s) => ({
            id: s.id,
            name: s.name,
            imageSrc: s.imageSrc,
          })),
          stirred: payload.stirred,
          createdAt: new Date().toISOString(),
        };
        return [newItem, ...prev];
      });

      setLastAddedBowl({
        cartId: `last-${Date.now()}`,
        source: payload.source,
        noodleId: payload.noodle.id,
        noodleName: payload.noodle.name,
        noodleSlug: payload.noodle.slug,
        noodleImageUrl: payload.noodle.imageUrl ?? null,
        basePrice: payload.noodle.basePrice,
        spicyLevel: payload.spicyLevel,
        quantity: qtyToAdd,
        toppings: payload.toppings.map((e) => ({
          id: e.topping.id,
          name: e.topping.name,
          slug: e.topping.slug,
          price: e.topping.price,
          quantity: e.quantity,
        })),
        seasonings: payload.seasonings.map((s) => ({
          id: s.id,
          name: s.name,
          imageSrc: s.imageSrc,
        })),
        stirred: payload.stirred,
        createdAt: new Date().toISOString(),
      });
    },
    [],
  );

  const resetBuilderToEmptyBowl = useCallback(() => {
    setIsEmptyBowl(true);
    setShowFinalDish(false);
    setSelectedNoodleId('');
    setSelectedToppingCounts({});
    setSelectedSeasoningIds([]);
    setQuantity(1);
  }, []);

  const handleBowlStirred = useCallback(() => {
    const targetNoodle = selectedNoodle ?? noodles[0];
    if (!targetNoodle) return;
    addBowlToCart({
      source: 'racik',
      noodle: targetNoodle,
      spicyLevel,
      quantity: Math.max(1, quantity),
      toppings: selectedToppingEntries,
      seasonings: selectedSeasonings,
      stirred: true,
    });
    resetBuilderToEmptyBowl();
    setJustAddedToCart(true);
    setInfoMsg(
      `Racikan "${targetNoodle.name}" masuk Keranjang Makanan & mangkok dikosongkan lagi! Ingin pesan yang sama? Klik "+ Tambah Pesanan yang Sama".`,
    );
  }, [
    addBowlToCart,
    noodles,
    quantity,
    resetBuilderToEmptyBowl,
    selectedNoodle,
    selectedSeasonings,
    selectedToppingEntries,
    spicyLevel,
  ]);

  const handleAddCurrentBowlToCart = () => {
    if (!selectedNoodle) {
      setErrorMsg('Pilih varian mie terlebih dahulu.');
      return;
    }
    addBowlToCart({
      source: 'racik',
      noodle: selectedNoodle,
      spicyLevel,
      quantity: Math.max(1, quantity),
      toppings: selectedToppingEntries,
      seasonings: selectedSeasonings,
      stirred: false,
    });
    resetBuilderToEmptyBowl();
    setJustAddedToCart(true);
    setErrorMsg(null);
    setInfoMsg(
      `"${selectedNoodle.name}" masuk Keranjang Makanan & mangkok dikosongkan lagi!`,
    );
  };

  const handleRepeatLastBowl = useCallback(() => {
    if (!lastAddedBowl) return;
    const targetNoodle =
      noodles.find((n) => n.id === lastAddedBowl.noodleId) ?? {
        id: lastAddedBowl.noodleId,
        name: lastAddedBowl.noodleName,
        slug: lastAddedBowl.noodleSlug,
        description: null,
        basePrice: lastAddedBowl.basePrice,
        model3dUrl: '',
        isAvailable: true,
      };
    const matchedToppings = lastAddedBowl.toppings.map((t) => ({
      topping:
        toppings.find((orig) => orig.id === t.id) ?? {
          id: t.id,
          name: t.name,
          slug: t.slug,
          price: t.price,
          model3dUrl: '',
          posX: 0,
          posY: 0.25,
          posZ: 0,
          isAvailable: true,
        },
      quantity: Math.max(1, t.quantity ?? 1),
    }));
    const matchedSeasonings = lastAddedBowl.seasonings
      .map((s) => seasonings.find((orig) => orig.id === s.id))
      .filter((s): s is SeasoningItem => Boolean(s));

    addBowlToCart({
      source: lastAddedBowl.source,
      noodle: targetNoodle,
      spicyLevel: lastAddedBowl.spicyLevel,
      quantity: 1,
      toppings: matchedToppings,
      seasonings: matchedSeasonings,
      stirred: lastAddedBowl.stirred,
    });
    setInfoMsg(
      `+1 pesanan yang sama ("${lastAddedBowl.noodleName}") ditambahkan ke Keranjang Makanan!`,
    );
  }, [addBowlToCart, lastAddedBowl, noodles, seasonings, toppings]);

  const handleAddDirectToCart = useCallback(
    (input: {
      noodle: NoodleBase;
      spicyLevel: number;
      quantity: number;
      selectedToppings: Topping[];
    }) => {
      addBowlToCart({
        source: 'langsung',
        noodle: input.noodle,
        spicyLevel: input.spicyLevel,
        quantity: input.quantity,
        toppings: input.selectedToppings.map((topping) => ({
          topping,
          quantity: 1,
        })),
        seasonings: [],
        stirred: false,
      });
      setErrorMsg(null);
      setInfoMsg(
        `"${input.noodle.name}" ditambahkan ke Keranjang Makanan.`,
      );
    },
    [addBowlToCart],
  );

  const handleUpdateCartQty = (cartId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.cartId === cartId
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveCartItem = (cartId: string) => {
    setCartItems((prev) => prev.filter((item) => item.cartId !== cartId));
  };

  const handleClearCart = () => {
    setCartItems([]);
    setJustAddedToCart(false);
  };

  const handleLoadCartItemToBuilder = (item: CartItem) => {
    setSelectedNoodleId(item.noodleId);
    const loadedCounts: Record<string, number> = {};
    for (const t of item.toppings) {
      loadedCounts[t.id] = (loadedCounts[t.id] ?? 0) + Math.max(1, t.quantity ?? 1);
    }
    setSelectedToppingCounts(loadedCounts);
    setSelectedSeasoningIds(item.seasonings.map((s) => s.id));
    setSpicyLevel(item.spicyLevel);
    setQuantity(item.quantity);
    setIsEmptyBowl(false);
    setShowFinalDish(false);
    setJustAddedToCart(false);
    setActiveView('builder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCheckoutCart = async (info: {
    customerName: string;
    customerPhone?: string;
    orderType: OrderTypeInput;
    tableOrNotes?: string;
    deliveryZone?: DeliveryZoneKey;
    deliveryAddress?: string;
    paymentMethod?: 'MIDTRANS' | 'WHATSAPP';
  }) => {
    if (cartItems.length === 0) return;
    setSubmittingOrder(true);
    setErrorMsg(null);
    setInfoMsg(null);

    const paymentMethod = info.paymentMethod ?? 'MIDTRANS';
    const itemsSnapshot = [...cartItems];

    try {
      void requestOrderNotificationPermission();
      const allBumbus = Array.from(
        new Set(itemsSnapshot.flatMap((c) => c.seasonings.map((s) => s.name))),
      );
      const bumbuSummary =
        allBumbus.length > 0 ? `Bumbu: ${allBumbus.join(', ')}` : '';
      const waTag = paymentMethod === 'WHATSAPP' ? 'Via WhatsApp' : '';
      const combinedNotes = [info.tableOrNotes?.trim(), bumbuSummary, waTag]
        .filter(Boolean)
        .join(' | ');

      const createdOrder = await api.createOrder({
        customerName: info.customerName.trim() || 'Pelanggan Mie Jum',
        customerPhone: info.customerPhone?.trim() || undefined,
        orderType: info.orderType,
        deliveryZone:
          info.orderType === 'DELIVERY' ? info.deliveryZone : undefined,
        deliveryAddress:
          info.orderType === 'DELIVERY'
            ? info.deliveryAddress?.trim()
            : undefined,
        tableOrNotes: combinedNotes || undefined,
        paymentMethod,
        items: itemsSnapshot.map((item) => ({
          noodleBaseId: item.noodleId,
          spicyLevel: item.spicyLevel,
          quantity: Math.max(1, item.quantity),
          toppings: item.toppings.map((t) => ({
            toppingId: t.id,
            quantity: Math.max(1, t.quantity ?? 1),
          })),
        })),
      });

      setActiveOrder(createdOrder);
      upsertMyOrder(createdOrder);
      setCartItems([]);
      setJustAddedToCart(false);
      void loadMenu();

      if (paymentMethod === 'WHATSAPP') {
        const waUrl = buildStoreWhatsAppCartUrl({
          orderCode: createdOrder.orderCode,
          customerName: createdOrder.customerName,
          customerPhone: info.customerPhone?.trim() || undefined,
          orderType: info.orderType,
          deliveryAddress:
            info.orderType === 'DELIVERY'
              ? info.deliveryAddress?.trim()
              : undefined,
          deliveryFee: createdOrder.deliveryFee ?? 0,
          tableOrNotes: info.tableOrNotes?.trim() || undefined,
          items: itemsSnapshot.map((item) => ({
            noodleName: item.noodleName,
            quantity: item.quantity,
            spicyLevel: item.spicyLevel,
            sourceLabel:
              item.source === 'racik' ? 'Hasil Racik & Aduk' : 'Pesan Langsung',
            toppingNames: item.toppings.map((t) =>
              (t.quantity ?? 1) > 1 ? `${t.name} ×${t.quantity}` : t.name,
            ),
            seasoningNames: item.seasonings.map((s) => s.name),
            lineTotal:
              (item.basePrice +
                item.toppings.reduce(
                  (acc, t) => acc + t.price * Math.max(1, t.quantity ?? 1),
                  0,
                )) *
              Math.max(1, item.quantity),
          })),
          totalAmount: createdOrder.totalAmount,
        });
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        setInfoMsg(
          `Pesanan ${createdOrder.orderCode} masuk ke Admin & dikirim ke WhatsApp!`,
        );
      } else {
        setInfoMsg(
          `Pesanan ${createdOrder.orderCode} masuk dapur! Pantau Chef di bawah untuk melihat masakanmu jadi.`,
        );
        openMidtransPayment(createdOrder);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim keranjang ke dapur Chef',
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (isAdminRoute) {
    return (
      <div className="min-h-screen overflow-x-hidden bg-[#0c0b0a] text-stone-100 px-3.5 py-4 sm:px-6 md:px-8 md:py-6">
        <div className="max-w-7xl mx-auto">
          <AdminPage
            onMenuMutated={loadMenu}
            onBackToStore={() => navigateToPath('/')}
          />
        </div>
      </div>
    );
  }

  return (
    <>
      {showIntro && <IntroSplash onFinish={handleFinishIntro} />}

      <div
        className={`min-h-screen overflow-x-hidden bg-[#0c0b0a] text-stone-100 px-3.5 py-4 sm:px-6 md:px-8 md:py-6 transition-all duration-700 ${
          showIntro
            ? 'opacity-0 translate-y-3 pointer-events-none'
            : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6">
          <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-stone-800/80 pb-4">
            <div className="flex items-center justify-between gap-2">
              <MieJumLogo />

              {/* Aksi cepat di HP (sejajar dengan logo di layar kecil) */}
              <div className="flex lg:hidden items-center gap-1.5">
                <a
                  href={buildStoreGeneralWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chat WhatsApp Mie Jum"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 transition"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.77.46 3.5 1.34 5.02L2 22l5.09-1.33a9.97 9.97 0 0 0 4.95 1.31h.01c5.53 0 10.02-4.49 10.02-10.02C22.07 6.49 17.57 2 12.04 2Zm5.84 14.21c-.25.7-1.45 1.33-2 1.41-.51.08-1.17.11-1.88-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.3-5.09-4.5-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.18.3.78 1.29 1.67 2.09 1.15 1.03 2.12 1.35 2.42 1.5.3.15.48.13.66-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.34.08.12.08.7-.17 1.4Z" />
                  </svg>
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
              {/* Navigasi Pelanggan: grid 3 kolom penuh di HP, pill sejajar di Laptop */}
              <nav
                aria-label="Navigasi halaman"
                className="grid grid-cols-3 lg:inline-flex items-center rounded-xl bg-stone-900/95 p-1 border border-stone-800/90 shadow-inner w-full lg:w-auto gap-1 lg:gap-0"
              >
                <button
                  type="button"
                  onClick={() => setActiveView('all-menu')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 lg:h-8 px-2 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    activeView === 'all-menu'
                      ? 'bg-stone-800 text-amber-300 border border-amber-400/30 shadow-sm'
                      : 'text-stone-400 hover:text-stone-100 border border-transparent'
                  }`}
                >
                  <svg
                    viewBox="0 0 20 20"
                    className="h-3.5 w-3.5 shrink-0"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="3"
                      y="3"
                      width="6"
                      height="6"
                      rx="1.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="11"
                      y="3"
                      width="6"
                      height="6"
                      rx="1.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="3"
                      y="11"
                      width="6"
                      height="6"
                      rx="1.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="11"
                      y="11"
                      width="6"
                      height="6"
                      rx="1.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                  </svg>
                  <span>Semua Menu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('builder')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 lg:h-8 px-2 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    activeView === 'builder'
                      ? 'bg-stone-800 text-amber-300 border border-amber-400/30 shadow-sm'
                      : 'text-stone-400 hover:text-stone-100 border border-transparent'
                  }`}
                >
                  <svg
                    viewBox="0 0 20 20"
                    className="h-3.5 w-3.5 shrink-0"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3.5 10h13a6.5 6.5 0 0 1-13 0ZM7 16.5h6"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Racik Mangkuk</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('orders')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 lg:h-8 px-2 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    activeView === 'orders'
                      ? 'bg-stone-800 text-amber-300 border border-amber-400/30 shadow-sm'
                      : 'text-stone-400 hover:text-stone-100 border border-transparent'
                  }`}
                >
                  <svg
                    viewBox="0 0 20 20"
                    className="h-3.5 w-3.5 shrink-0"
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
                  <span>Keranjang</span>
                  {cartBowlCount > 0 && (
                    <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-stone-950 text-[10px] font-bold">
                      {cartBowlCount}
                    </span>
                  )}
                  {hasCookingOrder && (
                    <span
                      title="Chef sedang memproses pesananmu"
                      className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"
                    />
                  )}
                </button>
              </nav>

              <div
                aria-hidden="true"
                className="hidden lg:block h-5 w-px bg-stone-800"
              />

              {/* Aksi WhatsApp di Desktop */}
              <div className="hidden lg:flex items-center gap-2">
                <a
                  href={buildStoreGeneralWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chat WhatsApp Mie Jum"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 transition"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 shrink-0"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.77.46 3.5 1.34 5.02L2 22l5.09-1.33a9.97 9.97 0 0 0 4.95 1.31h.01c5.53 0 10.02-4.49 10.02-10.02C22.07 6.49 17.57 2 12.04 2Zm5.84 14.21c-.25.7-1.45 1.33-2 1.41-.51.08-1.17.11-1.88-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.3-5.09-4.5-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.18.3.78 1.29 1.67 2.09 1.15 1.03 2.12 1.35 2.42 1.5.3.15.48.13.66-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.34.08.12.08.7-.17 1.4Z" />
                  </svg>
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </header>

          {readyAlertOrder && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-teal-950/90 via-emerald-950/90 to-stone-900 border border-teal-400/60 shadow-2xl shadow-teal-500/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-teal-400 text-stone-950 text-[11px] font-extrabold uppercase tracking-wider">
                    🔔 Pesanan Matang!
                  </span>
                  <span className="font-mono text-sm font-bold text-white">
                    {readyAlertOrder.orderCode}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white">
                  Pesananmu sudah selesai dimasak Chef &amp; siap diambil/disajikan!
                </h3>
                <p className="text-xs text-teal-100/85">
                  Pemesan: <strong>{readyAlertOrder.customerName}</strong> • Total{' '}
                  <strong>{formatRupiah(readyAlertOrder.totalAmount)}</strong>. Tunjukkan kode di atas sebagai bukti pengambilan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('orders');
                    setReadyAlertOrder(null);
                    window.setTimeout(() => {
                      document
                        .getElementById('dapur-chef')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 120);
                  }}
                  className="px-4 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-stone-950 font-bold text-xs cursor-pointer"
                >
                  Lihat Tiket &amp; Status →
                </button>
                <button
                  type="button"
                  onClick={() => setReadyAlertOrder(null)}
                  className="px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-xs border border-stone-700 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-500/40 text-red-200 text-sm">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-sm">
              {infoMsg}
            </div>
          )}

          {activeView === 'all-menu' ? (
            <AllMenuPage
              noodles={noodles}
              toppings={toppings}
              seasonings={seasonings}
              selectedNoodleId={selectedNoodleId}
              selectedToppingCounts={selectedToppingCounts}
              selectedSeasoningIds={selectedSeasoningIds}
              isEmptyBowl={isEmptyBowl}
              estimatedTotal={estimatedTotal}
              submittingOrder={submittingOrder}
              activeOrder={activeOrder}
              checkingStatus={checkingStatus}
              defaultCustomerName={customerName}
              defaultCustomerPhone={customerPhone}
              defaultOrderType={orderType}
              defaultTableOrNotes={tableOrNotes}
              onSelectNoodle={handleSelectNoodle}
              onInspectFinalDish={(id) => {
                setSelectedNoodleId(id);
                setIsEmptyBowl(false);
                setShowFinalDish(true);
              }}
              onChangeToppingQty={changeToppingQty}
              onToggleSeasoning={toggleSeasoning}
              onQuickOrder={handleQuickOrder}
              onAddDirectToCart={handleAddDirectToCart}
              onOpenSnap={openMidtransPayment}
              onRefreshOrderStatus={(code) => void handleRefreshOrderStatus(code)}
              onGoToBuilder={() => setActiveView('builder')}
            />
          ) : activeView === 'orders' ? (
            <OrdersHistoryPage
              cartItems={cartItems}
              orders={myOrders}
              checkingCode={checkingOrderCode}
              submittingCartOrder={submittingOrder}
              defaultCustomerName={customerName}
              defaultCustomerPhone={customerPhone}
              defaultOrderType={orderType}
              defaultTableOrNotes={tableOrNotes}
              onUpdateCartQty={handleUpdateCartQty}
              onRemoveCartItem={handleRemoveCartItem}
              onClearCart={handleClearCart}
              onLoadCartItemToBuilder={handleLoadCartItemToBuilder}
              onCheckoutCart={handleCheckoutCart}
              onRefreshOrder={handleRefreshOrderStatus}
              onLookupOrderCode={handleLookupOrderCode}
              onOpenSnap={openMidtransPayment}
              onGoToMenu={() => setActiveView('all-menu')}
              onGoToBuilder={() => setActiveView('builder')}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 space-y-4">
                <NoodleShowcase
                  noodles={noodles}
                  allToppings={toppings}
                  selectedNoodle={selectedNoodle}
                  onSelectNoodle={handleSelectNoodle}
                  selectedToppings={selectedToppings}
                  selectedSeasonings={selectedSeasonings}
                  spicyLevel={spicyLevel}
                  isEmptyBowl={isEmptyBowl}
                  showFinalDish={showFinalDish}
                  onStartEmptyBowl={handleStartEmptyBowl}
                  onRevealFinalDish={handleRevealFinalDish}
                  onBackToAssembly={handleBackToAssembly}
                  onCompleteSignatureRecipe={handleCompleteSignatureRecipe}
                  onRemoveTopping={(id) => changeToppingQty(id, -1)}
                  onRemoveSeasoning={toggleSeasoning}
                  onBowlStirred={handleBowlStirred}
                  justAddedToCart={justAddedToCart}
                  lastAddedBowl={lastAddedBowl}
                  onRepeatLastBowl={handleRepeatLastBowl}
                  onReloadLastBowl={() => {
                    if (lastAddedBowl) handleLoadCartItemToBuilder(lastAddedBowl);
                  }}
                  onGoToCart={() => setActiveView('orders')}
                />

                {/* Katalog Menu Mie Jum */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-stone-400">
                      Menu Mie Jum (Hasil Akhir)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveView('all-menu')}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      Tampilkan Semua →
                    </button>
                  </div>
                {loadingMenu ? (
                  <p className="text-sm text-stone-400">Memuat varian mie...</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {noodles.map((noodle) => {
                      const active =
                        !isEmptyBowl && noodle.id === selectedNoodleId;
                      return (
                        <button
                          key={noodle.id}
                          type="button"
                          onClick={() => handleSelectNoodle(noodle.id)}
                          className={`group overflow-hidden flex flex-col justify-between text-left rounded-xl sm:rounded-2xl border transition cursor-pointer ${
                            active
                              ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/10'
                              : 'bg-stone-900/70 border-stone-800 hover:border-stone-700'
                          }`}
                        >
                          <div className="aspect-square w-full overflow-hidden bg-[radial-gradient(circle_at_center,_#241f1a_0%,_#0d0b0a_85%)] p-1.5 sm:p-2.5 flex items-center justify-center">
                            <SignatureBowlThumb
                              slug={noodle.slug}
                              name={noodle.name}
                              imageUrl={noodle.imageUrl}
                              className="transition-transform duration-500 group-hover:scale-105"
                            />
                          </div>
                          <div className="p-2 sm:p-3.5 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="font-semibold text-white text-[11px] sm:text-sm leading-tight line-clamp-2">
                                {noodle.name}
                              </div>
                              <div className="text-amber-400 font-bold text-[11px] sm:text-sm mt-1">
                                {formatRupiah(noodle.basePrice)}
                              </div>
                            </div>
                            <p className="hidden sm:block text-xs text-stone-400 mt-1.5 line-clamp-2">
                              {noodle.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            <aside className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleCreateOrder}
                className="p-5 rounded-2xl bg-stone-900/85 border border-stone-800 space-y-5"
              >
                <div className="flex items-center justify-between border-b border-stone-800/80 pb-3">
                  <h2 className="text-lg font-bold text-white tracking-tight">
                    Racik &amp; Checkout
                  </h2>
                  <span className="text-xs font-semibold text-amber-400">
                    MIE JUM
                  </span>
                </div>

                <div>
                  <span className="block text-xs font-medium text-stone-400 mb-2">
                    Pilih Mie
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                    {noodles.map((noodle) => {
                      const active =
                        !isEmptyBowl && noodle.id === selectedNoodleId;
                      const outOfStock = noodle.stock === 0;
                      const lowStock =
                        noodle.stock !== null &&
                        noodle.stock !== undefined &&
                        noodle.stock > 0 &&
                        noodle.stock <= 10;
                      return (
                        <button
                          key={noodle.id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleSelectNoodle(noodle.id)}
                          className={`flex flex-col justify-between px-2 py-2 sm:px-3 sm:py-2.5 rounded-xl border text-left text-[11px] sm:text-xs transition ${
                            outOfStock
                              ? 'bg-stone-950/40 border-stone-800/60 text-stone-500 opacity-55 cursor-not-allowed'
                              : active
                                ? 'bg-amber-500/20 border-amber-400 text-amber-100 shadow-sm shadow-amber-500/10 cursor-pointer'
                                : 'bg-stone-950/70 border-stone-800 text-stone-300 hover:border-stone-700 cursor-pointer'
                          }`}
                        >
                          <div className="font-semibold leading-snug line-clamp-2">
                            {noodle.name}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 mt-1">
                            <span className="text-[10px] sm:text-[11px] font-bold text-amber-300">
                              {formatRupiah(noodle.basePrice)}
                            </span>
                            {outOfStock && (
                              <span className="text-[9px] sm:text-[10px] font-bold text-red-400">
                                Habis
                              </span>
                            )}
                            {lowStock && (
                              <span className="text-[9px] sm:text-[10px] text-amber-300/90">
                                Sisa {noodle.stock}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-stone-400 mb-1">
                      Level Pedas:{' '}
                      <span className="text-amber-400 font-bold">
                        {spicyLevel}/5
                      </span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={5}
                      value={spicyLevel}
                      onChange={(e) => setSpicyLevel(Number(e.target.value))}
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
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(Math.max(1, Number(e.target.value)))
                      }
                      className="w-full px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-700 text-sm"
                    />
                  </div>
                </div>

                {/* Pilihan Topping */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="text-xs font-medium text-stone-400">
                        Topping
                      </span>
                      <span className="ml-2 text-[10px] text-stone-500">
                        (Klik ulang / + untuk tambah porsi)
                      </span>
                    </div>
                    {selectedToppingTotalCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedToppingCounts({});
                          setShowFinalDish(false);
                          if (!selectedNoodleId && selectedSeasoningIds.length === 0) {
                            setIsEmptyBowl(true);
                          }
                        }}
                        className="text-[11px] text-amber-400 hover:text-amber-300 underline cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                    {toppings.map((topping) => {
                      const count = !isEmptyBowl
                        ? (selectedToppingCounts[topping.id] ?? 0)
                        : 0;
                      const checked = count > 0;
                      const outOfStock = topping.stock === 0;
                      const maxedOut =
                        topping.stock !== null &&
                        topping.stock !== undefined &&
                        count * Math.max(1, quantity) >= topping.stock;
                      const lowStock =
                        topping.stock !== null &&
                        topping.stock !== undefined &&
                        topping.stock > 0 &&
                        topping.stock <= 10;
                      return (
                        <div
                          key={topping.id}
                          role="button"
                          tabIndex={outOfStock ? -1 : 0}
                          aria-disabled={outOfStock}
                          onClick={() => {
                            if (!outOfStock && !maxedOut) {
                              changeToppingQty(topping.id, 1);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (
                              (e.key === 'Enter' || e.key === ' ') &&
                              !outOfStock &&
                              !maxedOut
                            ) {
                              e.preventDefault();
                              changeToppingQty(topping.id, 1);
                            }
                          }}
                          className={`flex items-center justify-between gap-1.5 sm:gap-2 p-2 sm:p-2.5 rounded-xl border text-xs transition select-none ${
                            outOfStock
                              ? 'bg-stone-950/40 border-stone-800/60 text-stone-500 opacity-55 cursor-not-allowed'
                              : checked
                                ? 'bg-amber-500/20 border-amber-400 text-amber-100 shadow-sm shadow-amber-500/10 cursor-pointer'
                                : 'bg-stone-950/70 border-stone-800 text-stone-300 hover:border-stone-700 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ToppingThumb
                              slug={topping.slug}
                              name={topping.name}
                              imageUrl={topping.imageUrl}
                              className="h-8 w-8 sm:h-10 sm:w-10"
                            />
                            <div className="text-left min-w-0">
                              <div className="font-semibold leading-snug text-white text-[11px] sm:text-xs line-clamp-2">
                                {topping.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-[11px] font-bold text-amber-300 mt-0.5">
                                <span>+{formatRupiah(topping.price)}</span>
                                {outOfStock && (
                                  <span className="text-[9px] text-red-400">
                                    • Habis
                                  </span>
                                )}
                                {lowStock && (
                                  <span className="text-[9px] font-medium text-stone-300">
                                    • Sisa {topping.stock}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          {outOfStock ? (
                            <span className="h-5 w-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 bg-stone-800 text-stone-400">
                              ×
                            </span>
                          ) : checked ? (
                            <div
                              className="inline-flex items-center gap-0.5 rounded-lg bg-stone-950/90 border border-amber-400/50 p-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => changeToppingQty(topping.id, -1)}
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
                                onClick={() => changeToppingQty(topping.id, 1)}
                                aria-label={`Tambah ${topping.name}`}
                                className="h-5 w-5 rounded bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-stone-950 font-bold text-xs flex items-center justify-center cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <span className="h-5 w-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 bg-stone-800 text-stone-400">
                              +
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Pilihan Bumbu-Bumbu Mie */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-stone-400">
                      Bumbu Tambahan (Gratis)
                    </span>
                    {selectedSeasoningIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSeasoningIds([]);
                          if (!selectedNoodleId && selectedToppingTotalCount === 0) {
                            setIsEmptyBowl(true);
                          }
                        }}
                        className="text-[11px] text-amber-400 hover:text-amber-300 underline cursor-pointer"
                      >
                        Reset Bumbu
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {seasonings.map((bumbu) => {
                      const active =
                        !isEmptyBowl && selectedSeasoningIds.includes(bumbu.id);
                      return (
                        <button
                          key={bumbu.id}
                          type="button"
                          onClick={() => toggleSeasoning(bumbu.id)}
                          className={`flex items-center justify-between gap-1.5 sm:gap-2 p-2 rounded-xl border text-left text-xs transition cursor-pointer ${
                            active
                              ? 'bg-orange-500/20 border-orange-400 text-orange-100'
                              : 'bg-stone-950/70 border-stone-800 text-stone-300 hover:border-stone-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-stone-900 border border-stone-700/80 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                              <img
                                src={bumbu.imageSrc}
                                alt={bumbu.name}
                                className="h-full w-full object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-white leading-tight text-[11px] sm:text-xs line-clamp-2">
                                {bumbu.name}
                              </div>
                              <div className="text-[9px] sm:text-[10px] text-stone-400 line-clamp-1">
                                {bumbu.forNoodles}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`h-4 w-4 sm:h-5 sm:w-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                              active
                                ? 'bg-orange-400 text-stone-950'
                                : 'bg-stone-800 text-stone-400'
                            }`}
                          >
                            {active ? '✓' : '+'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ringkasan Racikan */}
                <div className="p-3 rounded-xl bg-stone-950/80 border border-stone-800/80 text-xs text-stone-300 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-stone-400 shrink-0">Mie:</span>
                    <span className="font-semibold text-white text-right">
                      {isEmptyBowl
                        ? 'Mangkok Kosong'
                        : selectedNoodle?.name ?? '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-stone-400 shrink-0">Topping:</span>
                    <span className="font-medium text-amber-300 text-right leading-relaxed">
                      {selectedToppingEntries.length > 0
                        ? selectedToppingEntries
                            .map((e) =>
                              e.quantity > 1
                                ? `${e.topping.name} ×${e.quantity}`
                                : e.topping.name,
                            )
                            .join(', ')
                        : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-stone-400 shrink-0">Bumbu:</span>
                    <span className="font-medium text-orange-300 text-right leading-relaxed">
                      {selectedSeasonings.length > 0
                        ? selectedSeasonings.map((b) => b.name).join(', ')
                        : '-'}
                    </span>
                  </div>
                </div>

                {/* Data Pelanggan */}
                <div className="space-y-3 pt-2 border-t border-stone-800">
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
                        className="w-full px-2.5 sm:px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] sm:text-xs text-stone-400 mb-1">
                        No. HP / WA
                      </label>
                      <input
                        type="text"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full px-2.5 sm:px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs sm:text-sm"
                      />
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
                        className="w-full px-2.5 sm:px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs sm:text-sm"
                      >
                        <option value="DINE_IN">Dine In</option>
                        <option value="TAKEAWAY">Takeaway</option>
                        <option value="DELIVERY">Delivery</option>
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
                        placeholder={
                          orderType === 'DELIVERY'
                            ? 'Patokan rumah / pagar'
                            : 'Contoh: Meja 01'
                        }
                        className="w-full px-2.5 sm:px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  {orderType === 'DELIVERY' && (
                    <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/25 space-y-2.5">
                      <div>
                        <label className="block text-xs text-amber-200 font-medium mb-1">
                          Zona Jarak Pengantaran (Ongkir)
                        </label>
                        <select
                          value={deliveryZone}
                          onChange={(e) =>
                            setDeliveryZone(e.target.value as DeliveryZoneKey)
                          }
                          className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-white"
                        >
                          {DELIVERY_ZONES.map((z) => (
                            <option key={z.key} value={z.key}>
                              {z.label} (+{formatRupiah(z.fee)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-amber-200 font-medium mb-1">
                          Alamat Lengkap Pengantaran *
                        </label>
                        <textarea
                          rows={2}
                          required={orderType === 'DELIVERY'}
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Jalan, No Rumah, RT/RW, Kelurahan..."
                          className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-white resize-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Total & Tombol Buat Pesanan */}
                <div className="pt-3 border-t border-stone-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-stone-400">Estimasi Total</div>
                      <div className="text-xl font-bold text-amber-400">
                        {formatRupiah(estimatedTotal)}
                      </div>
                      {deliveryFee > 0 && (
                        <div className="text-[11px] text-stone-400">
                          Termasuk ongkir {formatRupiah(deliveryFee)}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!selectedNoodle}
                        onClick={handleAddCurrentBowlToCart}
                        className="px-3.5 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 disabled:opacity-40 border border-amber-400/45 text-amber-200 font-bold text-xs transition cursor-pointer"
                      >
                        + Keranjang
                      </button>
                      <button
                        type="button"
                        disabled={!selectedNoodle || submittingOrder}
                        onClick={(e) => {
                          void handleCreateOrder(e, 'WHATSAPP');
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-40 border border-emerald-400/40 text-emerald-200 font-bold text-xs transition cursor-pointer"
                      >
                        Pesan via WA
                      </button>
                      <button
                        type="submit"
                        disabled={submittingOrder || loadingMenu}
                        className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 font-bold text-sm transition cursor-pointer"
                      >
                        {submittingOrder ? 'Memproses...' : 'Pesan & Bayar'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {activeOrder && (
                <div className="p-4 rounded-2xl bg-stone-900 border border-amber-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-stone-400">Kode Pesanan</div>
                      <div className="font-mono font-bold text-white">
                        {activeOrder.orderCode}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        activeOrder.status === 'PAID'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      {activeOrder.status}
                    </span>
                  </div>

                  <div className="text-sm text-stone-300">
                    Total:{' '}
                    <strong className="text-white">
                      {formatRupiah(activeOrder.totalAmount)}
                    </strong>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeOrder.snapToken && (
                      <button
                        type="button"
                        onClick={() => openMidtransPayment(activeOrder)}
                        className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-xs transition cursor-pointer"
                      >
                        Buka Snap Popup
                      </button>
                    )}
                    {activeOrder.redirectUrl && (
                      <a
                        href={activeOrder.redirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold text-xs border border-stone-700 transition"
                      >
                        Halaman Midtrans
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={checkingStatus}
                      onClick={() => void handleRefreshOrderStatus()}
                      className="px-3.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-300 font-semibold text-xs border border-stone-700 transition cursor-pointer"
                    >
                      {checkingStatus ? 'Mengecek...' : 'Cek Status'}
                    </button>
                    <a
                      href={buildStoreWhatsAppOrderUrl({
                        orderCode: activeOrder.orderCode,
                        status: activeOrder.status,
                        customerName: activeOrder.customerName,
                        customerPhone: customerPhone.trim() || undefined,
                        orderType,
                        tableOrNotes: tableOrNotes.trim() || undefined,
                        noodleName: selectedNoodle?.name ?? 'Menu Mie Jum',
                        spicyLevel,
                        quantity: Math.max(1, quantity),
                        toppingNames: selectedToppings.map((t) => t.name),
                        seasoningNames: selectedSeasonings.map((s) => s.name),
                        totalAmount: activeOrder.totalAmount,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 font-semibold text-xs border border-emerald-400/40 transition"
                    >
                      Kirim ke WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveView('orders')}
                      className="px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-semibold text-xs border border-amber-400/40 transition cursor-pointer"
                    >
                      Pantau Status Masakan →
                    </button>
                  </div>
                </div>
              )}
            </aside>
            </div>
          )}

          <footer className="pt-4 border-t border-stone-900 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
            <span>Mie Jum • Racik Mangkuk, Topping &amp; Bumbu</span>
            <div className="flex items-center gap-4">
              <a
                href={buildStoreGeneralWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-emerald-300 transition"
              >
                Hubungi WhatsApp
              </a>
              <button
                type="button"
                onClick={() => navigateToPath('/admin')}
                className="hover:text-amber-300 transition cursor-pointer"
              >
                Portal Admin
              </button>
            </div>
          </footer>
        </div>
      </div>
    </>
  );
}

export default App;