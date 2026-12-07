import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ProductDto, ProductUnit, ReorderPreviewItemDto } from '../types/api';
import { roundQty2 } from '../utils/cart-math';

export interface CartItem {
  product_id: string;
  name: string;
  sku: string;
  unit: ProductUnit;
  image_url: string | null;
  price: number;
  weight_kg_per_unit: number;
  stock_qty: number;
  min_order_qty: number;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  addItem: (product: ProductDto, quantity: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  syncStockAndPrices: (products: readonly ProductDto[]) => void;
  replaceFromReorder: (reorderItems: readonly ReorderPreviewItemDto[]) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (product, quantity) =>
        set((state) => {
          const qty = roundQty2(quantity);
          if (qty <= 0) return state;

          const existingIdx = state.items.findIndex((i) => i.product_id === product.id);
          if (existingIdx >= 0) {
            const next = [...state.items];
            const current = next[existingIdx]!;
            next[existingIdx] = {
              ...current,
              name: product.name,
              sku: product.sku,
              unit: product.unit,
              image_url: product.image_url,
              price: product.price,
              weight_kg_per_unit: product.weight_kg_per_unit,
              stock_qty: product.stock_qty,
              min_order_qty: product.min_order_qty,
              quantity: roundQty2(current.quantity + qty),
            };
            return { items: next };
          }

          return {
            items: [
              ...state.items,
              {
                product_id: product.id,
                name: product.name,
                sku: product.sku,
                unit: product.unit,
                image_url: product.image_url,
                price: product.price,
                weight_kg_per_unit: product.weight_kg_per_unit,
                stock_qty: product.stock_qty,
                min_order_qty: product.min_order_qty,
                quantity: qty,
              },
            ],
          };
        }),

      updateQuantity: (productId, quantity) =>
        set((state) => {
          const qty = roundQty2(quantity);
          if (qty <= 0) {
            return { items: state.items.filter((i) => i.product_id !== productId) };
          }
          return {
            items: state.items.map((item) =>
              item.product_id === productId ? { ...item, quantity: qty } : item,
            ),
          };
        }),

      removeItem: (productId) =>
        set((state) => ({
          items: state.items.filter((i) => i.product_id !== productId),
        })),

      clearCart: () => set({ items: [] }),

      syncStockAndPrices: (products) =>
        set((state) => {
          if (state.items.length === 0 || products.length === 0) return state;
          const byId = new Map(products.map((p) => [p.id, p]));
          let changed = false;
          const next = state.items.map((item) => {
            const live = byId.get(item.product_id);
            if (!live) return item;
            if (
              live.price !== item.price ||
              live.stock_qty !== item.stock_qty ||
              live.weight_kg_per_unit !== item.weight_kg_per_unit ||
              live.name !== item.name
            ) {
              changed = true;
              return {
                ...item,
                name: live.name,
                price: live.price,
                stock_qty: live.stock_qty,
                weight_kg_per_unit: live.weight_kg_per_unit,
                min_order_qty: live.min_order_qty,
                image_url: live.image_url,
              };
            }
            return item;
          });
          return changed ? { items: next } : state;
        }),

      replaceFromReorder: (reorderItems) =>
        set(() => ({
          items: reorderItems
            .filter((item) => item.suggested_quantity > 0)
            .map((item) => ({
              product_id: item.product_id,
              name: item.product_name,
              sku: item.product_sku,
              unit: item.unit,
              image_url: item.image_url,
              price: item.current_price,
              weight_kg_per_unit: item.weight_kg_per_unit,
              stock_qty: item.available_stock,
              min_order_qty: item.min_order_qty,
              quantity: roundQty2(item.suggested_quantity),
            })),
        })),
    }),
    {
      name: 'freshorder-cart-v1',
    },
  ),
);
