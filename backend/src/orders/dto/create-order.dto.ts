import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export type OrderTypeInput = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';

export class OrderItemToppingDto {
  @IsString()
  toppingId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}

export class CreateOrderItemDto {
  @IsString()
  noodleBaseId!: string;

  @IsOptional()
  @IsInt()
  spicyLevel?: number;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemToppingDto)
  toppings?: OrderItemToppingDto[];
}

export class CreateOrderDto {
  @IsString()
  customerName!: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsIn(['DINE_IN', 'TAKEAWAY', 'DELIVERY'])
  orderType?: OrderTypeInput;

  @IsOptional()
  @IsString()
  tableOrNotes?: string;

  @IsOptional()
  @IsIn(['NEAR', 'CITY', 'FAR'])
  deliveryZone?: 'NEAR' | 'CITY' | 'FAR';

  @IsOptional()
  @IsString()
  deliveryAddress?: string;

  @IsOptional()
  @IsIn(['MIDTRANS', 'WHATSAPP'])
  paymentMethod?: 'MIDTRANS' | 'WHATSAPP';

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}