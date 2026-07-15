-- AlterTable
ALTER TABLE "DevelopmentProject" ADD COLUMN     "ownershipComplete" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "testsPassed" BOOLEAN NOT NULL DEFAULT false;
