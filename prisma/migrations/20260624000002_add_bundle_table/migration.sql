-- Bundles = physical batches / lots of material in the warehouse
CREATE TABLE "Bundle" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "externalId" INTEGER,
    "label" TEXT NOT NULL,
    "skuId" INTEGER NOT NULL,
    "quantity" REAL NOT NULL DEFAULT 0,
    "warehouseId" INTEGER,
    "updatedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Bundle_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "Sku" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Bundle_externalId_key" ON "Bundle"("externalId");
