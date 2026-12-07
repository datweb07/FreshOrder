import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthResponse, RestaurantProfile, SafeUser } from '../types/api';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: SafeUser | null;
  restaurant: RestaurantProfile | null;
  setAuth: (payload: AuthResponse) => void;
  setProfile: (user: SafeUser, restaurant: RestaurantProfile | null) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      restaurant: null,
      setAuth: (payload) =>
        set({
          accessToken: payload.access_token,
          refreshToken: payload.refresh_token,
          user: payload.user,
          restaurant: payload.restaurant,
        }),
      setProfile: (user, restaurant) => set({ user, restaurant }),
      clearAuth: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          restaurant: null,
        }),
    }),
    {
      name: 'freshorder-auth-v1',
    },
  ),
);
