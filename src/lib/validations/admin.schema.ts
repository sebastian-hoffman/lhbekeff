import { z } from "zod";
import { PickupLocation } from "@/generated/prisma/enums";
import { BUYER_GROUPS } from "@/lib/buyer-groups";

export const adminLoginSchema = z.object({
  email: z.email("Ingresá un email válido."),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres."),
});
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const rejectPurchaseSchema = z.object({
  purchaseId: z.cuid(),
  rejectionReason: z.string().trim().max(500).optional(),
});
export type RejectPurchaseInput = z.infer<typeof rejectPurchaseSchema>;

export const rejectPurchasesSchema = z.object({
  purchaseIds: z.array(z.cuid()).min(1).max(100),
  rejectionReason: z.string().trim().max(500).optional(),
});
export type RejectPurchasesInput = z.infer<typeof rejectPurchasesSchema>;

export const confirmPurchaseSchema = z.object({
  purchaseId: z.cuid(),
});
export type ConfirmPurchaseInput = z.infer<typeof confirmPurchaseSchema>;

export const confirmPurchasesSchema = z.object({
  purchaseIds: z.array(z.cuid()).min(1).max(100),
});
export type ConfirmPurchasesInput = z.infer<typeof confirmPurchasesSchema>;

export const deletePurchaseSchema = z.object({
  purchaseId: z.cuid(),
});
export type DeletePurchaseInput = z.infer<typeof deletePurchaseSchema>;

export const updatePurchaseGroupsSchema = z.object({
  purchaseId: z.cuid(),
  groups: z.array(z.enum(BUYER_GROUPS)).max(BUYER_GROUPS.length),
});
export type UpdatePurchaseGroupsInput = z.infer<typeof updatePurchaseGroupsSchema>;

export const updateProductDeliveryStatusSchema = z.object({
  purchaseIds: z.array(z.cuid()).min(1).max(500),
  delivered: z.boolean(),
});
export type UpdateProductDeliveryStatusInput = z.infer<typeof updateProductDeliveryStatusSchema>;

export const updatePickupLocationSchema = z.object({
  purchaseId: z.cuid(),
  pickupLocation: z.enum(PickupLocation),
});
export type UpdatePickupLocationInput = z.infer<typeof updatePickupLocationSchema>;

export const updateProductOrderSchema = z.object({
  purchaseId: z.cuid(),
  items: z.array(z.object({
    itemId: z.cuid().optional(),
    productId: z.enum(["remera", "botella", "toallon"]),
    size: z.string().max(4),
    quantity: z.number().int().min(1).max(99),
  })).min(1).max(30),
});
export type UpdateProductOrderInput = z.infer<typeof updateProductOrderSchema>;

export const recordProductPickupSchema = z.object({
  purchaseId: z.cuid(),
  items: z.array(z.object({
    itemId: z.cuid(),
    pickedUpQuantity: z.number().int().min(0).max(99),
  })).min(1).max(30),
});
export type RecordProductPickupInput = z.infer<typeof recordProductPickupSchema>;
