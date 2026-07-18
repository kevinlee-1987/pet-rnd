-- CreateTable
CREATE TABLE "ConceptCanvas" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conceptId" TEXT NOT NULL,
    "graph" JSONB NOT NULL DEFAULT '{"nodes":[],"edges":[]}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConceptCanvas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConceptCanvas_conceptId_key" ON "ConceptCanvas"("conceptId");

-- CreateIndex
CREATE INDEX "ConceptCanvas_tenantId_idx" ON "ConceptCanvas"("tenantId");

-- AddForeignKey
ALTER TABLE "ConceptCanvas" ADD CONSTRAINT "ConceptCanvas_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "ProductConcept"("id") ON DELETE CASCADE ON UPDATE CASCADE;
