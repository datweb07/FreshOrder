import { create } from 'zustand';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
}

interface ToastState {
  toasts: ToastItem[];
  serverWaking: boolean;
  push: (toast: Omit<ToastItem, 'id'>, durationMs?: number) => void;
  dismiss: (id: string) => void;
  setServerWaking: (waking: boolean) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  serverWaking: false,
  push: (toast, durationMs = 4500) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { ...toast, id }],
    }));
    if (durationMs > 0) {
      setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      }, durationMs);
    }
  },
  dismiss: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  setServerWaking: (waking) => set({ serverWaking: waking }),
}));
