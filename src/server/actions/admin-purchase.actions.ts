"use server";

import { revalidatePath } from "next/cache";
import { ProductDeliveryStatus, PurchaseStatus } from "@/generated/prisma/client";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { pickupLocationLabel } from "@/lib/pickup-location";
import { formatPrice, priceCart } from "@/lib/shop";
import { deleteReceipt } from "@/lib/storage";
import { formatTicketNumber } from "@/lib/ticket-number";
import {
  confirmPurchaseSchema,
  confirmPurchasesSchema,
  deletePurchaseSchema,
  rejectPurchaseSchema,
  rejectPurchasesSchema,
  updateProductDeliveryStatusSchema,
  updatePickupLocationSchema,
  updateProductOrderSchema,
  updatePurchaseGroupsSchema,
  recordProductPickupSchema,
  type ConfirmPurchaseInput,
  type ConfirmPurchasesInput,
  type DeletePurchaseInput,
  type RejectPurchaseInput,
  type RejectPurchasesInput,
  type UpdateProductDeliveryStatusInput,
  type UpdatePickupLocationInput,
  type UpdateProductOrderInput,
  type UpdatePurchaseGroupsInput,
  type RecordProductPickupInput,
} from "@/lib/validations/admin.schema";

export type AdminActionResult = { success: true } | { success: false; error: string };

function revalidatePurchaseViews(purchaseId: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/compras");
  revalidatePath(`/admin/compras/${purchaseId}`);
  revalidatePath("/admin/ingreso");
  revalidatePath("/admin/entregas");
}

/**
 * Confirma el pago de una compra: dentro de una única transacción, asigna
 * de forma atómica el número correlativo de cada entrada (por evento +
 * categoría) y marca la compra como CONFIRMED. Es idempotente: confirmar
 * una compra ya confirmada no reasigna números.
 */
export async function confirmPurchase(input: ConfirmPurchaseInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = confirmPurchaseSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Datos inválidos." };
  const { purchaseId } = parsed.data;

  try {
    const purchase = await prisma.purchase.findUnique({
      where: { id: purchaseId },
      select: { deliveryStatus: true, items: { select: { id: true } } },
    });
    if (!purchase) return { success: false, error: "No encontramos esa compra." };
    if (purchase.items.length > 0 && purchase.deliveryStatus === ProductDeliveryStatus.DELIVERED) {
      return { success: false, error: "Un pedido retirado por completo ya no se puede modificar." };
    }

    await confirmPurchasesAtomically([purchaseId], session.email);
  } catch {
    return { success: false, error: "No se pudo confirmar la compra." };
  }

  revalidatePurchaseViews(purchaseId);
  return { success: true };
}

async function confirmPurchasesAtomically(purchaseIds: string[], confirmedBy: string) {
  await prisma.$transaction(async (tx) => {
    for (const purchaseId of purchaseIds) {
      const purchase = await tx.purchase.findUniqueOrThrow({
        where: { id: purchaseId },
        include: { tickets: true, items: { select: { id: true } } },
      });
      if (purchase.status === PurchaseStatus.CONFIRMED) continue;
      if (purchase.items.length > 0 && purchase.deliveryStatus === ProductDeliveryStatus.DELIVERED) continue;

      for (const ticket of purchase.tickets) {
        if (ticket.number) continue;
        const sequence = await tx.ticketSequence.update({
          where: { eventId_category: { eventId: purchase.eventId, category: ticket.category } },
          data: { lastNumber: { increment: 1 } },
        });
        await tx.ticket.update({
          where: { id: ticket.id },
          data: { number: formatTicketNumber(ticket.category, sequence.lastNumber) },
        });
      }

      await tx.purchase.update({
        where: { id: purchaseId },
        data: {
          status: PurchaseStatus.CONFIRMED,
          confirmedAt: new Date(),
          confirmedBy,
          rejectedAt: null,
          rejectionReason: null,
        },
      });
      await tx.purchaseAuditLog.create({
        data: {
          purchaseId,
          actor: confirmedBy,
          summary: `Pago: ${paymentStatusLabel(purchase.status)} → Confirmado`,
        },
      });
    }
  }, { timeout: 30_000 });
}

