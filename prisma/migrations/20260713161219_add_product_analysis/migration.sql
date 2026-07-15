-- CreateEnum
CREATE TYPE "AnalysisStatus" AS ENUM ('PENDING', 'ANALYZING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "ProductAnalysis" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceProductId" TEXT NOT NULL,
    "status" "AnalysisStatus" NOT NULL DEFAULT 'READY',
    "category" TEXT,
    "style" TEXT,
    "priceTier" TEXT,
    "audience" TEXT,
    "material" TEXT,
    "structure" TEXT,
    "functionDesign" TEXT,
    "sellingPoint" TEXT,
    "colorPalette" TEXT[],
    "tags" TEXT[],
    "model" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductAnalysis_sourceProductId_key" ON "ProductAnalysis"("sourceProductId");

-- CreateIndex
CREATE INDEX "ProductAnalysis_tenantId_category_idx" ON "ProductAnalysis"("tenantId", "category");

-- CreateIndex
CREATE INDEX "ProductAnalysis_tenantId_style_idx" ON "ProductAnalysis"("tenantId", "style");

-- CreateIndex
CREATE INDEX "ProductAnalysis_tenantId_priceTier_idx" ON "ProductAnalysis"("tenantId", "priceTier");

-- CreateIndex
CREATE INDEX "ProductAnalysis_tenantId_audience_idx" ON "ProductAnalysis"("tenantId", "audience");

-- AddForeignKey
ALTER TABLE "ProductAnalysis" ADD CONSTRAINT "ProductAnalysis_sourceProductId_fkey" FOREIGN KEY ("sourceProductId") REFERENCES "SourceProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;
