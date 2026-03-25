import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as XLSX from "xlsx";
import { CatalogProduct, clearProducts, upsertProducts } from "./db";

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function toText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;

  const cleaned = String(value).replace(",", ".").trim();
  const n = Number(cleaned);

  return Number.isFinite(n) ? n : null;
}

function getCell(
  row: unknown[],
  headerIndexMap: Record<string, number>,
  possibleHeaders: string[]
) {
  for (const header of possibleHeaders) {
    const idx = headerIndexMap[normalizeHeader(header)];
    if (idx !== undefined) {
      return row[idx];
    }
  }
  return null;
}

function rowToProduct(
  row: unknown[],
  headerIndexMap: Record<string, number>
): CatalogProduct | null {
  const eanRaw = getCell(row, headerIndexMap, ["EAN"]);
  const ean =
    eanRaw === null || eanRaw === undefined
      ? ""
      : String(eanRaw).trim().replace(/\.0$/, "");

  const productDescriptionRaw = getCell(row, headerIndexMap, [
    "PRODUCT DESCRIPTION",
  ]);
  const productDescription = toText(productDescriptionRaw) || "SIN DESCRIPCION";

  const productUrl =
    toText(getCell(row, headerIndexMap, ["PRODUCT URL"])) || null;

  const eanXDisplay = toNullableNumber(
    getCell(row, headerIndexMap, ["EAN X Display"])
  );

  const dun = toText(getCell(row, headerIndexMap, ["DUN"])) || null;

  const moq = toNullableNumber(getCell(row, headerIndexMap, ["MOQ"]));

  const undXDisplay = toNullableNumber(
    getCell(row, headerIndexMap, ["UND X Display"])
  );

  const undXMasterBox = toNullableNumber(
    getCell(row, headerIndexMap, ["UND X MASTER BOX"])
  );

  const tarifaExworksMadrid = toNullableNumber(
    getCell(row, headerIndexMap, ["TARIFA EXWORKS MADRID"])
  );

  const pvprMadrid = toNullableNumber(
    getCell(row, headerIndexMap, ["PVPR MADRID"])
  );

  const tarifaFobChina = toNullableNumber(
    getCell(row, headerIndexMap, ["TARIFA FOB CHINA"])
  );

  const pvprChina = toNullableNumber(
    getCell(row, headerIndexMap, ["PVPR CHINA"])
  );

  if (!ean) return null;

  return {
    ean,
    productDescription,
    productUrl,
    eanXDisplay,
    dun,
    moq,
    undXDisplay,
    undXMasterBox,
    tarifaExworksMadrid,
    pvprMadrid,
    tarifaFobChina,
    pvprChina,
  };
}

export async function importCatalogFromExcel() {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
    ],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled) {
    return {
      imported: 0,
      skipped: 0,
      canceled: true,
      fileName: null,
      debugHeaders: [],
    };
  }

  const asset = result.assets[0];

  const base64 = await FileSystem.readAsStringAsync(asset.uri, {
    encoding: "base64",
  });

  const workbook = XLSX.read(base64, { type: "base64" });

  const preferredSheetName =
    workbook.SheetNames.find((name) =>
      name.toLowerCase().includes("catalog")
    ) ?? workbook.SheetNames[0];

  const worksheet = workbook.Sheets[preferredSheetName];

  const sheetAsRows = XLSX.utils.sheet_to_json<(string | number | null)[]>(
    worksheet,
    {
      header: 1,
      defval: "",
      blankrows: false,
    }
  );

  if (!sheetAsRows || sheetAsRows.length === 0) {
    return {
      imported: 0,
      skipped: 0,
      canceled: false,
      fileName: asset.name ?? null,
      debugHeaders: [],
    };
  }

  const headerIndex = sheetAsRows.findIndex((row) =>
    Array.isArray(row) &&
    row.some((cell) => String(cell).trim().toUpperCase() === "EAN")
  );

  if (headerIndex === -1) {
    return {
      imported: 0,
      skipped: 0,
      canceled: false,
      fileName: asset.name ?? null,
      debugHeaders: [],
    };
  }

  const headerRow = sheetAsRows[headerIndex] ?? [];
  const dataRows = sheetAsRows.slice(headerIndex + 1);

  const headerIndexMap: Record<string, number> = {};
  headerRow.forEach((header, index) => {
    headerIndexMap[normalizeHeader(header)] = index;
  });

  const products: CatalogProduct[] = [];
  let skipped = 0;

  for (const row of dataRows) {
    const parsed = rowToProduct(row, headerIndexMap);

    if (!parsed) {
      console.log("Fila omitida:", row);
      skipped += 1;
      continue;
    }

    products.push(parsed);
  }

  await clearProducts();
  await upsertProducts(products);

  return {
    imported: products.length,
    skipped,
    canceled: false,
    fileName: asset.name ?? null,
    debugHeaders: headerRow,
  };
}