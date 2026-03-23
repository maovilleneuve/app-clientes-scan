import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

type ClientData = {
  clientName: string;
  company: string;
  phone: string;
  email: string;
  notes: string;
};

type UserData = {
  userName: string;
  userEmail: string;
};

type ProductItem = {
  ean: string;
  productDescription: string;
  productUrl: string | null;
  eanXDisplay: number | null;
  dun: string | null;
  moq: number | null;
  undXDisplay: number | null;
  undXMasterBox: number | null;
  tarifa: number | null;
  pvpr: number | null;
  quantity: number;
};

export async function generateAndSharePdf(
  user: UserData,
  client: ClientData,
  scannedProducts: ProductItem[],
  priceMode: "madrid" | "china"
) {
  const totalUnits = scannedProducts.reduce((acc, item) => acc + item.quantity, 0);
  const totalTarifa = scannedProducts.reduce(
    (acc, item) => acc + (item.tarifa ?? 0) * item.quantity,
    0
  );
  const totalPvpr = scannedProducts.reduce(
    (acc, item) => acc + (item.pvpr ?? 0) * item.quantity,
    0
  );

  const cardsHtml = scannedProducts
    .map(
      (p, i) => `
      <div style="border:1px solid #e8c7d7; border-radius:12px; padding:14px; margin-bottom:16px; page-break-inside: avoid;">
        <div style="display:flex; gap:16px; align-items:flex-start;">
          <div style="width:120px;">
            ${
              p.productUrl
                ? `<img src="${p.productUrl}" style="width:120px; height:120px; object-fit:contain; border-radius:10px; border:1px solid #eee;" />`
                : `<div style="width:120px; height:120px; border:1px solid #eee; border-radius:10px; display:flex; align-items:center; justify-content:center; color:#999;">Sin imagen</div>`
            }
          </div>

          <div style="flex:1;">
            <div style="font-size:16px; font-weight:bold; color:#222; margin-bottom:8px;">
              ${i + 1}. ${p.productDescription}
            </div>

            <div style="font-size:12px; line-height:1.6;">
              <div><strong>EAN:</strong> ${p.ean}</div>
              <div><strong>DUN:</strong> ${p.dun ?? "-"}</div>
              <div><strong>MOQ:</strong> ${p.moq ?? "-"}</div>
              <div><strong>EAN X Display:</strong> ${p.eanXDisplay ?? "-"}</div>
              <div><strong>UND X Display:</strong> ${p.undXDisplay ?? "-"}</div>
              <div><strong>UND X MASTER BOX:</strong> ${p.undXMasterBox ?? "-"}</div>
              <div><strong>Cantidad:</strong> ${p.quantity}</div>
              <div><strong>Tarifa:</strong> ${p.tarifa ?? "-"}</div>
              <div><strong>PVPR:</strong> ${p.pvpr ?? "-"}</div>
              <div><strong>Importe tarifa:</strong> ${((p.tarifa ?? 0) * p.quantity).toFixed(2)} €</div>
              <div><strong>Importe PVPR:</strong> ${((p.pvpr ?? 0) * p.quantity).toFixed(2)} €</div>
            </div>
          </div>
        </div>
      </div>
    `
    )
    .join("");

  const html = `
  <html>
    <body style="font-family: Arial, sans-serif; padding: 24px; color: #222;">
      <h1 style="color:#d63384; margin-bottom:6px;">Resumen comercial</h1>
      <div style="margin-bottom:18px; font-size:12px;">
        <div><strong>Fecha:</strong> ${new Date().toLocaleString()}</div>
        <div><strong>Modo de precio:</strong> ${
          priceMode === "madrid" ? "Madrid" : "China"
        }</div>
      </div>

      <div style="border:1px solid #f1d7e3; border-radius:12px; padding:14px; background:#fff7fb; margin-bottom:16px;">
        <h2 style="color:#d63384; margin-top:0;">Usuario</h2>
        <div><strong>Nombre:</strong> ${user.userName || "-"}</div>
        <div><strong>Email:</strong> ${user.userEmail || "-"}</div>
      </div>

      <div style="border:1px solid #f1d7e3; border-radius:12px; padding:14px; background:#fff7fb; margin-bottom:16px;">
        <h2 style="color:#d63384; margin-top:0;">Cliente</h2>
        <div><strong>Nombre:</strong> ${client.clientName || "-"}</div>
        <div><strong>Empresa:</strong> ${client.company || "-"}</div>
        <div><strong>Teléfono:</strong> ${client.phone || "-"}</div>
        <div><strong>Email:</strong> ${client.email || "-"}</div>
        <div><strong>Observaciones:</strong> ${client.notes || "-"}</div>
      </div>

      <div style="border:1px solid #f1d7e3; border-radius:12px; padding:14px; background:#fffafb; margin-bottom:20px;">
        <h2 style="color:#d63384; margin-top:0;">Resumen</h2>
        <div><strong>Líneas:</strong> ${scannedProducts.length}</div>
        <div><strong>Unidades:</strong> ${totalUnits}</div>
        <div><strong>Total tarifa:</strong> ${totalTarifa.toFixed(2)} €</div>
        <div><strong>Total PVPR:</strong> ${totalPvpr.toFixed(2)} €</div>
      </div>

      <h2 style="color:#d63384;">Artículos</h2>
      ${cardsHtml || "<p>No hay productos.</p>"}
    </body>
  </html>
  `;

  const { uri } = await Print.printToFileAsync({ html });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri);
  }

  return uri;
}