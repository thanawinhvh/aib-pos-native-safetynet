import { apiGet } from '@/api/client';

export type MenuItem = {
  id: string;
  name: string;
  name_th: string;
  price: number;
  category: string;
  extra_categories: string[];
  available: boolean;
  description: string;
  description_th: string;
  image_url: string;
  route: string;
  options: unknown[];
  stock: number | null;
  notes: string;
  tags: string[];
  promo_discount: { type: string; value: number } | null;
};

export type MenuCategory = {
  id: string;
  name: string;
  route: string;
  display_order: number;
  item_count: number;
};

export function fetchMenu(): Promise<MenuItem[]> {
  return apiGet<MenuItem[]>('/api/menu');
}

export function fetchCategories(): Promise<MenuCategory[]> {
  return apiGet<MenuCategory[]>('/api/menu/categories');
}
