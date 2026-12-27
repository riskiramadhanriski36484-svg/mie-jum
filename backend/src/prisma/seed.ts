import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const noodles = [
    {
      name: 'Mie Keriting Original',
      slug: 'mie-keriting-original',
      description: 'Tekstur kenyal khas dengan bumbu gurih racikan rumah',
      basePrice: 15000,
      model3dUrl: '/models/bowl-mie-keriting.glb',
    },
    {
      name: 'Mie Lebar Chili Oil',
      slug: 'mie-lebar-chili-oil',
      description: 'Mie pipih lebar dengan aroma minyak cabai sangrai',
      basePrice: 18000,
      model3dUrl: '/models/bowl-mie-lebar.glb',
    },
  ];

  for (const item of noodles) {
    await prisma.noodleBase.upsert({
      where: { slug: item.slug },
      update: item,
      create: item,
    });
  }

  const toppings = [
    {
      name: 'Pangsit Goreng',
      slug: 'pangsit-goreng',
      price: 4000,
      model3dUrl: '/models/topping-pangsit.glb',
      posX: -0.35,
      posY: 0.55,
      posZ: 0.15,
    },
    {
      name: 'Bakso Sapi',
      slug: 'bakso-sapi',
      price: 5000,
      model3dUrl: '/models/topping-bakso.glb',
      posX: 0.35,
      posY: 0.55,
      posZ: 0.1,
    },
    {
      name: 'Ceker Pedas Manis',
      slug: 'ceker-pedas-manis',
      price: 6000,
      model3dUrl: '/models/topping-ceker.glb',
      posX: 0.0,
      posY: 0.6,
      posZ: -0.25,
    },
  ];

  for (const topping of toppings) {
    await prisma.topping.upsert({
      where: { slug: topping.slug },
      update: topping,
      create: topping,
    });
  }

  console.log('Seed data menu mie & topping berhasil.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