export async function confirmPurchases(input: ConfirmPurchasesInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = confirmPurchasesSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Seleccioná hasta 100 compras válidas." };

  try {
    const purchases = await prisma.purchase.findMany({
      where: { id: { in: parsed.data.purchaseIds } },
      select: { id: true, deliveryStatus: true, items: { select: { id: true } } },
    });
    const editablePurchaseIds = purchases
      .filter((purchase) => purchase.items.length === 0 || purchase.deliveryStatus !== ProductDeliveryStatus.DELIVERED)
      .map((purchase) => purchase.id);
    if (editablePurchaseIds.length === 0) {
      return { success: false, error: "No se pueden modificar pedidos retirados por completo." };
    }

    await confirmPurchasesAtomically(editablePurchaseIds, session.email);
  } catch {
    return { success: false, error: "No se pudieron confirmar las compras seleccionadas." };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/compras");
  revalidatePath("/admin/ingreso");
  revalidatePath("/admin/entregas");
  for (const purchaseId of parsed.data.purchaseIds) {
    revalidatePath(`/admin/compras/${purchaseId}`);
  }
  return { success: true };
}

/**
 * Elimina una compra y sus entradas (cascade) de forma permanente. Los
 * números ya asignados no se reutilizan: `TicketSequence` nunca retrocede,
 * así que borrar una compra confirmada no rompe la numeración de las demás.
 */
export async function deletePurchase(input: DeletePurchaseInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = deletePurchaseSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Datos inválidos." };
  const { purchaseId } = parsed.data;

  const purchase = await prisma.purchase.findUnique({ where: { id: purchaseId } });
  if (!purchase) return { success: false, error: "No encontramos esa compra." };

  try {
    await prisma.purchase.delete({ where: { id: purchaseId } });
  } catch {
    return { success: false, error: "No se pudo eliminar la compra." };
  }

  if (purchase.receiptUrl) {
    await deleteReceipt(purchase.receiptUrl).catch(() => {});
  }

  revalidatePurchaseViews(purchaseId);
  return { success: true };
}

export async function rejectPurchase(input: RejectPurchaseInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = rejectPurchaseSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Datos inválidos." };
  const { purchaseId, rejectionReason } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUniqueOrThrow({
        where: { id: purchaseId },
        include: { items: { select: { id: true } } },
      });
      if (purchase.items.length > 0 && purchase.deliveryStatus === ProductDeliveryStatus.DELIVERED) {
        return { success: false as const, error: "Un pedido retirado por completo ya no se puede modificar." };
      }
      await tx.purchase.update({
        where: { id: purchaseId },
        data: {
          status: PurchaseStatus.REJECTED,
          rejectedAt: new Date(),
          rejectionReason: rejectionReason || null,
        },
      });
      await tx.purchaseAuditLog.create({
        data: {
          purchaseId,
          actor: session.email,
          summary: `Pago: ${paymentStatusLabel(purchase.status)} → Rechazado`,
        },
      });
      return { success: true as const };
    });
    if (!result.success) return result;
  } catch {
    return { success: false, error: "No se pudo rechazar la compra." };
  }

  revalidatePurchaseViews(purchaseId);
  return { success: true };
}

export async function rejectPurchases(input: RejectPurchasesInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = rejectPurchasesSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Seleccioná hasta 100 compras válidas." };

  try {
    const changed = await prisma.$transaction(async (tx) => {
      const purchases = await tx.purchase.findMany({
        where: {
          id: { in: parsed.data.purchaseIds },
          status: { not: PurchaseStatus.REJECTED },
        },
        select: { id: true, status: true, deliveryStatus: true, items: { select: { id: true } } },
      });

      for (const purchase of purchases) {
        if (purchase.items.length > 0 && purchase.deliveryStatus === ProductDeliveryStatus.DELIVERED) continue;
        await tx.purchase.update({
          where: { id: purchase.id },
          data: {
            status: PurchaseStatus.REJECTED,
            rejectedAt: new Date(),
            rejectionReason: parsed.data.rejectionReason || null,
          },
        });
        await tx.purchaseAuditLog.create({
          data: {
            purchaseId: purchase.id,
            actor: session.email,
            summary: `Pago: ${paymentStatusLabel(purchase.status)} → Rechazado`,
          },
        });
      }

      return purchases.filter(
        (purchase) => purchase.items.length === 0 || purchase.deliveryStatus !== ProductDeliveryStatus.DELIVERED,
      ).length;
    });
    if (changed === 0) {
      return { success: false, error: "No encontramos las compras seleccionadas." };
    }
  } catch {
    return { success: false, error: "No se pudieron rechazar las compras seleccionadas." };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/compras");
  revalidatePath("/admin/entregas");
  for (const purchaseId of parsed.data.purchaseIds) {
    revalidatePath(`/admin/compras/${purchaseId}`);
  }
  return { success: true };
}

export async function updatePurchaseGroups(
  input: UpdatePurchaseGroupsInput,
): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = updatePurchaseGroupsSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Revisá los grupos seleccionados." };

  try {
    await prisma.purchase.update({
      where: { id: parsed.data.purchaseId },
      data: { buyerGroups: [...new Set(parsed.data.groups)] },
    });
  } catch {
    return { success: false, error: "No se pudieron guardar los grupos de la compra." };
  }

  revalidatePurchaseViews(parsed.data.purchaseId);
  return { success: true };
}

