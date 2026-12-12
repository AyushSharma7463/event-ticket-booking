import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { getEnv } from "./env.js";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

function createPrismaClient(): { prisma: PrismaClient; pool: Pool } {
  const { DATABASE_URL } = getEnv();
  const pool = globalForPrisma.pgPool ?? new Pool({ connectionString: DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.pgPool = pool;
    globalForPrisma.prisma = prisma;
  }

  return { prisma, pool };
}

const { prisma, pool } = createPrismaClient();

export { prisma };

/**
 * Gracefully closes Prisma Client and its underlying PostgreSQL connection pool.
 */
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
  await pool.end();
}
