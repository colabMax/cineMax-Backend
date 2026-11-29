ALTER TABLE "Order"
ADD COLUMN "preferenceId" TEXT,
ADD COLUMN "checkoutUrl" TEXT;

CREATE UNIQUE INDEX "Order_preferenceId_key" ON "Order"("preferenceId");
