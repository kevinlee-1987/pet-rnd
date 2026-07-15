import { Prisma, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEV_TENANT_ID = "tenant_dev_pet_rnd";
const DEV_OWNER_ID = "user_dev_owner";
const DEV_OWNER_EMAIL = "owner@pet-rnd.local";
const DEV_BRAND_DOMAIN = "example-pet-brand.test";
const DEV_APP_ORIGIN = process.env.DEV_APP_ORIGIN || "http://127.0.0.1:3417";

const brandPolicy = {
  adapterType: "http-sitemap",
  sitemapUrl: `${DEV_APP_ORIGIN}/mock-source/sitemap.xml`,
  productUrlIncludes: "/mock-source/products/",
  limit: 10,
  fetchInSeed: false,
  access: {
    mode: "allowlist",
    respectRobotsTxt: true,
    rateLimitPerMinute: 30,
  },
  productUrlPatterns: [`${DEV_APP_ORIGIN}/mock-source/products/*`],
  notes:
    "Development-only http-sitemap example. The seed stores policy configuration only and does not fetch remote URLs.",
} satisfies Prisma.InputJsonObject;

async function main() {
  const tenant = await prisma.tenant.upsert({
    where: { id: DEV_TENANT_ID },
    update: { name: "PetR&D Dev Tenant" },
    create: {
      id: DEV_TENANT_ID,
      name: "PetR&D Dev Tenant",
    },
  });

  const owner = await prisma.user.upsert({
    where: { email: DEV_OWNER_EMAIL },
    update: {
      name: "Dev Owner",
    },
    create: {
      id: DEV_OWNER_ID,
      email: DEV_OWNER_EMAIL,
      name: "Dev Owner",
    },
  });

  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant.id,
        userId: owner.id,
      },
    },
    update: { role: "OWNER" },
    create: {
      tenantId: tenant.id,
      userId: owner.id,
      role: "OWNER",
    },
  });

  const brand = await prisma.brand.upsert({
    where: {
      tenantId_domain: {
        tenantId: tenant.id,
        domain: DEV_BRAND_DOMAIN,
      },
    },
    update: {
      name: "Example Pet Brand",
      enabled: true,
      policy: brandPolicy,
    },
    create: {
      tenantId: tenant.id,
      name: "Example Pet Brand",
      domain: DEV_BRAND_DOMAIN,
      enabled: true,
      policy: brandPolicy,
    },
  });

  console.log(
    `Seeded tenant=${tenant.id}, owner=${owner.email}, brand=${brand.domain}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
