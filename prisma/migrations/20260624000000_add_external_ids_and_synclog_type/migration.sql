-- Add externalId to master tables for remote API sync
ALTER TABLE "Machine" ADD COLUMN "externalId" INTEGER;
ALTER TABLE "SalesOrder" ADD COLUMN "externalId" INTEGER;
ALTER TABLE "Sku" ADD COLUMN "externalId" INTEGER;
ALTER TABLE "Shift" ADD COLUMN "externalId" INTEGER;
ALTER TABLE "Operator" ADD COLUMN "externalId" INTEGER;

-- Create unique indexes (SQLite allows multiple NULLs in unique indexes)
CREATE UNIQUE INDEX "Machine_externalId_key" ON "Machine"("externalId");
CREATE UNIQUE INDEX "SalesOrder_externalId_key" ON "SalesOrder"("externalId");
CREATE UNIQUE INDEX "Sku_externalId_key" ON "Sku"("externalId");
CREATE UNIQUE INDEX "Shift_externalId_key" ON "Shift"("externalId");
CREATE UNIQUE INDEX "Operator_externalId_key" ON "Operator"("externalId");

-- Add type to SyncLog to distinguish production push from masters sync
ALTER TABLE "SyncLog" ADD COLUMN "type" TEXT NOT NULL DEFAULT 'PRODUCTION_PUSH';
