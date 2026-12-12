CREATE TYPE "PickupLocation" AS ENUM ('TO_BE_DEFINED', 'FLORIDA', 'BENAVIDEZ');

ALTER TABLE "purchases"
ADD COLUMN "pickupLocation" "PickupLocation" NOT NULL DEFAULT 'TO_BE_DEFINED';
