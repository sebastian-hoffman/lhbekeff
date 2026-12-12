import ExcelJS from "exceljs";
import { BUYER_GROUPS, isBuyerGroup } from "./buyer-groups";
import { pickupLocationLabel } from "./pickup-location";
import { pickupStatusLabel } from "./pickup-status";
import type { DeliveryOrder } from "../server/services/purchase.service";

const dateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export async function createDeliveryWorkbook(orders: DeliveryOrder[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.calcProperties.fullCalcOnLoad = true;

  const details = workbook.addWorksheet("Detalle", { views: [{ state: "frozen", ySplit: 1 }] });
  details.columns = [
    { header: "Pedido", width: 20 },
    { header: "Nombre", width: 28 },
    { header: "Email", width: 32 },
    { header: "Teléfono", width: 20 },
    { header: "Fecha", width: 14 },
    { header: "Estado de pago", width: 18 },
    { header: "Retiro", width: 22 },
    { header: "Producto", width: 28 },
    { header: "Talle", width: 12 },
    { header: "Cantidad", width: 12 },
    { header: "Retirados", width: 12 },
    { header: "Grupo asignado", width: 22 },
    { header: "Lugar de retiro", width: 20 },
  ];

  const assignments = workbook.addWorksheet("Grupos", { views: [{ state: "frozen", ySplit: 1 }] });
  assignments.columns = [
    { header: "Pedido", width: 20 },
    { header: "Nombre", width: 28 },
    { header: "Grupos en el sistema", width: 35 },
    { header: "Grupo asignado (elegir aquí)", width: 32 },
  ];
  const groups = workbook.addWorksheet("Opciones", { state: "hidden" });
  BUYER_GROUPS.forEach((group) => groups.addRow([group]));
  workbook.definedNames.add(`Opciones!$A$1:$A$${BUYER_GROUPS.length}`, "GruposDisponibles");

  orders.forEach((order) => {
    const initialGroup = order.buyerGroups.length === 1 && isBuyerGroup(order.buyerGroups[0])
      ? order.buyerGroups[0]
      : "";
    const row = assignments.addRow([
      order.code,
      order.buyerName,
      order.buyerGroups.join(", "),
      initialGroup,
    ]);
    row.getCell(4).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ["GruposDisponibles"],
      showErrorMessage: true,
      errorStyle: "stop",
      errorTitle: "Grupo inválido",
      error: "Seleccioná un grupo de la lista.",
    };

    for (const item of order.items) {
      const detailRow = details.rowCount + 1;
      const groupLookup = `VLOOKUP(A${detailRow},Grupos!$A:$D,4,FALSE)`;
      details.addRow([
        order.code,
        order.buyerName,
        order.buyerEmail,
        order.buyerPhone,
        dateFormatter.format(order.createdAt),
        order.status === "CONFIRMED" ? "Confirmado" : "Pendiente",
        pickupStatusLabel(order),
        item.name,
        item.size ?? "",
        item.quantity,
        item.pickedUpQuantity,
        {
          formula: `IFERROR(IF(${groupLookup}="","",${groupLookup}),"")`,
          result: initialGroup,
        },
        pickupLocationLabel(order.pickupLocation),
      ]);
    }
  });

  for (const sheet of [details, assignments]) {
    sheet.getRow(1).font = { bold: true };
    sheet.autoFilter = { from: "A1", to: `${sheet === details ? "M" : "D"}1` };
  }

  return workbook.xlsx.writeBuffer();
}
