import * as SQLite from "expo-sqlite";

let db: SQLite.SQLiteDatabase | null = null;

export type CatalogProduct = {
  ean: string;
  productDescription: string;
  productUrl: string | null;
  eanXDisplay: number | null;
  dun: string | null;
  moq: number | null;
  undXDisplay: number | null;
  undXMasterBox: number | null;
  tarifaExworksMadrid: number | null;
  pvprMadrid: number | null;
  tarifaFobChina: number | null;
  pvprChina: number | null;
};

async function getDb() {
  if (!db) {
    db = await SQLite.openDatabaseAsync("catalog.db");
  }
  return db;
}

export async function initDb() {
  const db = await getDb();

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS products (
      ean TEXT PRIMARY KEY NOT NULL,
      product_description TEXT NOT NULL,
      product_url TEXT,
      ean_x_display REAL,
      dun TEXT,
      moq REAL,
      und_x_display REAL,
      und_x_master_box REAL,
      tarifa_exworks_madrid REAL,
      pvpr_madrid REAL,
      tarifa_fob_china REAL,
      pvpr_china REAL,
      updated_at TEXT NOT NULL
    );
  `);
}

export async function clearProducts() {
  const db = await getDb();
  await db.execAsync(`DELETE FROM products;`);
}

export async function upsertProducts(products: CatalogProduct[]) {
  const db = await getDb();
  const now = new Date().toISOString();

  for (const p of products) {
    await db.runAsync(
      `
      INSERT INTO products (
        ean,
        product_description,
        product_url,
        ean_x_display,
        dun,
        moq,
        und_x_display,
        und_x_master_box,
        tarifa_exworks_madrid,
        pvpr_madrid,
        tarifa_fob_china,
        pvpr_china,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(ean) DO UPDATE SET
        product_description = excluded.product_description,
        product_url = excluded.product_url,
        ean_x_display = excluded.ean_x_display,
        dun = excluded.dun,
        moq = excluded.moq,
        und_x_display = excluded.und_x_display,
        und_x_master_box = excluded.und_x_master_box,
        tarifa_exworks_madrid = excluded.tarifa_exworks_madrid,
        pvpr_madrid = excluded.pvpr_madrid,
        tarifa_fob_china = excluded.tarifa_fob_china,
        pvpr_china = excluded.pvpr_china,
        updated_at = excluded.updated_at;
      `,
      [
        p.ean,
        p.productDescription,
        p.productUrl,
        p.eanXDisplay,
        p.dun,
        p.moq,
        p.undXDisplay,
        p.undXMasterBox,
        p.tarifaExworksMadrid,
        p.pvprMadrid,
        p.tarifaFobChina,
        p.pvprChina,
        now,
      ]
    );
  }
}

export async function getAllProducts(): Promise<CatalogProduct[]> {
  const db = await getDb();

  const result = await db.getAllAsync<any>(`
    SELECT * FROM products
    ORDER BY product_description ASC;
  `);

  return result.map((row) => ({
    ean: row.ean,
    productDescription: row.product_description,
    productUrl: row.product_url,
    eanXDisplay: row.ean_x_display,
    dun: row.dun,
    moq: row.moq,
    undXDisplay: row.und_x_display,
    undXMasterBox: row.und_x_master_box,
    tarifaExworksMadrid: row.tarifa_exworks_madrid,
    pvprMadrid: row.pvpr_madrid,
    tarifaFobChina: row.tarifa_fob_china,
    pvprChina: row.pvpr_china,
  }));
}

export async function findProductByEan(
  ean: string
): Promise<CatalogProduct | null> {
  const db = await getDb();

  const row = await db.getFirstAsync<any>(
    `SELECT * FROM products WHERE ean = ?`,
    [ean]
  );

  if (!row) return null;

  return {
    ean: row.ean,
    productDescription: row.product_description,
    productUrl: row.product_url,
    eanXDisplay: row.ean_x_display,
    dun: row.dun,
    moq: row.moq,
    undXDisplay: row.und_x_display,
    undXMasterBox: row.und_x_master_box,
    tarifaExworksMadrid: row.tarifa_exworks_madrid,
    pvprMadrid: row.pvpr_madrid,
    tarifaFobChina: row.tarifa_fob_china,
    pvprChina: row.pvpr_china,
  };
}

export async function searchProducts(query: string): Promise<CatalogProduct[]> {
  const db = await getDb();
  const q = `%${query.trim()}%`;

  const result = await db.getAllAsync<any>(
    `
    SELECT *
    FROM products
    WHERE ean LIKE ?
       OR product_description LIKE ?
       OR dun LIKE ?
    ORDER BY product_description ASC
    LIMIT 30
    `,
    [q, q, q]
  );

  return result.map((row) => ({
    ean: row.ean,
    productDescription: row.product_description,
    productUrl: row.product_url,
    eanXDisplay: row.ean_x_display,
    dun: row.dun,
    moq: row.moq,
    undXDisplay: row.und_x_display,
    undXMasterBox: row.und_x_master_box,
    tarifaExworksMadrid: row.tarifa_exworks_madrid,
    pvprMadrid: row.pvpr_madrid,
    tarifaFobChina: row.tarifa_fob_china,
    pvprChina: row.pvpr_china,
  }));
}

export async function getProductsCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<any>(
    `SELECT COUNT(*) as total FROM products`
  );
  return row?.total ?? 0;
}