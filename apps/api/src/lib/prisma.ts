import { PrismaClient } from "../generated/prisma/client.js";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

function resolveStagingDatasource() {
  if (process.env.USE_STAGING_DB !== "true") {
    return undefined;
  }

  const stagingUrl = (process.env.SEED_DATABASE_URL || "").trim();
  if (!stagingUrl) {
    throw new Error(
      "USE_STAGING_DB=true requires SEED_DATABASE_URL to be set. Refusing to fall back to DATABASE_URL."
    );
  }

  const prodUrl = (process.env.DATABASE_URL || "").trim();
  if (prodUrl) {
    const stagingHost = new URL(stagingUrl).hostname;
    const prodHost = new URL(prodUrl).hostname;
    if (stagingHost === prodHost) {
      throw new Error(
        `SEED_DATABASE_URL host (${stagingHost}) matches DATABASE_URL host. Refusing to use production database in staging mode.`
      );
    }
  }

  return { db: { url: stagingUrl } };
}

const datasources = resolveStagingDatasource();

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    ...(datasources ? { datasources } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
