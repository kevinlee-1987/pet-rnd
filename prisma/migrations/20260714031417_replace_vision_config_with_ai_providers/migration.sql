/*
  Warnings:

  - You are about to drop the `VisionModelConfig` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "AiProviderId" AS ENUM ('gemini', 'openai', 'claude', 'deepseek', 'qwen', 'doubao', 'tripo', 'meshy', 'rodin', 'custom3d');

-- CreateEnum
CREATE TYPE "AiProviderKind" AS ENUM ('llm', 'three_d');

-- CreateEnum
CREATE TYPE "AiCapability" AS ENUM ('vision', 'image', 'three_d');

-- CreateEnum
CREATE TYPE "AiTestStatus" AS ENUM ('untested', 'ok', 'failed');

-- DropForeignKey
ALTER TABLE "VisionModelConfig" DROP CONSTRAINT "VisionModelConfig_tenantId_fkey";

-- DropTable
DROP TABLE "VisionModelConfig";

-- DropEnum
DROP TYPE "VisionTestStatus";

-- DropEnum
DROP TYPE "VisionVendor";

-- CreateTable
CREATE TABLE "AiProviderConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "provider" "AiProviderId" NOT NULL,
    "kind" "AiProviderKind" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "apiKeyCipher" TEXT,
    "apiKeyLast4" TEXT,
    "baseUrl" TEXT,
    "fetchedModels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastTestStatus" "AiTestStatus" NOT NULL DEFAULT 'untested',
    "lastTestMessage" TEXT,
    "lastTestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiProviderConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiCapabilityBinding" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "capability" "AiCapability" NOT NULL,
    "provider" "AiProviderId" NOT NULL,
    "model" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiCapabilityBinding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiProviderConfig_tenantId_kind_idx" ON "AiProviderConfig"("tenantId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "AiProviderConfig_tenantId_provider_key" ON "AiProviderConfig"("tenantId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "AiCapabilityBinding_tenantId_capability_key" ON "AiCapabilityBinding"("tenantId", "capability");

-- AddForeignKey
ALTER TABLE "AiProviderConfig" ADD CONSTRAINT "AiProviderConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCapabilityBinding" ADD CONSTRAINT "AiCapabilityBinding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
