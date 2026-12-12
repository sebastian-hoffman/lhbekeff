ALTER TABLE "purchase_items"
ADD COLUMN "pickedUpQuantity" INTEGER NOT NULL DEFAULT 0;

UPDATE "purchase_items"
SET "pickedUpQuantity" = "purchase_items"."quantity"
FROM "purchases"
WHERE "purchases"."id" = "purchase_items"."purchaseId"
  AND "purchases"."deliveryStatus" = 'DELIVERED';

ALTER TABLE "purchase_items"
ADD CONSTRAINT "purchase_items_picked_up_quantity_check"
CHECK ("pickedUpQuantity" >= 0 AND "pickedUpQuantity" <= "quantity");

CREATE TABLE "purchase_audit_logs" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "purchase_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "purchase_audit_logs_purchaseId_createdAt_idx"
ON "purchase_audit_logs"("purchaseId", "createdAt");

ALTER TABLE "purchase_audit_logs"
ADD CONSTRAINT "purchase_audit_logs_purchaseId_fkey"
FOREIGN KEY ("purchaseId") REFERENCES "purchases"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
