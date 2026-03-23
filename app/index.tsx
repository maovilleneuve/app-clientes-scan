import { CameraView, useCameraPermissions } from "expo-camera";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  FlatList,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  CatalogProduct,
  findProductByEan,
  getProductsCount,
  initDb,
  searchProducts,
} from "../utils/db";
import { exportVisitsHistoryToExcel } from "../utils/exportExcel";
import { importCatalogFromExcel } from "../utils/importCatalog";
import { generateAndSharePdf } from "../utils/pdf";
import {
  clearSavedVisits,
  getSavedVisits,
  SavedVisit,
  saveVisit,
} from "../utils/storage";

type PriceMode = "madrid" | "china";

type CartItem = {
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

export default function HomeScreen() {
  const [permission, requestPermission] = useCameraPermissions();

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState("Princess");
  const [userEmail, setUserEmail] = useState("princess@yatp.com");

  const [priceMode, setPriceMode] = useState<PriceMode>("madrid");

  const [scannerVisible, setScannerVisible] = useState(false);
  const [alreadyScanned, setAlreadyScanned] = useState(false);
  const [isProcessingScan, setIsProcessingScan] = useState(false);

  const [clientName, setClientName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<CartItem[]>([]);
  const [visits, setVisits] = useState<SavedVisit[]>([]);
  const [catalogCount, setCatalogCount] = useState(0);
  const [importing, setImporting] = useState(false);

  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<CatalogProduct[]>([]);
  const [searching, setSearching] = useState(false);

  const [toastVisible, setToastVisible] = useState(false);
  const [toastTitle, setToastTitle] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanLockRef = useRef(false);
  const lastScannedCodeRef = useRef<string | null>(null);
  const lastScannedAtRef = useRef(0);

  useEffect(() => {
    if (!permission) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  useEffect(() => {
    initializeApp();

    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  async function initializeApp() {
    try {
      await initDb();
      await loadVisits();
      await refreshCatalogCount();
    } catch (error) {
      console.error("Error inicializando app:", error);
    }
  }

  async function loadVisits() {
    try {
      const data = await getSavedVisits();
      setVisits(data);
    } catch (error) {
      console.error("Error cargando visitas:", error);
    }
  }

  async function refreshCatalogCount() {
    try {
      const total = await getProductsCount();
      setCatalogCount(total);
    } catch (error) {
      console.error("Error contando catálogo:", error);
      setCatalogCount(0);
    }
  }

  const showToast = (title: string, message: string) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }

    setToastTitle(title);
    setToastMessage(message);
    setToastVisible(true);

    toastTimeoutRef.current = setTimeout(() => {
      setToastVisible(false);
      setToastTitle("");
      setToastMessage("");
    }, 1200);
  };

  const resetScanLocks = () => {
    scanLockRef.current = false;
    lastScannedCodeRef.current = null;
    lastScannedAtRef.current = 0;
    setAlreadyScanned(false);
    setIsProcessingScan(false);
  };

  const handleLogin = () => {
    if (!userName.trim() || !userEmail.trim()) {
      Alert.alert("Falta información", "Introduce nombre y email.");
      return;
    }
    setIsLoggedIn(true);
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
  };

  const handleImportExcel = async () => {
    try {
      setImporting(true);

      const result = await importCatalogFromExcel();

      if (result.canceled) {
        return;
      }

      await refreshCatalogCount();

      showToast(
        "Catálogo importado",
        `Importados: ${result.imported} | Omitidos: ${result.skipped}`
      );
    } catch (error) {
      console.error("Error importando Excel:", error);
      Alert.alert("Error", "No se pudo importar el Excel.");
    } finally {
      setImporting(false);
    }
  };

  const mapProductToCartItem = (product: CatalogProduct): CartItem => {
    const tarifa =
      priceMode === "madrid"
        ? product.tarifaExworksMadrid
        : product.tarifaFobChina;

    const pvpr =
      priceMode === "madrid" ? product.pvprMadrid : product.pvprChina;

    return {
      ean: product.ean,
      productDescription: product.productDescription,
      productUrl: product.productUrl,
      eanXDisplay: product.eanXDisplay,
      dun: product.dun,
      moq: product.moq,
      undXDisplay: product.undXDisplay,
      undXMasterBox: product.undXMasterBox,
      tarifa,
      pvpr,
      quantity: 1,
    };
  };

  const addProductToCart = (product: CatalogProduct) => {
    setItems((prev) => {
      const existingIndex = prev.findIndex((p) => p.ean === product.ean);

      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex].quantity += 1;
        return updated;
      }

      return [...prev, mapProductToCartItem(product)];
    });
  };

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    const now = Date.now();
    const normalized = String(data).trim();

    if (scanLockRef.current) return;

    if (
      lastScannedCodeRef.current === normalized &&
      now - lastScannedAtRef.current < 1500
    ) {
      return;
    }

    scanLockRef.current = true;
    lastScannedCodeRef.current = normalized;
    lastScannedAtRef.current = now;

    setAlreadyScanned(true);
    setIsProcessingScan(true);
    setScannerVisible(false);

    try {
      const product = await findProductByEan(normalized);

      if (!product) {
        showToast("No encontrado", `EAN: ${normalized}`);
        return;
      }

      addProductToCart(product);

      const tarifa =
        priceMode === "madrid"
          ? product.tarifaExworksMadrid
          : product.tarifaFobChina;

      showToast(
        "Producto añadido",
        `${product.productDescription}\nTarifa: ${
          tarifa != null ? tarifa.toFixed(2) + " €" : "-"
        }`
      );
    } catch (error) {
      console.error("Error buscando EAN:", error);
      showToast("Error", "No se pudo consultar el catálogo.");
    }
  };

  const handleSearch = async () => {
    try {
      const q = searchText.trim();

      if (!q) {
        setSearchResults([]);
        return;
      }

      setSearching(true);
      const results = await searchProducts(q);
      setSearchResults(results);
    } catch (error) {
      console.error("Error buscando productos:", error);
      Alert.alert("Error", "No se pudo realizar la búsqueda.");
    } finally {
      setSearching(false);
    }
  };

  const increaseQty = (ean: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.ean === ean ? { ...item, quantity: item.quantity + 1 } : item
      )
    );
  };

  const decreaseQty = (ean: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.ean === ean
          ? { ...item, quantity: Math.max(1, item.quantity - 1) }
          : item
      )
    );
  };

  const removeItem = (ean: string) => {
    setItems((prev) => prev.filter((item) => item.ean !== ean));
  };

  const resetForm = () => {
    setClientName("");
    setCompany("");
    setPhone("");
    setEmail("");
    setNotes("");
    setItems([]);
    setScannerVisible(false);
    setSearchText("");
    setSearchResults([]);
    setToastVisible(false);
    setToastTitle("");
    setToastMessage("");

    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }

    resetScanLocks();
  };

  const handleSaveVisit = async () => {
    try {
      const visit: SavedVisit = {
        id: Date.now().toString(),
        createdAt: new Date().toISOString(),
        userName,
        userEmail,
        clientName,
        company,
        phone,
        email,
        notes,
        items: items.map((item) => ({
          barcode: item.ean,
          name: item.productDescription,
          brand: "",
          description: "",
          price: item.tarifa ?? 0,
          stock: 0,
          quantity: item.quantity,
        })),
      };

      await saveVisit(visit);
      await loadVisits();
      Alert.alert("Guardado", "Visita guardada correctamente.");
    } catch (error) {
      console.error("Error guardando visita:", error);
      Alert.alert("Error", "No se pudo guardar la visita.");
    }
  };

  const onGeneratePdf = async () => {
    try {
      await generateAndSharePdf(
        { userName, userEmail },
        { clientName, company, phone, email, notes },
        items,
        priceMode
      );
    } catch (error) {
      console.error("Error generando PDF:", error);
      Alert.alert("Error", "No se pudo generar el PDF.");
    }
  };

  const onClearVisits = async () => {
    Alert.alert("Confirmar", "¿Quieres borrar todo el historial?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Borrar",
        style: "destructive",
        onPress: async () => {
          try {
            await clearSavedVisits();
            await loadVisits();
          } catch (error) {
            console.error("Error borrando historial:", error);
          }
        },
      },
    ]);
  };

  const onExportHistoryExcel = async () => {
    try {
      if (visits.length === 0) {
        Alert.alert("Sin datos", "No hay historial para exportar.");
        return;
      }

      await exportVisitsHistoryToExcel(visits);
    } catch (error) {
      console.error("Error exportando Excel:", error);
      Alert.alert("Error", "No se pudo exportar el histórico.");
    }
  };

  const totalLines = items.length;

  const totalUnits = useMemo(
    () => items.reduce((acc, item) => acc + item.quantity, 0),
    [items]
  );

  const totalTarifa = useMemo(
    () =>
      items.reduce(
        (acc, item) => acc + (item.tarifa ?? 0) * item.quantity,
        0
      ),
    [items]
  );

  const totalPvpr = useMemo(
    () =>
      items.reduce(
        (acc, item) => acc + (item.pvpr ?? 0) * item.quantity,
        0
      ),
    [items]
  );

  if (!permission) {
    return (
      <SafeAreaView style={styles.center}>
        <Text>Cargando permisos...</Text>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center}>
        <Text>Necesitamos permiso para usar la cámara.</Text>
        <Button title="Dar permiso" onPress={requestPermission} />
      </SafeAreaView>
    );
  }

  if (!isLoggedIn) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loginCard}>
          <Text style={styles.title}>Login usuario</Text>

          <TextInput
            style={styles.input}
            placeholder="Nombre de usuario"
            value={userName}
            onChangeText={setUserName}
          />

          <TextInput
            style={styles.input}
            placeholder="Email"
            value={userEmail}
            onChangeText={setUserEmail}
            autoCapitalize="none"
          />

          <Button title="Entrar" onPress={handleLogin} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.headerCard}>
          <Text style={styles.title}>App comercial v3 Pro</Text>
          <Text style={styles.userText}>Usuario: {userName}</Text>
          <Text style={styles.userText}>Email: {userEmail}</Text>
          <Text style={styles.userText}>
            Artículos en catálogo: {catalogCount}
          </Text>

          <View style={{ height: 12 }} />

          <Button
            title={importing ? "Importando Excel..." : "Importar catálogo Excel"}
            onPress={handleImportExcel}
            disabled={importing}
          />

          <View style={{ height: 12 }} />

          <Button title="Cerrar sesión" onPress={handleLogout} />

          <View style={{ marginTop: 16 }}>
            <Text style={styles.sectionTitle}>Modo de precio</Text>
            <View style={styles.toggleRow}>
              <TouchableOpacity
                style={[
                  styles.toggleButton,
                  priceMode === "madrid" && styles.toggleButtonActive,
                ]}
                onPress={() => setPriceMode("madrid")}
              >
                <Text
                  style={[
                    styles.toggleButtonText,
                    priceMode === "madrid" && styles.toggleButtonTextActive,
                  ]}
                >
                  Madrid
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.toggleButton,
                  priceMode === "china" && styles.toggleButtonActive,
                ]}
                onPress={() => setPriceMode("china")}
              >
                <Text
                  style={[
                    styles.toggleButtonText,
                    priceMode === "china" && styles.toggleButtonTextActive,
                  ]}
                >
                  China
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Datos del cliente</Text>

          <TextInput
            style={styles.input}
            placeholder="Nombre del cliente"
            value={clientName}
            onChangeText={setClientName}
          />
          <TextInput
            style={styles.input}
            placeholder="Empresa"
            value={company}
            onChangeText={setCompany}
          />
          <TextInput
            style={styles.input}
            placeholder="Teléfono"
            value={phone}
            onChangeText={setPhone}
          />
          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={[styles.input, styles.notes]}
            placeholder="Observaciones"
            value={notes}
            onChangeText={setNotes}
            multiline
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Buscar producto</Text>

          <TextInput
            style={styles.input}
            placeholder="Buscar por nombre, EAN o DUN"
            value={searchText}
            onChangeText={setSearchText}
          />

          <View style={styles.actionGap}>
            <Button
              title={searching ? "Buscando..." : "Buscar"}
              onPress={handleSearch}
              disabled={searching}
            />
          </View>

          {searchResults.length > 0 && (
            <FlatList
              data={searchResults}
              keyExtractor={(item) => item.ean}
              scrollEnabled={false}
              renderItem={({ item }) => {
                const tarifa =
                  priceMode === "madrid"
                    ? item.tarifaExworksMadrid
                    : item.tarifaFobChina;

                const pvpr =
                  priceMode === "madrid" ? item.pvprMadrid : item.pvprChina;

                return (
                  <View style={styles.searchCard}>
                    <View style={styles.searchContent}>
                      {item.productUrl ? (
                        <Image
                          source={{ uri: item.productUrl }}
                          style={styles.searchImage}
                        />
                      ) : null}

                      <View style={{ flex: 1 }}>
                        <Text style={styles.searchTitle}>
                          {item.productDescription}
                        </Text>
                        <Text>EAN: {item.ean}</Text>
                        <Text>DUN: {item.dun ?? "-"}</Text>
                        <Text>MOQ: {item.moq ?? "-"}</Text>
                        <Text>
                          Tarifa: {tarifa != null ? `${tarifa.toFixed(2)} €` : "-"}
                        </Text>
                        <Text>
                          PVPR: {pvpr != null ? `${pvpr.toFixed(2)} €` : "-"}
                        </Text>
                      </View>
                    </View>

                    <View style={{ marginTop: 10 }}>
                      <Button
                        title="Añadir"
                        onPress={() => addProductToCart(item)}
                      />
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Escaneo</Text>

          <Button
            title="Escanear producto"
            onPress={() => {
              resetScanLocks();
              setScannerVisible(true);
            }}
          />

          <View style={{ marginTop: 12 }}>
            <View
              style={scannerVisible ? styles.cameraWrapper : styles.cameraHidden}
            >
              <CameraView
                style={styles.camera}
                facing="back"
                active={scannerVisible}
                onBarcodeScanned={
                  scannerVisible &&
                  !alreadyScanned &&
                  !isProcessingScan &&
                  !scanLockRef.current
                    ? handleBarcodeScanned
                    : undefined
                }
                barcodeScannerSettings={{
                  barcodeTypes: [
                    "ean13",
                    "ean8",
                    "upc_a",
                    "upc_e",
                    "code128",
                    "code39",
                  ],
                }}
              />
            </View>

            {scannerVisible && (
              <>
                <View style={{ height: 10 }} />
                <Button
                  title="Cerrar escáner"
                  onPress={() => {
                    setScannerVisible(false);
                    resetScanLocks();
                  }}
                />
                <View style={{ height: 10 }} />
                <Button
                  title="Escanear otro"
                  onPress={() => {
                    resetScanLocks();
                    setScannerVisible(true);
                  }}
                />
              </>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Resumen</Text>

          <View style={styles.summaryGrid}>
            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>Líneas</Text>
              <Text style={styles.summaryValue}>{totalLines}</Text>
            </View>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>Unidades</Text>
              <Text style={styles.summaryValue}>{totalUnits}</Text>
            </View>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>Total tarifa</Text>
              <Text style={styles.summaryValue}>
                {totalTarifa.toFixed(2)} €
              </Text>
            </View>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>Total PVPR</Text>
              <Text style={styles.summaryValue}>
                {totalPvpr.toFixed(2)} €
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Artículos escaneados</Text>

          {items.length === 0 ? (
            <Text style={styles.emptyText}>Todavía no hay productos.</Text>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item) => item.ean}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <View style={styles.card}>
                  {item.productUrl ? (
                    <Image
                      source={{ uri: item.productUrl }}
                      style={styles.productImageLarge}
                    />
                  ) : null}

                  <Text style={styles.productName}>
                    {item.productDescription}
                  </Text>

                  <View style={styles.infoGrid}>
                    <Text style={styles.infoItem}>EAN: {item.ean}</Text>
                    <Text style={styles.infoItem}>DUN: {item.dun ?? "-"}</Text>
                    <Text style={styles.infoItem}>MOQ: {item.moq ?? "-"}</Text>
                    <Text style={styles.infoItem}>
                      EAN X Display: {item.eanXDisplay ?? "-"}
                    </Text>
                    <Text style={styles.infoItem}>
                      UND X Display: {item.undXDisplay ?? "-"}
                    </Text>
                    <Text style={styles.infoItem}>
                      UND X MASTER BOX: {item.undXMasterBox ?? "-"}
                    </Text>
                  </View>

                  <View style={styles.priceCard}>
                    <Text style={styles.priceTitle}>
                      Precios ({priceMode === "madrid" ? "Madrid" : "China"})
                    </Text>
                    <Text style={styles.priceText}>
                      Tarifa: {item.tarifa != null ? `${item.tarifa.toFixed(2)} €` : "-"}
                    </Text>
                    <Text style={styles.priceText}>
                      PVPR: {item.pvpr != null ? `${item.pvpr.toFixed(2)} €` : "-"}
                    </Text>
                  </View>

                  <View style={styles.qtyRow}>
                    <Button title="-" onPress={() => decreaseQty(item.ean)} />
                    <Text style={styles.qtyText}>{item.quantity}</Text>
                    <Button title="+" onPress={() => increaseQty(item.ean)} />
                  </View>

                  <View style={{ marginTop: 8 }}>
                    <Button
                      title="Eliminar"
                      color="#c2185b"
                      onPress={() => removeItem(item.ean)}
                    />
                  </View>
                </View>
              )}
            />
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Acciones</Text>
          <View style={styles.actionGap}>
            <Button title="Guardar visita" onPress={handleSaveVisit} />
          </View>
          <View style={styles.actionGap}>
            <Button title="Generar PDF" onPress={onGeneratePdf} />
          </View>
          <View style={styles.actionGap}>
            <Button title="Nueva visita" onPress={resetForm} />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Historial</Text>

          {visits.length === 0 ? (
            <Text style={styles.emptyText}>No hay visitas guardadas.</Text>
          ) : (
            <>
              {visits.map((visit) => (
                <View key={visit.id} style={styles.historyCard}>
                  <Text style={styles.historyTitle}>
                    {visit.clientName || "Sin cliente"}
                  </Text>
                  <Text>Empresa: {visit.company || "-"}</Text>
                  <Text>Usuario: {visit.userName}</Text>
                  <Text>
                    Fecha: {new Date(visit.createdAt).toLocaleString()}
                  </Text>
                  <Text>Productos: {visit.items.length}</Text>
                </View>
              ))}

              <Button
                title="Borrar historial"
                color="#c2185b"
                onPress={onClearVisits}
              />
              <View style={{ height: 10 }} />
              <Button
                title="Exportar histórico a Excel"
                onPress={onExportHistoryExcel}
              />
            </>
          )}
        </View>
      </ScrollView>

      {toastVisible && (
        <View style={styles.toastOverlay} pointerEvents="none">
          <View style={styles.toastBox}>
            <Text style={styles.toastTitle}>{toastTitle}</Text>
            <Text style={styles.toastMessage}>{toastMessage}</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const pink = "#d63384";
const softPink = "#fff7fb";
const borderPink = "#f3c2d8";

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: "#fff",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    padding: 16,
  },
  loginCard: {
    borderWidth: 1,
    borderColor: borderPink,
    borderRadius: 16,
    padding: 16,
    backgroundColor: softPink,
  },
  headerCard: {
    borderWidth: 1,
    borderColor: borderPink,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    backgroundColor: softPink,
  },
  section: {
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 12,
    color: pink,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
    color: pink,
  },
  userText: {
    fontSize: 14,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    backgroundColor: "#fff",
  },
  notes: {
    minHeight: 90,
    textAlignVertical: "top",
  },
  cameraWrapper: {
    width: "100%",
    height: 260,
    borderRadius: 12,
    overflow: "hidden",
  },
  cameraHidden: {
    width: "100%",
    height: 0,
    overflow: "hidden",
  },
  camera: {
    width: "100%",
    height: 260,
  },
  toggleRow: {
    flexDirection: "row",
    gap: 10,
  },
  toggleButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: borderPink,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
  },
  toggleButtonActive: {
    backgroundColor: pink,
    borderColor: pink,
  },
  toggleButtonText: {
    fontWeight: "700",
    color: pink,
  },
  toggleButtonTextActive: {
    color: "#fff",
  },
  searchCard: {
    borderWidth: 1,
    borderColor: "#f1d7e3",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    backgroundColor: "#fffafb",
  },
  searchContent: {
    flexDirection: "row",
    gap: 12,
  },
  searchImage: {
    width: 90,
    height: 90,
    borderRadius: 10,
    resizeMode: "contain",
    backgroundColor: "#fff",
  },
  searchTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  summaryGrid: {
    gap: 10,
  },
  summaryBox: {
    borderWidth: 1,
    borderColor: "#f1d7e3",
    borderRadius: 12,
    padding: 14,
    backgroundColor: "#fffafb",
  },
  summaryLabel: {
    fontSize: 13,
    color: "#666",
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "700",
    color: pink,
  },
  card: {
    borderWidth: 1,
    borderColor: "#f1d7e3",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    backgroundColor: "#fffafb",
  },
  productName: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 10,
    color: "#222",
  },
  productImageLarge: {
    width: "100%",
    height: 180,
    borderRadius: 12,
    marginBottom: 12,
    resizeMode: "contain",
    backgroundColor: "#fff",
  },
  infoGrid: {
    gap: 4,
    marginBottom: 12,
  },
  infoItem: {
    fontSize: 14,
    color: "#333",
  },
  priceCard: {
    borderWidth: 1,
    borderColor: borderPink,
    borderRadius: 12,
    padding: 10,
    backgroundColor: softPink,
    marginBottom: 12,
  },
  priceTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: pink,
    marginBottom: 6,
  },
  priceText: {
    fontSize: 14,
    fontWeight: "600",
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginTop: 6,
  },
  qtyText: {
    fontSize: 18,
    fontWeight: "700",
    minWidth: 30,
    textAlign: "center",
  },
  emptyText: {
    color: "#666",
    fontStyle: "italic",
  },
  actionGap: {
    marginBottom: 10,
  },
  historyCard: {
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: "#fafafa",
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  toastOverlay: {
    position: "absolute",
    top: 70,
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 9999,
  },
  toastBox: {
    width: "100%",
    backgroundColor: "#d63384",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  toastMessage: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 20,
  },
});