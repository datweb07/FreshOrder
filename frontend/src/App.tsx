import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { ToastContainer } from './components/ui/ToastContainer';
import { queryClient } from './lib/query-client';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const CatalogPage = lazy(() =>
  import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage })),
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const CartPage = lazy(() => import('./pages/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })),
);
const VietQrPaymentPage = lazy(() =>
  import('./pages/VietQrPaymentPage').then((m) => ({ default: m.VietQrPaymentPage })),
);
const OrdersHistoryPage = lazy(() =>
  import('./pages/OrdersHistoryPage').then((m) => ({ default: m.OrdersHistoryPage })),
);
const AdminPlaceholderPage = lazy(() =>
  import('./pages/AdminPlaceholderPage').then((m) => ({ default: m.AdminPlaceholderPage })),
);

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface">
      <div className="flex items-center gap-2.5 text-sm text-ink-secondary">
        <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
        <span>Đang tải FreshOrder...</span>
      </div>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public B2B Portal routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/products" element={<CatalogPage />} />
            <Route path="/products/:id" element={<ProductDetailPage />} />
            <Route path="/cart" element={<CartPage />} />

            {/* Restaurant authenticated routes */}
            <Route
              path="/checkout"
              element={
                <ProtectedRoute allowedRoles={['restaurant']}>
                  <CheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payment/:orderId"
              element={
                <ProtectedRoute allowedRoles={['restaurant', 'supplier_admin']}>
                  <VietQrPaymentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/orders"
              element={
                <ProtectedRoute allowedRoles={['restaurant']}>
                  <OrdersHistoryPage />
                </ProtectedRoute>
              }
            />

            {/* Supplier Admin guarded routes (AT-01: restaurant receives 403 Forbidden) */}
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute allowedRoles={['supplier_admin']}>
                  <AdminPlaceholderPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <ToastContainer />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
