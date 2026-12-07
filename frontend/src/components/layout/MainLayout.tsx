import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShoppingCart, Truck } from 'lucide-react';
import { useAuthStore } from '../../stores/auth-store';
import { useCartStore } from '../../stores/cart-store';
import { calculateCartTotals } from '../../utils/cart-math';
import { formatKg, formatVnd } from '../../utils/format';
import { Header } from './Header';

interface MainLayoutProps {
  children: ReactNode;
  hideHeader?: boolean;
}

export function MainLayout({ children, hideHeader = false }: MainLayoutProps) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const cartItems = useCartStore((s) => s.items);
  const totals = calculateCartTotals(cartItems);

  const showMobileCartBar =
    totals.itemCount > 0 &&
    user?.role !== 'supplier_admin' &&
    !location.pathname.startsWith('/cart') &&
    !location.pathname.startsWith('/checkout') &&
    !location.pathname.startsWith('/payment');

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      {!hideHeader && <Header />}

      <main className={`flex-1 ${showMobileCartBar ? 'pb-24 md:pb-0' : ''}`}>{children}</main>

      <footer className="mt-16 border-t border-line/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-ink-secondary sm:flex-row sm:px-6">
          <p>
            <strong className="font-semibold text-ink">FreshOrder Depot TP.HCM</strong> - Thực phẩm
            sạch VietGAP / GlobalGAP / HACCP cho Nhà hàng &amp; Bếp ăn B2B.
          </p>
          <p>Đặt hàng 24/7 · Giao sáng sớm 04:00-09:00 · Nhóm 02 - QLDA CNTT</p>
        </div>
      </footer>

      {/* Mobile-first sticky cart bar for quick night-shift ordering */}
      {showMobileCartBar && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 shadow-search backdrop-blur md:hidden">
          <Link
            to="/cart"
            className="flex min-h-[48px] items-center justify-between rounded-full bg-primary px-5 text-white shadow-sm"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              {totals.itemCount} món
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-xs">
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                {formatKg(totals.totalWeightKg)}
              </span>
            </span>
            <span className="text-sm font-bold">{formatVnd(totals.totalAmount)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
