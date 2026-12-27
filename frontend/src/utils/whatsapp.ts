import type { AdminOrderRecord } from '../types/menu';

export const STORE_WA_DISPLAY = '0895379178780';
export const STORE_WA_INTL = '62895379178780';

export function normalizeWaPhone(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface WhatsAppOrderParams {
  orderCode?: string;
  status?: string;
  customerName: string;
  customerPhone?: string;
  orderType: string;
  tableOrNotes?: string;
  deliveryAddress?: string;
  deliveryFee?: number;
  noodleName: string;
  spicyLevel: number;
  quantity: number;
  toppingNames: string[];
  seasoningNames: string[];
  totalAmount: number;
}

export function buildStoreWhatsAppOrderUrl(params: WhatsAppOrderParams): string {
  const lines: string[] = [
    '*PESANAN MIE JUM*',
    params.orderCode ? `Kode Pesanan: ${params.orderCode}` : 'Pemesanan Langsung via WhatsApp',
    params.status ? `Status Pembayaran: ${params.status}` : '',
    '',
    `Nama: ${params.customerName || '-'}`,
    params.customerPhone ? `No. HP: ${params.customerPhone}` : '',
    `Tipe: ${params.orderType}`,
    params.deliveryAddress ? `Alamat Antar: ${params.deliveryAddress}` : '',
    params.deliveryFee && params.deliveryFee > 0
      ? `Ongkos Kirim: ${formatRupiah(params.deliveryFee)}`
      : '',
    params.tableOrNotes ? `Catatan/Meja: ${params.tableOrNotes}` : '',
    '',
    `*Menu:* ${params.noodleName} (${params.quantity}x)`,
    `Level Pedas: ${params.spicyLevel}/5`,
    `Topping: ${
      params.toppingNames.length > 0 ? params.toppingNames.join(', ') : 'Tanpa topping'
    }`,
    `Bumbu: ${
      params.seasoningNames.length > 0 ? params.seasoningNames.join(', ') : 'Standar'
    }`,
    '',
    `*Total: ${formatRupiah(params.totalAmount)}*`,
  ].filter((line) => line !== '');

  return `https://wa.me/${STORE_WA_INTL}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export interface WhatsAppCartParams {
  orderCode?: string;
  customerName: string;
  customerPhone?: string;
  orderType: string;
  tableOrNotes?: string;
  deliveryAddress?: string;
  deliveryFee?: number;
  items: {
    noodleName: string;
    quantity: number;
    spicyLevel: number;
    sourceLabel: string;
    toppingNames: string[];
    seasoningNames: string[];
    lineTotal: number;
  }[];
  totalAmount: number;
}

export function buildStoreWhatsAppCartUrl(params: WhatsAppCartParams): string {
  const itemBlocks = params.items.map((item, idx) => {
    const tops =
      item.toppingNames.length > 0
        ? item.toppingNames.join(', ')
        : 'Tanpa topping';
    const bumbus =
      item.seasoningNames.length > 0
        ? ` | Bumbu: ${item.seasoningNames.join(', ')}`
        : '';
    return `${idx + 1}. *${item.noodleName}* (${item.quantity}x, ${item.sourceLabel}, Pedas ${item.spicyLevel}/5)\n   Topping: ${tops}${bumbus} — ${formatRupiah(item.lineTotal)}`;
  });

  const lines = [
    '*KERANJANG PESANAN MIE JUM*',
    params.orderCode ? `Kode Pesanan: ${params.orderCode}` : '',
    '',
    `Nama: ${params.customerName || '-'}`,
    params.customerPhone ? `No. HP: ${params.customerPhone}` : '',
    `Tipe: ${params.orderType}`,
    params.deliveryAddress ? `Alamat Antar: ${params.deliveryAddress}` : '',
    params.deliveryFee && params.deliveryFee > 0
      ? `Ongkos Kirim: ${formatRupiah(params.deliveryFee)}`
      : '',
    params.tableOrNotes ? `Catatan/Meja: ${params.tableOrNotes}` : '',
    '',
    '*Daftar Pesanan:*',
    ...itemBlocks,
    '',
    `*Total Bayar: ${formatRupiah(params.totalAmount)}*`,
  ].filter((line) => line !== '');

  return `https://wa.me/${STORE_WA_INTL}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildStoreGeneralWhatsAppUrl(text = 'Halo Mie Jum, saya mau tanya/pesan mie.'): string {
  return `https://wa.me/${STORE_WA_INTL}?text=${encodeURIComponent(text)}`;
}

export function buildCustomerWhatsAppUpdateUrl(order: AdminOrderRecord): string | null {
  const phone = normalizeWaPhone(order.customerPhone);
  if (!phone) return null;

  const statusLabel: Record<string, string> = {
    PENDING: 'menunggu pembayaran',
    PAID: 'sudah lunas & masuk antrian dapur Chef',
    COOKING: 'sedang dimasak panas-panas oleh Chef Mie Jum',
    COMPLETED: 'SUDAH MATANG dan siap diambil / disajikan',
    CANCELLED: 'dibatalkan',
    EXPIRED: 'kedaluwarsa',
  };

  const itemsText = order.items
    .map((item) => {
      const tops = item.toppings.map((t) => t.topping.name).join(', ');
      return `- ${item.noodleBase.name} (${item.quantity}x, Pedas ${item.spicyLevel}/5)${
        tops ? ` + ${tops}` : ''
      }`;
    })
    .join('\n');

  const readyNote =
    order.status === 'COMPLETED'
      ? `\nPesananmu *SUDAH MATANG*! Silakan tunjukkan kode *${order.orderCode}* saat mengambil/menerima pesanan.`
      : '';

  const msg = [
    `Halo Kak ${order.customerName}, update pesanan *MIE JUM* (${order.orderCode}):`,
    `Status saat ini: *${statusLabel[order.status] ?? order.status}*.`,
    itemsText,
    `Total: *${formatRupiah(order.totalAmount)}*`,
    readyNote,
    '',
    'Terima kasih sudah memesan di Mie Jum!',
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}