export async function updatePickupLocation(input: UpdatePickupLocationInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = updatePickupLocationSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Seleccioná un lugar de retiro válido." };

  try {
    const result = await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findFirst({
        where: {
          id: parsed.data.purchaseId,
          status: { in: [PurchaseStatus.PENDING, PurchaseStatus.CONFIRMED] },
          items: { some: {} },
        },
        select: { pickupLocation: true, deliveryStatus: true },
      });
      if (!purchase) return { success: false as const, error: "No encontramos ese pedido." };
      if (purchase.deliveryStatus === ProductDeliveryStatus.DELIVERED) {
        return { success: false as const, error: "No se puede modificar un pedido retirado por completo." };
      }
      if (purchase.pickupLocation === parsed.data.pickupLocation) return { success: true as const };

      const updated = await tx.purchase.updateMany({
        where: {
          id: parsed.data.purchaseId,
          status: { in: [PurchaseStatus.PENDING, PurchaseStatus.CONFIRMED] },
          deliveryStatus: ProductDeliveryStatus.PENDING,
          pickupLocation: purchase.pickupLocation,
        },
        data: { pickupLocation: parsed.data.pickupLocation },
      });
      if (updated.count !== 1) {
        return { success: false as const, error: "El pedido cambió. Actualizá la página e intentá de nuevo." };
      }

      await tx.purchaseAuditLog.create({
        data: {
          purchaseId: parsed.data.purchaseId,
          actor: session.email,
          summary: `Lugar de retiro: ${pickupLocationLabel(purchase.pickupLocation)} → ${pickupLocationLabel(parsed.data.pickupLocation)}`,
        },
      });
      return { success: true as const };
    });
    if (!result.success) return result;
  } catch (error) {
    console.error("No se pudo guardar el lugar de retiro", error);
    return { success: false, error: "No se pudo guardar el lugar de retiro." };
  }

  revalidatePurchaseViews(parsed.data.purchaseId);
  return { success: true };
}

export async function updateProductDeliveryStatuses(
  input: UpdateProductDeliveryStatusInput,
): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = updateProductDeliveryStatusSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Datos inválidos." };

  try {
    const changed = await prisma.$transaction(async (tx) => {
      const purchases = await tx.purchase.findMany({
        where: {
          id: { in: parsed.data.purchaseIds },
          status: { in: [PurchaseStatus.PENDING, PurchaseStatus.CONFIRMED] },
          items: { some: {} },
        },
        include: { items: true },
      });

      for (const purchase of purchases) {
        const targetQuantity = (quantity: number) => parsed.data.delivered ? quantity : 0;
        const changedItems = purchase.items.filter(
          (item) => item.pickedUpQuantity !== targetQuantity(item.quantity),
        );

        for (const item of changedItems) {
          await tx.purchaseItem.update({
            where: { id: item.id },
            data: { pickedUpQuantity: targetQuantity(item.quantity) },
          });
        }

        const nextStatus = parsed.data.delivered
          ? ProductDeliveryStatus.DELIVERED
          : ProductDeliveryStatus.PENDING;
        const statusChanged = purchase.deliveryStatus !== nextStatus;
        await tx.purchase.update({
          where: { id: purchase.id },
          data: { deliveryStatus: nextStatus },
        });

        if (changedItems.length > 0 || statusChanged) {
          await tx.purchaseAuditLog.create({
            data: {
              purchaseId: purchase.id,
              actor: session.email,
              summary: parsed.data.delivered
                ? "Retiro completo registrado."
                : "Retiro deshecho; todos los productos volvieron a pendientes.",
            },
          });
        }
      }

      return purchases.length;
    });
    if (changed === 0) {
      return { success: false, error: "No encontramos pedidos de productos entregables." };
    }
  } catch {
    return { success: false, error: "No se pudieron actualizar los estados de entrega." };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/compras");
  revalidatePath("/admin/entregas");
  for (const purchaseId of parsed.data.purchaseIds) {
    revalidatePath(`/admin/compras/${purchaseId}`);
  }
  return { success: true };
}

