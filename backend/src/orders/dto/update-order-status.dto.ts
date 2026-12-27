import { IsIn } from 'class-validator';

export const ALLOWED_ORDER_STATUSES = [
  'PENDING',
  'PAID',
  'COOKING',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const;

export type OrderStatusType = (typeof ALLOWED_ORDER_STATUSES)[number];

export class UpdateOrderStatusDto {
  @IsIn(ALLOWED_ORDER_STATUSES)
  status!: OrderStatusType;
}
