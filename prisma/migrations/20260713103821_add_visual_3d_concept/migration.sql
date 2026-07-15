-- CreateEnum
CREATE TYPE "Visual3DStatus" AS ENUM ('QUEUED', 'GENERATING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "Visual3DConcept" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conceptVersionId" TEXT NOT NULL,
    "status" "Visual3DStatus" NOT NULL DEFAULT 'QUEUED',
    "assetClass" TEXT NOT NULL DEFAULT 'AI_3D_CONCEPT',
    "prompt" TEXT NOT NULL,
    "params" JSONB,
    "provider" TEXT,
    "model" TEXT,
    "modelVersion" TEXT,
    "promptVersion" TEXT,
    "parentId" TEXT,
    "cost" DECIMAL(12,4),
    "currency" TEXT,
    "actorId" TEXT,
    "selected" BOOLEAN NOT NULL DEFAULT false,
    "renders" JSONB,
    "materialPresets" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Visual3DConcept_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Visual3DConcept_tenantId_conceptVersionId_idx" ON "Visual3DConcept"("tenantId", "conceptVersionId");

-- CreateIndex
CREATE INDEX "Visual3DConcept_tenantId_status_idx" ON "Visual3DConcept"("tenantId", "status");

-- AddForeignKey
ALTER TABLE "Visual3DConcept" ADD CONSTRAINT "Visual3DConcept_conceptVersionId_fkey" FOREIGN KEY ("conceptVersionId") REFERENCES "ConceptVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visual3DConcept" ADD CONSTRAINT "Visual3DConcept_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Visual3DConcept"("id") ON DELETE SET NULL ON UPDATE CASCADE;
