import { PickupLocation } from "@/generated/prisma/enums";

export const PICKUP_LOCATIONS = [
  PickupLocation.TO_BE_DEFINED,
  PickupLocation.FLORIDA,
  PickupLocation.BENAVIDEZ,
] as const;

const LABELS: Record<PickupLocation, string> = {
  TO_BE_DEFINED: "A definir",
  FLORIDA: "Florida",
  BENAVIDEZ: "Benavidez",
};

export function pickupLocationLabel(location: PickupLocation) {
  return LABELS[location];
}
