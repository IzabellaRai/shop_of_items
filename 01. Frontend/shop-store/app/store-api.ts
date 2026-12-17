export type ProductType = "kit" | "guide" | "finished";
export type Category = { id: string; name: string };
export type User = { id: string; name: string; email: string };
export type Product = {
  id: string;
  authorId: string;
  author: string;
  categoryId: string;
  category: string;
  type: ProductType;
  title: string;
  description: string;
  price: number;
  duration: string;
  difficulty: string;
  materials: string[];
  imageUrl: string;
  relatedId: string | null;
  stock: number | null;
};

export type Catalog = { categories: Category[]; products: Product[] };
export type ProductDetail = { product: Product; related: Product | null };
export type CartItem = { productId: string; quantity: number };
export type Order = {
  id: string;
  status: "demo_paid";
  address: string;
  total: number;
  createdAt: string;
  items: Array<CartItem & { title: string; type: ProductType; price: number }>;
};
export type Account = { orders: Order[]; listings: Product[]; sales: number; revenue: number };
export type Guide = { title: string; guide: string };

export const productLabels = { kit: "Набор", guide: "Инструкция", finished: "Готовое изделие" } as const;

export const stockLabel = (stock: number) => stock === 0 ? "Продано" : `В наличии: ${stock} шт.`;

export const quantityLimit = (product: Product) =>
  product.type === "guide" ? 1 : Math.min(product.stock ?? 20, 20);

export const rubles = (price: number) => new Intl.NumberFormat("ru-RU", {
  style: "currency", currency: "RUB", maximumFractionDigits: 0,
}).format(price);

export function jsonBody(data: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { ...init, cache: "no-store" });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.error || "Сервис сейчас недоступен. Попробуйте ещё раз.");
  }
  return result as T;
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Что-то пошло не так. Попробуйте ещё раз.";
