"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/shared/money";
import { PRODUCTS, SHIRT_SIZES } from "@/lib/shop";
import {
  recordProductPickup,
  updateProductOrder,
} from "@/server/actions/admin-purchase.actions";

type OrderItem = {
  id: string;
  productId: string;
  name: string;
  size: string | null;
  quantity: number;
  pickedUpQuantity: number;
  unitPriceCents: number;
  subtotalCents: number;
};

type OrderItemDraft = {
  key: string;
  itemId?: string;
  productId: string;
  size: string;
  quantity: number;
  pickedUpQuantity: number;
};

function createDrafts(items: OrderItem[]): OrderItemDraft[] {
  return items.map((item) => ({
    key: item.id,
    itemId: item.id,
    productId: item.productId,
    size: item.size ?? "",
    quantity: item.quantity,
    pickedUpQuantity: item.pickedUpQuantity,
  }));
}

function itemLabel(item: Pick<OrderItem, "name" | "size">) {
  return `${item.name}${item.size ? ` · Talle ${item.size}` : ""}`;
}

export function ProductOrderEditor({
  purchaseId,
  items,
  canEdit,
}: {
  purchaseId: string;
  items: OrderItem[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [drafts, setDrafts] = useState(() => createDrafts(items));
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setDrafts(createDrafts(items));
    setEditing(false);
  }, [items]);

  const initialDrafts = createDrafts(items);
  const hasChanges = JSON.stringify(drafts.map(({ key, productId, size, quantity }) => ({
    key, productId, size, quantity,
  }))) !== JSON.stringify(initialDrafts.map(({ key, productId, size, quantity }) => ({
    key, productId, size, quantity,
  })));
  const hasUnsupportedProduct = drafts.some((draft) => !PRODUCTS.some((product) => product.id === draft.productId));

  function updateDraft(key: string, changes: Partial<OrderItemDraft>) {
    setDrafts((current) => current.map((draft) => draft.key === key ? { ...draft, ...changes } : draft));
    setError(null);
    setMessage(null);
  }

  function changeProduct(key: string, productId: string) {
    const product = PRODUCTS.find((candidate) => candidate.id === productId);
    if (!product) return;
    updateDraft(key, {
      productId: product.id,
      size: product.requiresSize ? SHIRT_SIZES[0] : "",
    });
  }

  function cancelEditing() {
    setDrafts(createDrafts(items));
    setEditing(false);
    setError(null);
  }

  function save() {
    setError(null);
    setMessage(null);
    const itemsToSave = drafts.flatMap(({ itemId, productId, size, quantity }) => {
      const product = PRODUCTS.find((candidate) => candidate.id === productId);
      return product ? [{
        ...(itemId ? { itemId } : {}),
        productId: product.id,
        size,
        quantity,
      }] : [];
    });
    if (itemsToSave.length !== drafts.length) {
      setError("Hay un producto que ya no está disponible en el catálogo.");
      return;
    }

    startTransition(async () => {
      const result = await updateProductOrder({
        purchaseId,
        items: itemsToSave,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      setEditing(false);
      setMessage("Pedido actualizado.");
      router.refresh();
    });
  }

  function addProduct() {
    const product = PRODUCTS[0];
    if (!product) return;
    setDrafts((current) => [...current, {
      key: crypto.randomUUID(),
      productId: product.id,
      size: product.requiresSize ? SHIRT_SIZES[0] : "",
      quantity: 1,
      pickedUpQuantity: 0,
    }]);
    setError(null);
    setMessage(null);
  }

  return (
    <div className="space-y-3">
      {editing ? (
        <fieldset disabled={isPending} className="space-y-3">
          {drafts.map((draft) => {
            const product = PRODUCTS.find((candidate) => candidate.id === draft.productId);
            const existing = draft.itemId ? items.find((item) => item.id === draft.itemId) : undefined;
            const unitPriceCents = existing?.productId === draft.productId && existing.size === (draft.size || null)
              ? existing.unitPriceCents
              : product?.priceCents ?? 0;
            const productLocked = draft.pickedUpQuantity > 0;

            return (
              <div key={draft.key} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-end">
                <label className="space-y-1 text-xs text-muted-foreground">
                  Producto
                  <select
                    className="h-8 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                    value={draft.productId}
                    onChange={(event) => changeProduct(draft.key, event.currentTarget.value)}
                    disabled={productLocked}
                  >
                    {PRODUCTS.map((option) => (
                      <option key={option.id} value={option.id}>{option.name}</option>
                    ))}
                  </select>
                </label>

                {product?.requiresSize ? (
                  <label className="space-y-1 text-xs text-muted-foreground">
                    Talle
                    <select
                      className="h-8 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                      value={draft.size}
                      onChange={(event) => updateDraft(draft.key, { size: event.currentTarget.value })}
                      disabled={productLocked}
                    >
                      {SHIRT_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
                    </select>
                  </label>
                ) : null}

                <label className="space-y-1 text-xs text-muted-foreground">
                  Cantidad
                  <Input
                    type="number"
                    min={Math.max(1, draft.pickedUpQuantity)}
                    max={99}
                    value={draft.quantity}
                    onChange={(event) => updateDraft(draft.key, {
                      quantity: Math.min(
                        99,
                        Math.max(Math.max(1, draft.pickedUpQuantity), Number(event.currentTarget.value) || 1),
                      ),
                    })}
                    className="w-24"
                  />
                </label>

                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <Money cents={unitPriceCents * draft.quantity} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${product?.name ?? "producto"}`}
                    title={draft.pickedUpQuantity > 0 ? "No se puede quitar un producto ya retirado" : "Quitar producto"}
                    disabled={drafts.length <= 1 || draft.pickedUpQuantity > 0}
                    onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            );
          })}
          {hasUnsupportedProduct ? (
            <p className="text-sm text-destructive">Hay un producto que ya no está disponible en el catálogo y no se puede editar.</p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="outline" size="sm" onClick={addProduct} disabled={drafts.length >= 30}>
              <Plus className="size-4" />
              Agregar producto
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={cancelEditing}>
                <X className="size-4" />
                Cancelar
              </Button>
              <Button type="button" size="sm" onClick={save} disabled={isPending || !hasChanges || hasUnsupportedProduct}>
                <Save className="size-4" />
                {isPending ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </div>
        </fieldset>
      ) : (
        <>
          <div className="divide-y divide-border">
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div>
                  <p className="font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.size ? `Talle ${item.size} · ` : ""}
                    {item.quantity} × <Money cents={item.unitPriceCents} />
                    {item.pickedUpQuantity > 0 ? ` · ${item.pickedUpQuantity} retirados` : ""}
                  </p>
                </div>
                <Money cents={item.subtotalCents} />
              </div>
            ))}
          </div>
          {canEdit ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              Editar pedido
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">No se puede editar un pedido retirado por completo.</p>
          )}
        </>
      )}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {message ? <p aria-live="polite" className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}

export function ProductPickupEditor({
  purchaseId,
  items,
  delivered,
  rejected,
}: {
  purchaseId: string;
  items: OrderItem[];
  delivered: boolean;
  rejected: boolean;
}) {
  const router = useRouter();
  const [quantities, setQuantities] = useState(() =>
    items.map((item) => ({ itemId: item.id, pickedUpQuantity: item.pickedUpQuantity })),
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setQuantities(items.map((item) => ({ itemId: item.id, pickedUpQuantity: item.pickedUpQuantity })));
  }, [items]);

  const hasChanges = quantities.some((entry, index) => entry.pickedUpQuantity !== items[index]?.pickedUpQuantity);
  const pickedUpCount = quantities.reduce((total, item) => total + item.pickedUpQuantity, 0);
  const orderedCount = items.reduce((total, item) => total + item.quantity, 0);

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await recordProductPickup({ purchaseId, items: quantities });
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {delivered ? (
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
          Retiro completo · {orderedCount} de {orderedCount} productos
        </p>
      ) : rejected ? (
        <p className="text-sm text-muted-foreground">No se pueden registrar retiros en una compra rechazada.</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Indicá el total retirado por producto. Podés registrar retiros parciales en distintos momentos.
          </p>
          <div className="divide-y divide-border">
            {items.map((item, index) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{itemLabel(item)}</p>
                  <p className="text-xs text-muted-foreground">Pedido: {item.quantity}</p>
                </div>
                <label className="flex shrink-0 items-center gap-2 text-sm">
                  <span className="sr-only">Cantidad retirada de {item.name}</span>
                  <Input
                    type="number"
                    min={0}
                    max={item.quantity}
                    value={quantities[index]?.pickedUpQuantity ?? 0}
                    onChange={(event) => {
                      const pickedUpQuantity = Math.min(
                        item.quantity,
                        Math.max(0, Number(event.currentTarget.value) || 0),
                      );
                      setQuantities((current) => current.map((entry) =>
                        entry.itemId === item.id ? { ...entry, pickedUpQuantity } : entry
                      ));
                    }}
                    className="w-20"
                    disabled={isPending}
                  />
                  <span className="text-muted-foreground">/ {item.quantity}</span>
                </label>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {pickedUpCount} de {orderedCount} productos retirados
            </p>
            <Button type="button" size="sm" onClick={save} disabled={isPending || !hasChanges}>
              {isPending ? "Guardando…" : "Guardar retiro"}
            </Button>
          </div>
        </>
      )}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
