// Fixed set of icon keys a category can use. Stored as plain text in the DB;
// the presentation layer maps each key to an icon component.
export const CATEGORY_ICONS = [
  "bebidas",
  "aguas",
  "jugos",
  "energizantes",
  "licores",
  "cocteles",
  "cervezas",
  "cafe",
  "snacks",
  "frutos_secos",
  "galletas",
  "bizcochos",
  "chocolates",
  "caramelos",
  "dulces",
  "cereales",
  "helados",
  "panaderia",
  "abarrotes",
  "lacteos",
  "huevos",
  "carnes",
  "pescados",
  "frutas",
  "verduras",
  "alimentos",
  "comidas",
  "limpieza",
  "higiene",
  "bebes",
  "farmacia",
  "mascotas",
  "regalos",
  "adornos",
  "utiles",
  "pilas",
  "hogar",
  "otros",
] as const;

export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

export const CATEGORY_ICON_LABELS: Record<CategoryIcon, string> = {
  bebidas: "Bebidas",
  aguas: "Aguas",
  jugos: "Jugos",
  energizantes: "Energizantes",
  licores: "Licores",
  cocteles: "Cócteles",
  cervezas: "Cervezas",
  cafe: "Café",
  snacks: "Snacks",
  frutos_secos: "Frutos secos",
  galletas: "Galletas",
  bizcochos: "Bizcochos",
  chocolates: "Chocolates",
  caramelos: "Caramelos",
  dulces: "Dulces",
  cereales: "Cereales",
  helados: "Helados",
  panaderia: "Panadería",
  abarrotes: "Abarrotes",
  lacteos: "Lácteos",
  huevos: "Huevos",
  carnes: "Carnes",
  pescados: "Pescados",
  frutas: "Frutas",
  verduras: "Verduras",
  alimentos: "Alimentos",
  comidas: "Comidas",
  limpieza: "Limpieza",
  higiene: "Higiene",
  bebes: "Bebés",
  farmacia: "Farmacia",
  mascotas: "Mascotas",
  regalos: "Regalos",
  adornos: "Adornos",
  utiles: "Útiles",
  pilas: "Pilas",
  hogar: "Hogar",
  otros: "Otros",
};

export interface Category {
  id: number;
  name: string;
  // Main category it belongs to (null: it is a main category).
  parentId: number | null;
  icon: CategoryIcon | null;
  sortOrder: number;
  // Products keep dated lots and are flagged expiryWarningDays before
  // they expire (a product may override tracksExpiry).
  tracksExpiry: boolean;
  expiryWarningDays: number;
  // Default "por acabarse" threshold of its products.
  minStock: number;
  // Default "crítico" level of its products; null = half the minimum.
  criticalStock: number | null;
  // Default counter (mostrador) minimum of its products; null = 1.
  counterMin: number | null;
  isActive: boolean;
  // When the record was created / last edited (for the Excel reports).
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CategoryWithCounts extends Category {
  productCount: number;
  activeProductCount: number;
  // Active suppliers that deliver this category.
  suppliers: { id: number; name: string }[];
}
