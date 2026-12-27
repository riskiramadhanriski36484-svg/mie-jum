import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../admin/admin-auth.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @UseGuards(AdminGuard)
  @Get()
  listAll(@Query('status') status?: string) {
    return this.ordersService.listOrders(status);
  }

  @UseGuards(AdminGuard)
  @Delete()
  clearAll() {
    return this.ordersService.clearAllOrders();
  }

  @Post()
  create(@Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(dto);
  }

  @Get(':orderCode')
  findOne(@Param('orderCode') orderCode: string) {
    return this.ordersService.getOrderByCode(orderCode);
  }

  @UseGuards(AdminGuard)
  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.ordersService.updateOrderStatus(id, dto.status);
  }

  @UseGuards(AdminGuard)
  @Delete(':id')
  removeOrder(@Param('id') id: string) {
    return this.ordersService.deleteOrder(id);
  }

  @Post('webhook/midtrans')
  midtransWebhook(@Body() payload: any) {
    return this.ordersService.handleMidtransWebhook(payload);
  }
}