export async function updateProductOrder(input: UpdateProductOrderInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = updateProductOrderSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Revisá los productos y las cantidades." };

  let pricedItems;
  try {
    pricedItems = priceCart(parsed.data.items.map(({ productId, size, quantity }) => ({
      productId,
      size,
      quantity,
    })));
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Revisá los productos y las cantidades.",
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id: parsed.data.purchaseId },
        include: { items: true },
      });
      if (!purchase) return { success: false as const, error: "No encontramos ese pedido." };
      if (purchase.items.length === 0) {
        return { success: false as const, error: "Esta compra no tiene productos para editar." };
      }
      if (purchase.deliveryStatus === ProductDeliveryStatus.DELIVERED) {
        return { success: false as const, error: "Un pedido retirado por completo ya no se puede editar." };
      }

      const existingById = new Map(purchase.items.map((item) => [item.id, item]));
      const requestedIds = parsed.data.items.flatMap((item) => item.itemId ? [item.itemId] : []);
      if (new Set(requestedIds).size !== requestedIds.length) {
        return { success: false as const, error: "No repitas productos del pedido." };
      }
      if (requestedIds.some((itemId) => !existingById.has(itemId))) {
        return { success: false as const, error: "Uno de los productos ya no pertenece a este pedido." };
      }

      const nextItems = parsed.data.items.map((item, index) => {
        const existing = item.itemId ? existingById.get(item.itemId) : undefined;
        const priced = pricedItems[index];
        if (!priced) throw new Error("No se pudo calcular el precio del producto.");

        if (existing && existing.pickedUpQuantity > item.quantity) {
          return null;
        }
        if (
          existing
          && existing.pickedUpQuantity > 0
          && (existing.productId !== item.productId || existing.size !== priced.size)
        ) {
          return null;
        }

        const keepSnapshotPrice = existing
          && existing.productId === item.productId
          && existing.size === priced.size;
        const unitPriceCents = keepSnapshotPrice ? existing.unitPriceCents : priced.unitPriceCents;
        return {
          id: existing?.id,
          productId: priced.productId,
          name: priced.name,
          size: priced.size,
          quantity: item.quantity,
          pickedUpQuantity: existing?.pickedUpQuantity ?? 0,
          unitPriceCents,
          subtotalCents: unitPriceCents * item.quantity,
        };
      });

      if (nextItems.some((item) => item === null)) {
        return {
          success: false as const,
          error: "No podés quitar ni cambiar productos que ya fueron retirados, ni reducirlos por debajo de lo retirado.",
        };
      }

      const validNextItems = nextItems.filter((item) => item !== null);
      const keptIds = validNextItems.flatMap((item) => item.id ? [item.id] : []);
      const removedPickedUpItem = purchase.items.some(
        (item) => !keptIds.includes(item.id) && item.pickedUpQuantity > 0,
      );
      if (removedPickedUpItem) {
        return {
          success: false as const,
          error: "No podés quitar productos que ya fueron retirados.",
        };
      }

      const nextTotal = validNextItems.reduce(
        (total, item) => total + item.subtotalCents,
        purchase.voluntaryContributionCents,
      );
      const changes = describeOrderChanges(purchase.items, validNextItems);
      if (changes.length === 0 && nextTotal === purchase.totalCents) {
        return { success: true as const };
      }

      await tx.purchaseItem.deleteMany({
        where: { purchaseId: purchase.id, id: { notIn: keptIds } },
      });
      for (const item of validNextItems) {
        if (item.id) {
          await tx.purchaseItem.update({
            where: { id: item.id },
            data: {
              productId: item.productId,
              name: item.name,
              size: item.size,
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
              subtotalCents: item.subtotalCents,
            },
          });
        } else {
          await tx.purchaseItem.create({
            data: {
              purchaseId: purchase.id,
              productId: item.productId,
              name: item.name,
              size: item.size,
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
              subtotalCents: item.subtotalCents,
            },
          });
        }
      }

      await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          totalCents: nextTotal,
          deliveryStatus: validNextItems.every((item) => item.pickedUpQuantity === item.quantity)
            ? ProductDeliveryStatus.DELIVERED
            : ProductDeliveryStatus.PENDING,
        },
      });
      await tx.purchaseAuditLog.create({
        data: {
          purchaseId: purchase.id,
          actor: session.email,
          summary: `${changes.join("; ")}. Total: ${formatPrice(purchase.totalCents)} → ${formatPrice(nextTotal)}.`,
        },
      });

      return { success: true as const };
    });

    if (!result.success) return result;
  } catch {
    return { success: false, error: "No se pudo guardar la edición del pedido." };
  }

  revalidatePurchaseViews(parsed.data.purchaseId);
  return { success: true };
}

