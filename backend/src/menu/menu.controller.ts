import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsString } from 'class-validator';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AdminGuard } from '../admin/admin-auth.js';
import { CreateNoodleDto } from './dto/create-noodle.dto.js';
import { CreateSeasoningDto } from './dto/create-seasoning.dto.js';
import { CreateToppingDto } from './dto/create-topping.dto.js';
import { MenuService } from './menu.service.js';

class UploadImageDto {
  @IsString()
  dataUrl!: string;

  @IsString()
  filename!: string;
}

@Controller('menu')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @UseGuards(AdminGuard)
  @Post('upload-image')
  async uploadImage(@Body() dto: UploadImageDto) {
    const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i.exec(
      dto.dataUrl.trim(),
    );
    if (!match) {
      throw new BadRequestException(
        'Format gambar tidak valid. Gunakan PNG, JPG, atau WEBP.',
      );
    }

    const extRaw = match[1].toLowerCase();
    const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      throw new BadRequestException('Ukuran gambar maksimal 5 MB.');
    }

    const safeStem =
      dto.filename
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || 'produk';

    const outName = `${safeStem}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, outName), buffer);

    return {
      imageUrl: `/uploads/${outName}`,
    };
  }

  @Get()
  getMenu() {
    return this.menuService.getFullMenu();
  }

  @UseGuards(AdminGuard)
  @Get('admin')
  getAdminMenu() {
    return this.menuService.getAdminMenu();
  }

  @Get('noodles/:slug')
  getNoodle(@Param('slug') slug: string) {
    return this.menuService.getNoodleBySlug(slug);
  }

  @UseGuards(AdminGuard)
  @Post('noodles')
  createNoodle(@Body() dto: CreateNoodleDto) {
    return this.menuService.createNoodle(dto);
  }

  @UseGuards(AdminGuard)
  @Patch('noodles/:id')
  updateNoodle(
    @Param('id') id: string,
    @Body() dto: Partial<CreateNoodleDto>,
  ) {
    return this.menuService.updateNoodle(id, dto);
  }

  @UseGuards(AdminGuard)
  @Delete('noodles/:id')
  deleteNoodle(@Param('id') id: string) {
    return this.menuService.deleteNoodle(id);
  }

  @UseGuards(AdminGuard)
  @Post('toppings')
  createTopping(@Body() dto: CreateToppingDto) {
    return this.menuService.createTopping(dto);
  }

  @UseGuards(AdminGuard)
  @Patch('toppings/:id')
  updateTopping(
    @Param('id') id: string,
    @Body() dto: Partial<CreateToppingDto>,
  ) {
    return this.menuService.updateTopping(id, dto);
  }

  @UseGuards(AdminGuard)
  @Delete('toppings/:id')
  deleteTopping(@Param('id') id: string) {
    return this.menuService.deleteTopping(id);
  }

  @UseGuards(AdminGuard)
  @Post('seasonings')
  createSeasoning(@Body() dto: CreateSeasoningDto) {
    return this.menuService.createSeasoning(dto);
  }

  @UseGuards(AdminGuard)
  @Patch('seasonings/:id')
  updateSeasoning(
    @Param('id') id: string,
    @Body() dto: Partial<CreateSeasoningDto>,
  ) {
    return this.menuService.updateSeasoning(id, dto);
  }

  @UseGuards(AdminGuard)
  @Delete('seasonings/:id')
  deleteSeasoning(@Param('id') id: string) {
    return this.menuService.deleteSeasoning(id);
  }

  @UseGuards(AdminGuard)
  @Post('seasonings/reset')
  resetSeasonings() {
    return this.menuService.resetDefaultSeasonings();
  }
}
