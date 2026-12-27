import type { SeasoningItem } from '../data/seasonings';
import type {
  AdminOrderRecord,
  AdminOrdersResponse,
  AdminSystemStatus,
  CreateNoodlePayload,
  CreateOrderPayload,
  CreateSeasoningPayload,
  CreateToppingPayload,
  MenuResponse,
  NoodleBase,
  OrderResponse,
  OrderStatusType,
  Topping,
} from '../types/menu';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const ADMIN_TOKEN_KEY = 'mie_jum_admin_token';

export function resolveMediaUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/uploads/')) {
    return `${API_URL}${url}`;
  }
  return url;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const maxSide = 1080;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const isPng = file.type === 'image/png';
        resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.86));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function getStoredAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setStoredAdminToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

export class UnauthorizedAdminError extends Error {
  constructor(message = 'Sesi admin berakhir. Silakan login kembali.') {
    super(message);
    this.name = 'UnauthorizedAdminError';
  }
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  withAdminAuth = false,
): Promise<T> {
  const token = withAdminAuth ? getStoredAdminToken() : null;
  const res = await fetch(`${API_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (withAdminAuth && res.status === 401) {
    setStoredAdminToken(null);
    throw new UnauthorizedAdminError();
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request gagal (${res.status})`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  getMenu: () => requestJson<MenuResponse>('/menu'),
  getAdminMenu: () => requestJson<MenuResponse>('/menu/admin', undefined, true),

  adminLogin: async (username: string, password: string) => {
    const res = await requestJson<{
      token: string;
      username: string;
      expiresInHours: number;
    }>('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setStoredAdminToken(res.token);
    return res;
  },
  verifyAdminSession: () =>
    requestJson<{ authenticated: boolean; role: string }>(
      '/admin/me',
      undefined,
      true,
    ),
  adminLogout: () => {
    setStoredAdminToken(null);
  },
  getAdminSystemStatus: () =>
    requestJson<AdminSystemStatus>('/admin/system-status', undefined, true),

  uploadAdminImage: async (file: File) => {
    const dataUrl = await compressImageToDataUrl(file);
    return requestJson<{ imageUrl: string }>(
      '/menu/upload-image',
      {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name || 'produk.jpg',
          dataUrl,
        }),
      },
      true,
    );
  },

  createNoodle: (payload: CreateNoodlePayload) =>
    requestJson<NoodleBase>(
      '/menu/noodles',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true,
    ),
  updateNoodle: (id: string, payload: Partial<CreateNoodlePayload>) =>
    requestJson<NoodleBase>(
      `/menu/noodles/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      true,
    ),
  deleteNoodle: (id: string) =>
    requestJson<{ deleted: boolean; archived: boolean }>(
      `/menu/noodles/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true,
    ),

  createTopping: (payload: CreateToppingPayload) =>
    requestJson<Topping>(
      '/menu/toppings',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true,
    ),
  updateTopping: (id: string, payload: Partial<CreateToppingPayload>) =>
    requestJson<Topping>(
      `/menu/toppings/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      true,
    ),
  deleteTopping: (id: string) =>
    requestJson<{ deleted: boolean; archived: boolean }>(
      `/menu/toppings/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true,
    ),

  createSeasoning: (payload: CreateSeasoningPayload) =>
    requestJson<SeasoningItem>(
      '/menu/seasonings',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true,
    ),
  updateSeasoning: (id: string, payload: Partial<CreateSeasoningPayload>) =>
    requestJson<SeasoningItem>(
      `/menu/seasonings/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      true,
    ),
  deleteSeasoning: (id: string) =>
    requestJson<SeasoningItem>(
      `/menu/seasonings/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true,
    ),
  resetSeasonings: () =>
    requestJson<SeasoningItem[]>(
      '/menu/seasonings/reset',
      { method: 'POST' },
      true,
    ),

  createOrder: (payload: CreateOrderPayload) =>
    requestJson<OrderResponse>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getOrderByCode: (orderCode: string) =>
    requestJson<AdminOrderRecord>(`/orders/${encodeURIComponent(orderCode)}`),
  getAdminOrders: (status?: string) => {
    const query =
      status && status !== 'ALL'
        ? `?status=${encodeURIComponent(status)}`
        : '';
    return requestJson<AdminOrdersResponse>(`/orders${query}`, undefined, true);
  },
  updateOrderStatus: (id: string, status: OrderStatusType) =>
    requestJson<AdminOrderRecord>(
      `/orders/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      true,
    ),
  deleteAdminOrder: (id: string) =>
    requestJson<{ deleted: boolean; orderCode: string }>(
      `/orders/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true,
    ),
  clearAdminOrders: () =>
    requestJson<{ deletedCount: number }>(
      '/orders',
      { method: 'DELETE' },
      true,
    ),
};
