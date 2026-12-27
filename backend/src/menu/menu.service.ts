import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateNoodleDto } from './dto/create-noodle.dto.js';
import { CreateSeasoningDto } from './dto/create-seasoning.dto.js';
import { CreateToppingDto } from './dto/create-topping.dto.js';

const DEFAULT_SEASONINGS_SEED = [
  {
    slug: 'chili-oil-signature',
    name: 'Chili Oil Signature',
    description: 'Minyak cabai sangrai dengan serpihan cabai & biji cabai asli.',
    forNoodles: 'Kwetiau & Jebew',
    imageSrc: '/cutouts/bumbu-chili-oil.png',
    left: '51%',
    top: '52%',
    widthPercent: 48,
    rotateDeg: -8,
    overlayStyle: 'chili-oil',
  },
  {
    slug: 'bumbu-rempah-bangladesh',
    name: 'Bumbu Rempah Bangladesh',
    description: 'Pasta rempah kari pekat hangat khas Mie Bangladesh.',
    forNoodles: 'Mie Bangladesh',
    imageSrc: '/cutouts/bumbu-rempah.png',
    left: '48%',
    top: '50%',
    widthPercent: 42,
    rotateDeg: 10,
    overlayStyle: 'rempah',
  },
  {
    slug: 'minyak-bawang-gurih',
    name: 'Minyak Bawang Putih',
    description: 'Minyak keemasan dengan cincangan bawang putih goreng gurih.',
    forNoodles: 'Semua Varian Mie',
    imageSrc: '/cutouts/bumbu-minyak-bawang.png',
    left: '47%',
    top: '53%',
    widthPercent: 44,
    rotateDeg: 16,
    overlayStyle: 'garlic-oil',
  },
  {
    slug: 'kecap-manis-karamel',
    name: 'Kecap Manis Pedas',
    description: 'Siraman kecap manis karamel kental penyeimbang rasa.',
    forNoodles: 'Bangladesh & Kwetiau',
    imageSrc: '/cutouts/bumbu-kecap-manis.png',
    left: '53%',
    top: '54%',
    widthPercent: 40,
    rotateDeg: -14,
    overlayStyle: 'kecap',
  },
  {
    slug: 'bubuk-cabai-sangrai',
    name: 'Bubuk Cabai Sangrai',
    description: 'Taburan serpihan cabai kasar sangrai untuk pedas ekstra.',
    forNoodles: 'Semua Varian Mie',
    imageSrc: '/cutouts/bumbu-bubuk-cabai.png',
    left: '49%',
    top: '48%',
    widthPercent: 40,
    rotateDeg: 6,
    overlayStyle: 'chili-flakes',
  },
  {
    slug: 'minyak-wijen-panggang',
    name: 'Minyak Wijen & Lada',
    description: 'Minyak wijen panggang dengan taburan wijen & lada hitam.',
    forNoodles: 'Jebew & Kwetiau',
    imageSrc: '/cutouts/bumbu-minyak-wijen.png',
    left: '52%',
    top: '49%',
    widthPercent: 43,
    rotateDeg: -12,
    overlayStyle: 'sesame',
  },
];

function inferSeasoningVisual(name = '') {
  const key = name.toLowerCase();
  if (key.includes('chili oil') || key.includes('minyak cabai')) {
    return {
      imageSrc: '/cutouts/bumbu-chili-oil.png',
      overlayStyle: 'chili-oil',
    };
  }
  if (
    key.includes('bubuk cabai') ||
    key.includes('cabai') ||
    key.includes('boncabe')
  ) {
    return {
      imageSrc: '/cutouts/bumbu-bubuk-cabai.png',
      overlayStyle: 'chili-flakes',
    };
  }
  if (key.includes('kecap') || key.includes('saos') || key.includes('saus')) {
    return {
      imageSrc: '/cutouts/bumbu-kecap-manis.png',
      overlayStyle: 'kecap',
    };
  }
  if (key.includes('wijen') || key.includes('sesame') || key.includes('truffle')) {
    return {
      imageSrc: '/cutouts/bumbu-minyak-wijen.png',
      overlayStyle: 'sesame',
    };
  }
  if (key.includes('bawang') || key.includes('minyak') || key.includes('garlic')) {
    return {
      imageSrc: '/cutouts/bumbu-minyak-bawang.png',
      overlayStyle: 'garlic-oil',
    };
  }
  return {
    imageSrc: '/cutouts/bumbu-rempah.png',
    overlayStyle: 'rempah',
  };
}

@Injectable()
export class MenuService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureDefaultSeasonings() {
    const count = await this.prisma.seasoning.count();
    if (count > 0) return;

