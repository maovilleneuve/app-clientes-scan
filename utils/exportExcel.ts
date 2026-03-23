import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as XLSX from "xlsx";
import { SavedVisit } from "./storage";

export async function exportVisitsHistoryToExcel(visits: SavedVisit[]) {
  const rows = visits.flatMap((visit) =>
    visit.items.map((item) => ({
      Fecha: new Date(visit.createdAt).toLocaleString(),
      Usuario: visit.userName,
      "Email usuario": visit.userEmail,
      Cliente: visit.clientName,
      Empresa: visit.company,
      Teléfono: visit.phone,
      "Email cliente": visit.email,
      Observaciones: visit.notes,
      EAN: item.barcode,
      Artículo: item.name,
      Cantidad: item.quantity,
      Tarifa: item.price ?? 0,
      "Importe tarifa": (item.price ?? 0) * item.quantity,
    }))
  );

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "Histórico");

  const base64 = XLSX.write(workbook, {
    type: "base64",
    bookType: "xlsx",
  });

  const fileUri =
    FileSystem.cacheDirectory +
    `historico_clientes_articulos_${Date.now()}.xlsx`;

  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: "base64",
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(fileUri, {
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      dialogTitle: "Exportar histórico",
      UTI: "org.openxmlformats.spreadsheetml.sheet",
    });
  }

  return fileUri;
}