export async function recordProductPickup(input: RecordProductPickupInput): Promise<AdminActionResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "No autorizado." };

  const parsed = recordProductPickupSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Revisá las cantidades retiradas." };

  try {
    const result = await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id: parsed.data.purchaseId },
        include: { items: true },
      });
      if (!purchase || purchase.items.length === 0) {
        return { success: false as const, error: "No encontramos ese pedido de productos." };
      }
      if (purchase.status === PurchaseStatus.REJECTED) {
        return { success: false as const, error: "No se pueden registrar retiros de una compra rechazada." };
      }
      if (purchase.deliveryStatus === ProductDeliveryStatus.DELIVERED) {
        return { success: false as const, error: "Este pedido ya figura como retirado por completo." };
      }

      const quantitiesById = new Map(
        parsed.data.items.map((item) => [item.itemId, item.pickedUpQuantity]),
      );
      if (
        quantitiesById.size !== parsed.data.items.length
        || purchase.items.length !== quantitiesById.size
        || purchase.items.some((item) => !quantitiesById.has(item.id))
      ) {
        return { success: false as const, error: "La lista de productos cambió. Actualizá la página e intentá de nuevo." };
      }

      const changedItems = [];
      for (const item of purchase.items) {
        const pickedUpQuantity = quantitiesById.get(item.id);
        if (pickedUpQuantity === undefined || pickedUpQuantity > item.quantity) {
          return { success: false as const, error: "La cantidad retirada no puede superar la cantidad del pedido." };
        }
        if (pickedUpQuantity !== item.pickedUpQuantity) {
          changedItems.push({ item, pickedUpQuantity });
        }
      }
      if (changedItems.length === 0) return { success: true as const };

      for (const { item, pickedUpQuantity } of changedItems) {
        await tx.purchaseItem.update({
          where: { id: item.id },
          data: { pickedUpQuantity },
        });
      }

      const allPickedUp = purchase.items.every((item) => {
        const pickedUpQuantity = quantitiesById.get(item.id);
        return pickedUpQuantity === item.quantity;
      });
      await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          deliveryStatus: allPickedUp
            ? ProductDeliveryStatus.DELIVERED
            : ProductDeliveryStatus.PENDING,
        },
      });
      await tx.purchaseAuditLog.create({
        data: {
          purchaseId: purchase.id,
          actor: session.email,
          summary: `Retiro actualizado: ${changedItems.map(({ item, pickedUpQuantity }) =>
            `${item.name}${item.size ? ` (talle ${item.size})` : ""}: ${item.pickedUpQuantity} → ${pickedUpQuantity} de ${item.quantity}`
          ).join("; ")}.`,
        },
      });

      return { success: true as const };
    });
    if (!result.success) return result;
  } catch {
    return { success: false, error: "No se pudo registrar el retiro." };
  }

  revalidatePurchaseViews(parsed.data.purchaseId);
  return { success: true };
}

function paymentStatusLabel(status: PurchaseStatus) {
  if (status === PurchaseStatus.CONFIRMED) return "Confirmado";
  if (status === PurchaseStatus.REJECTED) return "Rechazado";
  return "Pendiente";
}

function describeOrderItem(item: { name: string; size: string | null; quantity: number }) {
  return `${item.name}${item.size ? ` (talle ${item.size})` : ""} ×${item.quantity}`;
}

function describeOrderChanges(
  before: Array<{ id: string; productId: string; name: string; size: string | null; quantity: number }>,
  after: Array<{ id?: string; productId: string; name: string; size: string | null; quantity: number }>,
) {
  const changes: string[] = [];
  const afterIds = new Set(after.flatMap((item) => item.id ? [item.id] : []));
  const beforeById = new Map(before.map((item) => [item.id, item]));

  for (const item of after) {
    const previous = item.id ? beforeById.get(item.id) : undefined;
    if (!previous) {
      changes.push(`Agregó ${describeOrderItem(item)}`);
    } else if (previous.productId !== item.productId || previous.size !== item.size) {
      changes.push(`Cambió ${describeOrderItem(previous)} por ${describeOrderItem(item)}`);
    } else if (previous.quantity !== item.quantity) {
      changes.push(`${item.name}${item.size ? ` (talle ${item.size})` : ""}: ${previous.quantity} → ${item.quantity}`);
    }
  }

  for (const item of before) {
    if (!afterIds.has(item.id)) changes.push(`Quitó ${describeOrderItem(item)}`);
  }

  return changes;
}