    await this.prisma.seasoning.createMany({
      data: DEFAULT_SEASONINGS_SEED.map((s) => ({
        ...s,
        isAvailable: true,
      })),
      skipDuplicates: true,
    });
  }

  async getFullMenu() {
    await this.ensureDefaultSeasonings();
    const [noodles, toppings, seasonings] = await Promise.all([
      this.prisma.noodleBase.findMany({
        where: { isAvailable: true },
        orderBy: { basePrice: 'asc' },
      }),
      this.prisma.topping.findMany({
        where: { isAvailable: true },
        orderBy: { price: 'asc' },
      }),
      this.prisma.seasoning.findMany({
        where: { isAvailable: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return { noodles, toppings, seasonings };
  }

  async getAdminMenu() {
    await this.ensureDefaultSeasonings();
    const [noodles, toppings, seasonings] = await Promise.all([
      this.prisma.noodleBase.findMany({
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.topping.findMany({
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.seasoning.findMany({
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return { noodles, toppings, seasonings };
  }

  async getNoodleBySlug(slug: string) {
    const noodle = await this.prisma.noodleBase.findUnique({
      where: { slug },
    });
    if (!noodle) {
      throw new NotFoundException(`Varian mie "${slug}" tidak ditemukan`);
    }
    return noodle;
  }

  async createNoodle(dto: CreateNoodleDto) {
    let finalSlug = dto.slug;
    const existing = await this.prisma.noodleBase.findUnique({
      where: { slug: finalSlug },
    });
    if (existing) {
      finalSlug = `${dto.slug}-${Date.now().toString(36).slice(-4)}`;
    }

    return this.prisma.noodleBase.create({
      data: {
        name: dto.name,
        slug: finalSlug,
        description: dto.description ?? null,
        basePrice: dto.basePrice,
        model3dUrl: dto.model3dUrl ?? `/models/bowl-${finalSlug}.glb`,
        imageUrl: dto.imageUrl ?? null,
        stock: dto.stock ?? null,
        isAvailable: dto.isAvailable ?? true,
      },
    });
  }

  async updateNoodle(id: string, dto: Partial<CreateNoodleDto>) {
    return this.prisma.noodleBase.update({
      where: { id },
      data: dto,
    });
  }

  async deleteNoodle(id: string) {
    const usedCount = await this.prisma.orderItem.count({
      where: { noodleBaseId: id },
    });
    if (usedCount > 0) {
      const archived = await this.prisma.noodleBase.update({
        where: { id },
        data: { isAvailable: false },
      });
      return { deleted: false, archived: true, item: archived };
    }

    const removed = await this.prisma.noodleBase.delete({
      where: { id },
    });
    return { deleted: true, archived: false, item: removed };
  }

  async createTopping(dto: CreateToppingDto) {
    let finalSlug = dto.slug;
    const existing = await this.prisma.topping.findUnique({
      where: { slug: finalSlug },
    });
    if (existing) {
      finalSlug = `${dto.slug}-${Date.now().toString(36).slice(-4)}`;
    }

    return this.prisma.topping.create({
      data: {
        name: dto.name,
        slug: finalSlug,
        price: dto.price,
        model3dUrl: dto.model3dUrl,
        imageUrl: dto.imageUrl ?? null,
        stock: dto.stock ?? null,
        posX: dto.posX ?? 0,
        posY: dto.posY ?? 0.55,
        posZ: dto.posZ ?? 0,
        isAvailable: dto.isAvailable ?? true,
      },
    });
  }

  async updateTopping(id: string, dto: Partial<CreateToppingDto>) {
    return this.prisma.topping.update({
      where: { id },
      data: dto,
    });
  }

  async deleteTopping(id: string) {
    const usedCount = await this.prisma.orderItemTopping.count({
      where: { toppingId: id },
    });
    if (usedCount > 0) {
      const archived = await this.prisma.topping.update({
        where: { id },
        data: { isAvailable: false },
      });
      return { deleted: false, archived: true, item: archived };
    }

    const removed = await this.prisma.topping.delete({
      where: { id },
    });
    return { deleted: true, archived: false, item: removed };
  }

  async createSeasoning(dto: CreateSeasoningDto) {
    const baseSlug =
      dto.slug?.trim() ||
      dto.name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      `bumbu-${Date.now()}`;
    let finalSlug = baseSlug;
    const existing = await this.prisma.seasoning.findUnique({
      where: { slug: finalSlug },
    });
    if (existing) {
      finalSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    }

    const visual = inferSeasoningVisual(dto.name);
    const totalCount = await this.prisma.seasoning.count();
    const slots = [
      { left: '46%', top: '54%', rotateDeg: -10 },
      { left: '54%', top: '48%', rotateDeg: 14 },
      { left: '49%', top: '51%', rotateDeg: 4 },
    ];
    const slot = slots[totalCount % slots.length];

    return this.prisma.seasoning.create({
      data: {
        name: dto.name.trim(),
        slug: finalSlug,
        description: dto.description?.trim() || 'Racikan bumbu & minyak tambahan.',
        forNoodles: dto.forNoodles?.trim() || 'Semua Varian Mie',
        imageSrc: dto.imageSrc?.trim() || visual.imageSrc,
        overlayStyle: dto.overlayStyle?.trim() || visual.overlayStyle,
        left: slot.left,
        top: slot.top,
        widthPercent: dto.widthPercent ?? 40,
        rotateDeg: dto.rotateDeg ?? slot.rotateDeg,
        isAvailable: dto.isAvailable ?? true,
      },
    });
  }

  async updateSeasoning(id: string, dto: Partial<CreateSeasoningDto>) {
    return this.prisma.seasoning.update({
      where: { id },
      data: dto,
    });
  }

  async deleteSeasoning(id: string) {
    return this.prisma.seasoning.delete({
      where: { id },
    });
  }

  async resetDefaultSeasonings() {
    await this.prisma.seasoning.deleteMany({});
    await this.prisma.seasoning.createMany({
      data: DEFAULT_SEASONINGS_SEED.map((s) => ({ ...s, isAvailable: true })),
    });
    return this.prisma.seasoning.findMany({
      orderBy: { createdAt: 'asc' },
    });
  }
}
