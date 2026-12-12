import assert from "node:assert/strict";
import { test } from "node:test";
import ExcelJS from "exceljs";
import { BUYER_GROUPS } from "../src/lib/buyer-groups.ts";
import { createDeliveryWorkbook } from "../src/lib/delivery-workbook.ts";
import { filterPickupOrders, pickupStatusLabel } from "../src/lib/pickup-status.ts";
import { updatePickupLocationSchema } from "../src/lib/validations/admin.schema.ts";

test("pickup location accepts only the available locations", () => {
  const purchaseId = "cjld2cjxh0000qzrmn831i7rn";
  for (const pickupLocation of ["FLORIDA", "BENAVIDEZ", "TO_BE_DEFINED"]) {
    assert.equal(updatePickupLocationSchema.safeParse({ purchaseId, pickupLocation }).success, true);
  }
  assert.equal(updatePickupLocationSchema.safeParse({ purchaseId, pickupLocation: "OTHER" }).success, false);
});

test("Excel lists each product and assigns one selectable group per order", async () => {
  const orders = [
    {
      code: "P-1",
      buyerName: "=Nombre",
      buyerEmail: "buyer@example.com",
      buyerPhone: "0123",
      buyerGroups: ["Shaiajut"],
      status: "CONFIRMED",
      deliveryStatus: "PENDING",
      pickupLocation: "FLORIDA",
      createdAt: new Date("2026-11-01T15:00:00Z"),
      items: [
        { name: "Remera", size: "S", quantity: 2, pickedUpQuantity: 1 },
        { name: "Botella", size: null, quantity: 1, pickedUpQuantity: 0 },
      ],
    },
    {
      code: "P-2",
      buyerName: "Otro",
      buyerEmail: "otro@example.com",
      buyerPhone: "456",
      buyerGroups: ["Ofek", "Iajad"],
      status: "PENDING",
      deliveryStatus: "DELIVERED",
      pickupLocation: "BENAVIDEZ",
      createdAt: new Date("2026-11-02T15:00:00Z"),
      items: [{ name: "Remera", size: "XL", quantity: 1, pickedUpQuantity: 1 }],
    },
    {
      code: "P-3",
      buyerName: "Sin grupo",
      buyerEmail: "sin@example.com",
      buyerPhone: "789",
      buyerGroups: [],
      status: "PENDING",
      deliveryStatus: "PENDING",
      pickupLocation: "TO_BE_DEFINED",
      createdAt: new Date("2026-11-03T15:00:00Z"),
      items: [{ name: "Toallón", size: null, quantity: 3, pickedUpQuantity: 0 }],
    },
  ];

  const workbook = new ExcelJS.Workbook();
  assert.deepEqual(orders.map(pickupStatusLabel), ["Retiro parcial", "Retiro completo", "Pendiente de retiro"]);
  assert.deepEqual(filterPickupOrders(orders, "", "Todos los estados"), orders);
  assert.deepEqual(filterPickupOrders(orders, "", "Retiro parcial"), [orders[0]]);
  assert.deepEqual(filterPickupOrders(orders, "", "Retiro completo"), [orders[1]]);
  assert.deepEqual(filterPickupOrders(orders, "", "Pendiente de retiro"), [orders[2]]);
  assert.deepEqual(filterPickupOrders(orders, "  OTRO@EXAMPLE.COM ", "Retiro completo"), [orders[1]]);
  assert.deepEqual(filterPickupOrders(orders, "otro", "Retiro parcial"), []);
  assert.deepEqual(filterPickupOrders(orders, "", "Todos los estados", "FLORIDA"), [orders[0]]);
  assert.deepEqual(filterPickupOrders(orders, "", "Todos los estados", "BENAVIDEZ"), [orders[1]]);
  assert.deepEqual(filterPickupOrders(orders, "", "Todos los estados", "TO_BE_DEFINED"), [orders[2]]);
  assert.deepEqual(filterPickupOrders(orders, "otro", "Retiro completo", "BENAVIDEZ"), [orders[1]]);
  assert.deepEqual(filterPickupOrders(orders, "otro", "Retiro parcial", "BENAVIDEZ"), []);
  assert.deepEqual(filterPickupOrders(orders, "otro", "Retiro completo", "FLORIDA"), []);
  await workbook.xlsx.load(await createDeliveryWorkbook(orders));
  const details = workbook.getWorksheet("Detalle");
  const assignments = workbook.getWorksheet("Grupos");
  const options = workbook.getWorksheet("Opciones");

  assert.equal(details.rowCount, 5);
  assert.equal(assignments.rowCount, 4);
  assert.equal(details.getCell("B2").value, "=Nombre");
  assert.equal(details.getCell("D2").value, "0123");
  assert.equal(details.getCell("H2").value, "Remera");
  assert.equal(details.getCell("I2").value, "S");
  assert.equal(details.getCell("J2").value, 2);
  assert.equal(details.getCell("K2").value, 1);
  assert.equal(details.getCell("G2").value, "Retiro parcial");
  assert.equal(details.getCell("H3").value, "Botella");
  assert.equal(details.getCell("I3").value, "");
  assert.equal(details.getCell("G4").value, "Retiro completo");
  assert.equal(details.getCell("M2").value, "Florida");
  assert.equal(details.getCell("M3").value, "Florida");
  assert.equal(details.getCell("M4").value, "Benavidez");
  assert.equal(details.getCell("M5").value, "A definir");
  assert.equal(assignments.getCell("C3").value, "Ofek, Iajad");
  assert.equal(assignments.getCell("D2").value, "Shaiajut");
  assert.equal(assignments.getCell("D3").value, "");
  assert.equal(assignments.getCell("D4").value, "");
  for (const address of ["D2", "D3", "D4"]) {
    assert.equal(assignments.getCell(address).dataValidation.type, "list");
    assert.deepEqual(assignments.getCell(address).dataValidation.formulae, ["GruposDisponibles"]);
    assert.equal(assignments.getCell(address).dataValidation.showErrorMessage, true);
  }
  assert.equal(options.state, "hidden");
  assert.deepEqual(BUYER_GROUPS.map((_, i) => options.getCell(`A${i + 1}`).value), [...BUYER_GROUPS]);
  assert.deepEqual(workbook.definedNames.model.find((name) => name.name === "GruposDisponibles").ranges,
    [`Opciones!$A$1:$A$${BUYER_GROUPS.length}`]);
  for (const address of ["L2", "L3", "L4", "L5"]) {
    assert.match(details.getCell(address).value.formula, /VLOOKUP\(A\d+,Grupos!\$A:\$D,4,FALSE\)/);
  }
  assert.equal(details.getCell("L2").value.result, "Shaiajut");
  assert.equal(details.getCell("L3").value.result, "Shaiajut");
});
