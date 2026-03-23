import AsyncStorage from "@react-native-async-storage/async-storage";

export type SavedVisit = {
  id: string;
  createdAt: string;
  userName: string;
  userEmail: string;
  clientName: string;
  company: string;
  phone: string;
  email: string;
  notes: string;
  items: {
    barcode: string;
    name: string;
    brand: string;
    description: string;
    price: number;
    stock: number;
    quantity: number;
  }[];
};

const VISITS_KEY = "saved_visits_v2";

export async function getSavedVisits(): Promise<SavedVisit[]> {
  try {
    const raw = await AsyncStorage.getItem(VISITS_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (error) {
    console.error("Error leyendo visitas:", error);
    return [];
  }
}

export async function saveVisit(visit: SavedVisit): Promise<void> {
  try {
    const current = await getSavedVisits();
    const updated = [visit, ...current];
    await AsyncStorage.setItem(VISITS_KEY, JSON.stringify(updated));
  } catch (error) {
    console.error("Error guardando visita:", error);
    throw error;
  }
}

export async function clearSavedVisits(): Promise<void> {
  try {
    await AsyncStorage.removeItem(VISITS_KEY);
  } catch (error) {
    console.error("Error borrando visitas:", error);
    throw error;
  }
}