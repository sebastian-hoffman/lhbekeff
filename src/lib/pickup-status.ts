import type { PickupLocation } from "../generated/prisma/enums";
import type { DeliveryOrder } from "../server/services/purchase.service";

export function pickupStatusLabel(order: Pick<DeliveryOrder, "deliveryStatus" | "items">) {
  if (order.deliveryStatus === "DELIVERED") return "Retiro completo";
  return order.items.some((item) => item.pickedUpQuantity > 0) ? "Retiro parcial" : "Pendiente de retiro";
}

export type PickupStatusFilter = "Todos los estados" | ReturnType<typeof pickupStatusLabel>;

export function filterPickupOrders(
  orders: DeliveryOrder[],
  search: string,
  status: PickupStatusFilter,
  location: PickupLocation | "ALL" = "ALL",
) {
  const normalizedSearch = search.trim().toLocaleLowerCase("es");
  return orders.filter((order) => {
    const matchesSearch = order.buyerName.toLocaleLowerCase("es").includes(normalizedSearch)
      || order.buyerEmail.toLocaleLowerCase("es").includes(normalizedSearch);
    return matchesSearch
      && (status === "Todos los estados" || pickupStatusLabel(order) === status)
      && (location === "ALL" || order.pickupLocation === location);
  });
}
