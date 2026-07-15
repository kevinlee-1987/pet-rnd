-- CreateEnum
CREATE TYPE "CrawlStatus" AS ENUM ('pending', 'running', 'done', 'failed');

-- CreateTable
CREATE TABLE "CrawlTask" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "status" "CrawlStatus" NOT NULL DEFAULT 'pending',
    "productCount" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrawlTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CrawlTask_tenantId_status_idx" ON "CrawlTask"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CrawlTask_tenantId_domain_key" ON "CrawlTask"("tenantId", "domain");

-- AddForeignKey
ALTER TABLE "CrawlTask" ADD CONSTRAINT "CrawlTask_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
