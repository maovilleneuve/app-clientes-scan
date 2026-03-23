export type Product = {
  barcode: string;
  name: string;
  brand: string;
  description: string;
  price: number;
  stock: number;
};

export const PRODUCTS: Product[] = [
  {
    barcode: "8445984026929",
    name: "Bruma corporal SUPERNOVA SUN MIST Flor do Luar 90ML",
    brand: "You Are The Princess",
    description: "Bruma corporal perfumada 90ML",
    price: 2.95,
    stock: 120,
  },
  {
    barcode: "7501234567891",
    name: "Bruma corporal SUPERNOVA SUN MIST Coração Tropical 90ML",
    brand: "You Are The Princess",
    description: "Bruma corporal perfumada 90ML",
    price: 2.95,
    stock: 98,
  },
  {
    barcode: "7501234567892",
    name: "Bruma corporal SUPERNOVA SUN MIST Bossa Rosa 90ML",
    brand: "You Are The Princess",
    description: "Bruma corporal perfumada 90ML",
    price: 2.95,
    stock: 76,
  },
];

export function findProductByBarcode(barcode: string) {
  return PRODUCTS.find((p) => p.barcode === barcode) || null;
}