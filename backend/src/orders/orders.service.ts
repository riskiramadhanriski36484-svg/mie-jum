import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { ALLOWED_ORDER_STATUSES, type OrderStatusType } from './dto/update-order-status.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';

interface MidtransSnapResponse {
  token: string;
  redirect_url: string;
}

interface MidtransNotificationBody {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  fraud_status?: string;
}

const DELIVERY_ZONE_FEES: Record<'NEAR' | 'CITY' | 'FAR', number> = {
  NEAR: 5000,
  CITY: 10000,
  FAR: 15000,
};

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  private getSnapBaseUrl(): string {
    const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';
    return isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
  }

  private getServerKey(): string {
    const key = process.env.MIDTRANS_SERVER_KEY?.trim();
    if (!key) {
      throw new BadRequestException('MIDTRANS_SERVER_KEY belum diatur di .env');
    }
    return key;
  }

  async createOrder(dto: CreateOrderDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Minimal harus ada 1 item pesanan');
    }

    const noodleIds = [...new Set(dto.items.map((i) => i.noodleBaseId))];
    const toppingIds = [
      ...new Set(
        dto.items.flatMap((i) => (i.toppings ?? []).map((t) => t.toppingId)),
      ),
    ];

    const [noodles, toppings] = await Promise.all([
      this.prisma.noodleBase.findMany({
        where: { id: { in: noodleIds }, isAvailable: true },
      }),
      toppingIds.length > 0
        ? this.prisma.topping.findMany({
            where: { id: { in: toppingIds }, isAvailable: true },
          })
        : Promise.resolve([]),
    ]);

    const noodleMap = new Map(noodles.map((n) => [n.id, n]));
    const toppingMap = new Map(toppings.map((t) => [t.id, t]));

    const noodleUsage = new Map<string, number>();
    const toppingUsage = new Map<string, number>();

    let grandTotal = 0;

    const preparedItems = dto.items.map((item) => {
      const noodle = noodleMap.get(item.noodleBaseId);
      if (!noodle) {
        throw new BadRequestException(
          `Varian mie tidak ditemukan atau sedang tidak tersedia: ${item.noodleBaseId}`,
        );
      }

      const qty = Math.max(1, item.quantity);
      noodleUsage.set(noodle.id, (noodleUsage.get(noodle.id) ?? 0) + qty);
      const spicyLevel = Math.min(5, Math.max(0, item.spicyLevel ?? 1));

      const preparedToppings = (item.toppings ?? []).map((tDto) => {
        const topping = toppingMap.get(tDto.toppingId);
        if (!topping) {
          throw new BadRequestException(
            `Topping tidak ditemukan atau sedang tidak tersedia: ${tDto.toppingId}`,
          );
        }
        const tQty = Math.max(1, tDto.quantity ?? 1);
        toppingUsage.set(
          topping.id,
          (toppingUsage.get(topping.id) ?? 0) + tQty * qty,
        );
        return {
          toppingId: topping.id,
          quantity: tQty,
          unitPrice: topping.price,
        };
      });

      const toppingsPerBowl = preparedToppings.reduce(
        (acc, t) => acc + t.unitPrice * t.quantity,
        0,
      );
      const bowlPrice = noodle.basePrice + toppingsPerBowl;
      const subtotal = bowlPrice * qty;
      grandTotal += subtotal;

      return {
        noodleBaseId: noodle.id,
        spicyLevel,
        quantity: qty,
        unitPrice: noodle.basePrice,
        subtotal,
        toppings: {
          create: preparedToppings,
        },
      };
    });

    // Validasi ketersediaan stok harian
    for (const [id, needed] of noodleUsage.entries()) {
      const noodle = noodleMap.get(id)!;
      if (noodle.stock !== null && noodle.stock < needed) {
        throw new BadRequestException(
          `Stok ${noodle.name} tidak mencukupi (tersisa ${noodle.stock} porsi).`,
        );
      }
    }
    for (const [id, needed] of toppingUsage.entries()) {
      const topping = toppingMap.get(id)!;
      if (topping.stock !== null && topping.stock < needed) {
        throw new BadRequestException(
          `Stok topping ${topping.name} tidak mencukupi (tersisa ${topping.stock}).`,
        );
      }
    }

    const orderType = dto.orderType ?? 'DINE_IN';
    let deliveryFee = 0;
    let deliveryZone: string | null = null;
    let deliveryAddress: string | null = null;

    if (orderType === 'DELIVERY') {
      const addr = dto.deliveryAddress?.trim() ?? '';
      if (!addr) {
        throw new BadRequestException(
          'Alamat pengantaran wajib diisi untuk pesanan Delivery.',
        );
      }
      const zone = dto.deliveryZone ?? 'CITY';
      deliveryZone = zone;
      deliveryAddress = addr;
      deliveryFee = DELIVERY_ZONE_FEES[zone] ?? 10000;
      grandTotal += deliveryFee;
    }

    const orderCode = `MIE-${Date.now()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const order = await this.prisma.$transaction(async (tx) => {
      for (const [id, needed] of noodleUsage.entries()) {
        const n = noodleMap.get(id)!;
        if (n.stock !== null) {
          await tx.noodleBase.update({
            where: { id },
            data: { stock: Math.max(0, n.stock - needed) },
          });
        }
      }
      for (const [id, needed] of toppingUsage.entries()) {
        const t = toppingMap.get(id)!;
        if (t.stock !== null) {
          await tx.topping.update({
            where: { id },
            data: { stock: Math.max(0, t.stock - needed) },
          });
        }
      }

      return tx.order.create({
        data: {
          orderCode,
          customerName: dto.customerName,
          customerPhone: dto.customerPhone ?? null,
          orderType,
          tableOrNotes: dto.tableOrNotes ?? null,
          deliveryZone,
          deliveryAddress,
          deliveryFee,
          totalAmount: grandTotal,
          items: {
            create: preparedItems,
          },
        },
        include: {
          items: {
            include: {
              noodleBase: true,
              toppings: { include: { topping: true } },
            },
          },
        },
      });
    });

    // Pesanan langsung via WhatsApp langsung tercatat di Admin tanpa membuka Snap Midtrans
    if (dto.paymentMethod === 'WHATSAPP') {
      void this.notifyOwnerNewOrder(order);
      return order;
    }

    const serverKey = this.getServerKey();
    const authHeader = Buffer.from(`${serverKey}:`).toString('base64');

    const snapRes = await fetch(this.getSnapBaseUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: order.orderCode,
          gross_amount: order.totalAmount,
        },
        customer_details: {
          first_name: order.customerName,
          phone: order.customerPhone ?? undefined,
        },
      }),
    });

    if (!snapRes.ok) {
      const errorText = await snapRes.text();
      throw new BadRequestException(
        `Gagal membuat transaksi Midtrans: ${errorText}`,
      );
    }

    const snapData = (await snapRes.json()) as MidtransSnapResponse;

    const updatedOrder = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        snapToken: snapData.token,
        redirectUrl: snapData.redirect_url,
      },
      include: {
        items: {
          include: {
            noodleBase: true,
            toppings: { include: { topping: true } },
          },
        },
      },
    });

    void this.notifyOwnerNewOrder(updatedOrder);
    return updatedOrder;
  }

  async listOrders(status?: string) {
    const normalizedStatus = status?.toUpperCase().trim();
    const isValidStatus =
      normalizedStatus &&
      (ALLOWED_ORDER_STATUSES as readonly string[]).includes(normalizedStatus);

    const [allOrders, filteredOrders] = await Promise.all([
      this.prisma.order.findMany({
        select: {
          totalAmount: true,
          status: true,
          paidAt: true,
          createdAt: true,
        },
      }),
      this.prisma.order.findMany({
        where: isValidStatus
          ? { status: normalizedStatus as OrderStatusType }
          : undefined,
        orderBy: { createdAt: 'desc' },
        include: {
          items: {
            include: {
              noodleBase: true,
              toppings: { include: { topping: true } },
            },
          },
        },
      }),
    ]);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const paidStatuses = new Set(['PAID', 'COOKING', 'COMPLETED']);
    let totalRevenuePaid = 0;
    let todayRevenue = 0;
    let pendingRevenue = 0;
    let paidCount = 0;
    let cookingCount = 0;
    let completedCount = 0;
    let pendingCount = 0;
    let cancelledCount = 0;

    for (const o of allOrders) {
      if (paidStatuses.has(o.status)) {
        totalRevenuePaid += o.totalAmount;
        const paidDate = o.paidAt ?? o.createdAt;
        if (paidDate >= todayStart) {
          todayRevenue += o.totalAmount;
        }
      }
      if (o.status === 'PENDING') {
        pendingRevenue += o.totalAmount;
        pendingCount += 1;
      } else if (o.status === 'PAID') {
        paidCount += 1;
      } else if (o.status === 'COOKING') {
        cookingCount += 1;
      } else if (o.status === 'COMPLETED') {
        completedCount += 1;
      } else if (o.status === 'CANCELLED' || o.status === 'EXPIRED') {
        cancelledCount += 1;
      }
    }

    return {
      summary: {
        totalRevenuePaid,
        todayRevenue,
        pendingRevenue,
        totalOrders: allOrders.length,
        paidCount,
        cookingCount,
        completedCount,
        pendingCount,
        cancelledCount,
      },
      orders: filteredOrders,
    };
  }

  async updateOrderStatus(id: string, status: OrderStatusType) {
    const existing = await this.prisma.order.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Order ${id} tidak ditemukan`);
    }

    const paidStatuses = new Set<OrderStatusType>([
      'PAID',
      'COOKING',
      'COMPLETED',
    ]);
    const nextPaidAt = paidStatuses.has(status)
      ? existing.paidAt ?? new Date()
      : existing.paidAt;

    const updated = await this.prisma.order.update({
      where: { id },
      data: {
        status,
        paidAt: nextPaidAt,
      },
      include: {
        items: {
          include: {
            noodleBase: true,
            toppings: { include: { topping: true } },
          },
        },
      },
    });

    let waNotification: { sent: boolean; target?: string; reason?: string } | undefined;

    if (
      (status === 'COOKING' || status === 'COMPLETED') &&
      updated.customerPhone
    ) {
      waNotification = await this.sendCustomerStatusWhatsApp(
        updated.customerPhone,
        updated.customerName,
        updated.orderCode,
        status,
        updated.totalAmount,
        updated.items.map(
          (i) => `${i.noodleBase.name} (${i.quantity}x)`,
        ),
      );
    }

    return {
      ...updated,
      waNotification,
    };
  }

  private normalizeWaNumber(rawPhone?: string | null): string {
    const digits = (rawPhone ?? '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    if (digits.startsWith('62')) return digits;
    return `62${digits}`;
  }

  private async sendViaFonnte(
    rawPhone: string,
    message: string,
  ): Promise<{ sent: boolean; target?: string; reason?: string }> {
    const gatewayUrl =
      process.env.WA_GATEWAY_URL?.trim() || 'https://api.fonnte.com/send';
    const gatewayToken = process.env.WA_GATEWAY_TOKEN?.trim();
    if (!gatewayToken) {
      return { sent: false, reason: 'WA_GATEWAY_TOKEN belum diatur di .env' };
    }

    const target = this.normalizeWaNumber(rawPhone);
    if (!target) {
      return { sent: false, reason: 'Nomor WhatsApp tujuan tidak valid' };
    }

    try {
      const formBody = new URLSearchParams();
      formBody.append('target', target);
      formBody.append('message', message);
      formBody.append('countryCode', '62');

      const res = await fetch(gatewayUrl, {
        method: 'POST',
        headers: {
          Authorization: gatewayToken,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
      });

      const rawText = await res.text();
      let parsed: { status?: boolean; reason?: string; detail?: unknown } = {};
      try {
        parsed = JSON.parse(rawText) as typeof parsed;
      } catch {
        // Non-JSON response fallback
      }

      if (!res.ok || parsed.status === false) {
        const reason =
          parsed.reason ||
          (typeof parsed.detail === 'string' ? parsed.detail : undefined) ||
          `HTTP ${res.status}`;
        console.warn(`[Fonnte] Gagal kirim ke ${target}: ${reason}`);
        return { sent: false, target, reason };
      }

      console.log(`[Fonnte] Notifikasi WA terkirim ke ${target}`);
      return { sent: true, target };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network error';
      console.warn(`[Fonnte] Error kirim ke ${target}: ${reason}`);
      return { sent: false, target, reason };
    }
  }

  private async notifyOwnerNewOrder(order: {
    orderCode: string;
    customerName: string;
    customerPhone: string | null;
    orderType: string;
    deliveryAddress?: string | null;
    deliveryFee?: number;
    totalAmount: number;
    items: {
      quantity: number;
      noodleBase: { name: string };
      toppings?: { quantity: number; topping: { name: string } }[];
    }[];
  }) {
    const ownerPhone = process.env.STORE_OWNER_WA?.trim();
    if (!ownerPhone) return;

    const itemSummary = order.items
      .map((i) => {
        const tNames =
          i.toppings && i.toppings.length > 0
            ? ` (+ ${i.toppings
                .map((t) =>
                  t.quantity > 1
                    ? `${t.topping.name} x${t.quantity}`
                    : t.topping.name,
                )
                .join(', ')})`
            : '';
        return `- ${i.noodleBase.name} (${i.quantity}x)${tNames}`;
      })
      .join('\n');

    const lines = [
      '*PESANAN BARU MASUK - MIE JUM*',
      `Kode: *${order.orderCode}*`,
      `Pemesan: ${order.customerName}${order.customerPhone ? ` (${order.customerPhone})` : ''}`,
      `Tipe: ${order.orderType}`,
      order.deliveryAddress ? `Alamat: ${order.deliveryAddress}` : '',
      order.deliveryFee && order.deliveryFee > 0
        ? `Ongkir: Rp ${order.deliveryFee.toLocaleString('id-ID')}`
        : '',
      itemSummary,
      `Total: Rp ${order.totalAmount.toLocaleString('id-ID')}`,
    ].filter(Boolean);

    await this.sendViaFonnte(ownerPhone, lines.join('\n'));
  }

  private async sendCustomerStatusWhatsApp(
    rawPhone: string,
    customerName: string,
    orderCode: string,
    status: 'COOKING' | 'COMPLETED',
    totalAmount: number,
    itemNames: string[],
  ) {
    const itemsText = itemNames.map((n) => `- ${n}`).join('\n');
    const message =
      status === 'COMPLETED'
        ? [
            `Halo Kak *${customerName}*, pesanan *MIE JUM* kamu (*${orderCode}*) *SUDAH MATANG* & siap diambil/disajikan! 🍜`,
            '',
            itemsText,
            `Total: Rp ${totalAmount.toLocaleString('id-ID')}`,
            '',
            `Tunjukkan kode *${orderCode}* saat mengambil pesanan. Terima kasih sudah memesan di Mie Jum!`,
          ].join('\n')
        : [
            `Halo Kak *${customerName}*, Chef Mie Jum mulai memasak pesanan kamu (*${orderCode}*)! 🔥`,
            '',
            itemsText,
            'Kami akan mengabari lagi begitu pesanan sudah matang.',
          ].join('\n');

    return this.sendViaFonnte(rawPhone, message);
  }

  async deleteOrder(id: string) {
    const existing = await this.prisma.order.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Order ${id} tidak ditemukan`);
    }

    await this.prisma.order.delete({ where: { id } });
    return { deleted: true, orderCode: existing.orderCode };
  }

  async clearAllOrders() {
    const result = await this.prisma.order.deleteMany({});
    return { deletedCount: result.count };
  }

  async getOrderByCode(orderCode: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderCode },
      include: {
        items: {
          include: {
            noodleBase: true,
            toppings: { include: { topping: true } },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order ${orderCode} tidak ditemukan`);
    }
    return order;
  }

  async handleMidtransWebhook(payload: MidtransNotificationBody) {
    const serverKey = this.getServerKey();
    const orderId = String(payload.order_id ?? '').trim();
    const statusCode = String(payload.status_code ?? '').trim();
    const grossAmount = String(payload.gross_amount ?? '').trim();
    const receivedSignature = String(payload.signature_key ?? '').trim();

    const rawSignature = `${orderId}${statusCode}${grossAmount}${serverKey}`;
    const expectedSignature = crypto
      .createHash('sha512')
      .update(rawSignature)
      .digest('hex');

    console.log('RAW_SIGNATURE:', rawSignature);
    console.log('EXPECTED_SIGNATURE:', expectedSignature);
    console.log('RECEIVED_SIGNATURE:', receivedSignature);

    if (expectedSignature !== receivedSignature) {
      throw new BadRequestException('Signature webhook Midtrans tidak valid');
    }

    const order = await this.prisma.order.findUnique({
      where: { orderCode: orderId },
    });

    if (!order) {
      throw new NotFoundException(`Order ${orderId} tidak ditemukan`);
    }

    const txStatus = payload.transaction_status;
    const fraudStatus = payload.fraud_status;

    let nextStatus = order.status;
    let paidAt = order.paidAt;

    if (txStatus === 'capture') {
      if (fraudStatus === 'challenge') {
        nextStatus = 'PENDING';
      } else {
        nextStatus = 'PAID';
        paidAt = paidAt ?? new Date();
      }
    } else if (txStatus === 'settlement') {
      nextStatus = 'PAID';
      paidAt = paidAt ?? new Date();
    } else if (txStatus === 'expire') {
      nextStatus = 'EXPIRED';
    } else if (txStatus === 'cancel' || txStatus === 'deny') {
      nextStatus = 'CANCELLED';
    } else if (txStatus === 'pending') {
      nextStatus = 'PENDING';
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        paidAt,
      },
    });

    return { received: true, orderCode: order.orderCode, status: nextStatus };
  }
}