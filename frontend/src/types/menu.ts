import type { SeasoningItem } from '../data/seasonings';
import type { DeliveryZoneKey } from '../utils/delivery';

export interface NoodleBase {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  basePrice: number;
  model3dUrl: string;
  imageUrl?: string | null;
  stock?: number | null;
  isAvailable: boolean;
}

export interface Topping {
  id: string;
  name: string;
  slug: string;
  price: number;
  model3dUrl: string;
  imageUrl?: string | null;
  stock?: number | null;
  posX: number;
  posY: number;
  posZ: number;
  isAvailable: boolean;
}

export interface MenuResponse {
  noodles: NoodleBase[];
  toppings: Topping[];
  seasonings?: SeasoningItem[];
}

export type OrderTypeInput = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';

export type OrderStatusType =
  | 'PENDING'
  | 'PAID'
  | 'COOKING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface CreateOrderPayload {
  customerName: string;
  customerPhone?: string;
  orderType?: OrderTypeInput;
  tableOrNotes?: string;
  deliveryZone?: DeliveryZoneKey;
  deliveryAddress?: string;
  paymentMethod?: 'MIDTRANS' | 'WHATSAPP';
  items: {
    noodleBaseId: string;
    spicyLevel?: number;
    quantity: number;
    toppings?: { toppingId: string; quantity?: number }[];
  }[];
}

export interface CartToppingItem {
  id: string;
  name: string;
  slug: string;
  price: number;
  quantity?: number;
  imageUrl?: string | null;
}

export interface CartSeasoningItem {
  id: string;
  name: string;
  imageSrc: string;
}

export interface CartItem {
  cartId: string;
  source: 'racik' | 'langsung';
  noodleId: string;
  noodleName: string;
  noodleSlug: string;
  noodleImageUrl?: string | null;
  basePrice: number;
  spicyLevel: number;
  quantity: number;
  toppings: CartToppingItem[];
  seasonings: CartSeasoningItem[];
  stirred?: boolean;
  createdAt: string;
}

export interface OrderResponse {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone?: string | null;
  orderType?: OrderTypeInput;
  tableOrNotes?: string | null;
  deliveryZone?: string | null;
  deliveryAddress?: string | null;
  deliveryFee?: number;
  totalAmount: number;
  status: OrderStatusType;
  snapToken: string | null;
  redirectUrl: string | null;
  paidAt: string | null;
  createdAt?: string;
}

export interface AdminOrderItem {
  id: string;
  spicyLevel: number;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  noodleBase: NoodleBase;
  toppings: {
    id: string;
    quantity: number;
    unitPrice: number;
    topping: Topping;
  }[];
}

export interface AdminOrderRecord extends OrderResponse {
  customerPhone: string | null;
  orderType: OrderTypeInput;
  tableOrNotes: string | null;
  createdAt: string;
  items: AdminOrderItem[];
  waNotification?: {
    sent: boolean;
    target?: string;
    reason?: string;
  };
}

export interface AdminOrdersSummary {
  totalRevenuePaid: number;
  todayRevenue: number;
  pendingRevenue: number;
  totalOrders: number;
  paidCount: number;
  cookingCount: number;
  completedCount: number;
  pendingCount: number;
  cancelledCount: number;
}

export interface AdminOrdersResponse {
  summary: AdminOrdersSummary;
  orders: AdminOrderRecord[];
}

export interface CreateToppingPayload {
  name: string;
  slug: string;
  price: number;
  model3dUrl?: string;
  imageUrl?: string;
  stock?: number | null;
  posX?: number;
  posY?: number;
  posZ?: number;
  isAvailable?: boolean;
}

export interface CreateNoodlePayload {
  name: string;
  slug: string;
  description?: string;
  basePrice: number;
  model3dUrl?: string;
  imageUrl?: string;
  stock?: number | null;
  isAvailable?: boolean;
}

export interface CreateSeasoningPayload {
  name: string;
  description?: string;
  forNoodles?: string;
  isAvailable?: boolean;
}

export interface AdminSystemStatus {
  midtransMode: 'PRODUCTION' | 'SANDBOX';
  frontendUrl: string;
  fonnte: {
    configured: boolean;
    connected: boolean;
    device: string | null;
    label: string;
  };
}
