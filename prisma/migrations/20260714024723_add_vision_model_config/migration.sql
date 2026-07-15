-- CreateEnum
CREATE TYPE "VisionVendor" AS ENUM ('openai', 'google', 'bytedance', 'alibaba', 'custom');

-- CreateEnum
CREATE TYPE "VisionTestStatus" AS ENUM ('untested', 'ok', 'failed');

-- CreateTable
CREATE TABLE "VisionModelConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "vendor" "VisionVendor" NOT NULL DEFAULT 'custom',
    "baseUrl" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "apiKeyCipher" TEXT NOT NULL,
    "apiKeyLast4" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "lastTestStatus" "VisionTestStatus" NOT NULL DEFAULT 'untested',
    "lastTestMessage" TEXT,
    "lastTestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisionModelConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VisionModelConfig_tenantId_isActive_idx" ON "VisionModelConfig"("tenantId", "isActive");

-- AddForeignKey
ALTER TABLE "VisionModelConfig" ADD CONSTRAINT "VisionModelConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
