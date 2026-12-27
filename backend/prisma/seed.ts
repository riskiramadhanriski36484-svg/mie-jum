import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
const noodles = [
{
  name: 'Mie Kwetiau Chicken Chilioil',
  slug: 'mie-kwetiau-chicken-chilioil',
  description:
    'Kwetiau pipih lembut dengan suwiran ayam gurih dan siraman chili oil pedas harum',
  basePrice: 18000,
  model3dUrl: '/models/bowl-kwetiau-chilioil.glb',
},
{
  name: 'Mie Jebew Mentai',
  slug: 'mie-jebew-mentai',
  description:
    'Mie pedas gurih khas jebew dengan saus mentai creamy yang di-torch',
  basePrice: 19000,
  model3dUrl: '/models/bowl-mie-jebew-mentai.glb',
},
{
  name: 'Mie Bangladesh',
  slug: 'mie-bangladesh',
  description:
    'Mie nyemek kaya rempah medok dengan bumbu khas hangat dan gurih',
  basePrice: 17000,
  model3dUrl: '/models/bowl-mie-bangladesh.glb',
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
  name: 'Ayam Crispy',
  slug: 'ayam-chicken',
  price: 6000,
  model3dUrl: '/cutouts/ayam-chicken.png',
  posX: -0.3,
  posY: 0.58,
  posZ: -0.2,
  isAvailable: true,
},
{
  name: 'Pangsit Goreng',
  slug: 'pangsit-goreng',
  price: 4000,
  model3dUrl: '/cutouts/pangsit.png',
  posX: 0.35,
  posY: 0.55,
  posZ: -0.25,
  isAvailable: true,
},
{
  name: 'Saus Mentai Torch',
  slug: 'saus-mentai',
  price: 5000,
  model3dUrl: '/cutouts/saus-mentai.png',
  posX: 0.0,
  posY: 0.62,
  posZ: 0.05,
  isAvailable: true,
},
{
  name: 'Telur Setengah Mateng',
  slug: 'telur-setengah-mateng',
  price: 4000,
  model3dUrl: '/cutouts/telur-setengah-mateng.png',
  posX: 0.05,
  posY: 0.6,
  posZ: 0.0,
  isAvailable: true,
},
{
  name: 'Ayam Tabur',
  slug: 'ayam-tabur',
  price: 5000,
  model3dUrl: '/cutouts/ayam-tabur.png',
  posX: 0.32,
  posY: 0.56,
  posZ: 0.25,
  isAvailable: true,
},
{
  name: 'Daun Bawang',
  slug: 'daun-bawang',
  price: 1500,
  model3dUrl: '/cutouts/daun-bawang.png',
  posX: -0.05,
  posY: 0.64,
  posZ: 0.05,
  isAvailable: true,
},
{
  name: 'Bawang Goreng',
  slug: 'bawang-goreng',
  price: 1500,
  model3dUrl: '/cutouts/bawang-goreng.png',
  posX: 0.05,
  posY: 0.65,
  posZ: -0.05,
  isAvailable: true,
},
];

for (const topping of toppings) {
await prisma.topping.upsert({
  where: { slug: topping.slug },
  update: topping,
  create: topping,
});
}

// Nonaktifkan topping lama yang duplikat atau belum punya aset gambar asli
await prisma.topping.updateMany({
  where: {
    slug: {
      in: ['pangsit', 'telur-mata-sapi', 'bakso-sapi', 'ceker-pedas-manis'],
    },
  },
  data: { isAvailable: false },
});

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
