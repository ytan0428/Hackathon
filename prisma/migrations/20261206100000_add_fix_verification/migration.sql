-- Additive and optional: existing defects keep working (all new columns are NULL).
ALTER TABLE "Defect" ADD COLUMN "afterPhoto" TEXT,
ADD COLUMN "aiVerdict" TEXT,
ADD COLUMN "aiNote" TEXT,
ADD COLUMN "afterSubmittedAt" TIMESTAMP(3),
ADD COLUMN "reviewNote" TEXT;
