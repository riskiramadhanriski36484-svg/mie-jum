import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly pool: Pool;

  constructor() {
    const rawUrl = process.env.DATABASE_URL ?? "";
    const connectionString = rawUrl.replace(
      /([?&])sslmode=[^&]*(&|$)/,
      (_, sep, tail) => (tail ? sep : ""),
    );
    const useSsl =
      process.env.NODE_ENV === "production" ||
      /supabase\.com|supabase\.co|pooler\.supabase|neon\.tech/i.test(rawUrl) ||
      /sslmode=(require|verify-ca|verify-full)/i.test(rawUrl);

    const pool = new Pool({
      connectionString,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });

    const adapter = new PrismaPg(pool);
    super({ adapter });
    this.pool = pool;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this.pool.end();
  }
}