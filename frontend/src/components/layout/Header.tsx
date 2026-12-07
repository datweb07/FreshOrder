import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  ShoppingCart,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { authApi } from '../../api/auth.api';
import { useAuthStore } from '../../stores/auth-store';
import { useCartStore } from '../../stores/cart-store';
import { useToastStore } from '../../stores/toast-store';
import { calculateCartTotals } from '../../utils/cart-math';
import { formatKg } from '../../utils/format';

export function Header() {
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, restaurant, clearAuth } = useAuthStore();
  const cartItems = useCartStore((s) => s.items);
  const pushToast = useToastStore((s) => s.push);

  const totals = calculateCartTotals(cartItems);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local auth even if server session already expired
    }
    clearAuth();
    setMobileOpen(false);
    pushToast({ variant: 'info', title: 'Đã đăng xuất khỏi hệ thống' });
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
      isActive ? 'bg-blue-50 text-primary' : 'text-ink-secondary hover:bg-gray-100 hover:text-ink'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand Logo */}
        <Link
          to="/"
          className="flex items-center gap-1.5 text-xl font-bold tracking-tight text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          aria-label="Trang chủ FreshOrder"
        >
          <span className="text-primary">Fresh</span>
          <span className="text-fresh-green">Order</span>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
          <NavLink to="/products" className={navLinkClass}>
            <Package className="h-4 w-4" aria-hidden="true" />
            Danh mục sỉ
          </NavLink>

          {user?.role === 'restaurant' && (
            <>
              <NavLink to="/orders" className={navLinkClass}>
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                Đơn hàng
              </NavLink>
              <NavLink to="/orders?tab=debt" className={() =>
                'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-ink-secondary transition-colors hover:bg-gray-100 hover:text-ink'
              }>
                <Wallet className="h-4 w-4" aria-hidden="true" />
                Công nợ
              </NavLink>
            </>
          )}

          {user?.role === 'supplier_admin' && (
            <NavLink to="/admin" className={navLinkClass}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Quản trị NCC
            </NavLink>
          )}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {user?.role !== 'supplier_admin' && (
            <Link
              to="/cart"
              aria-label={`Giỏ hàng: ${totals.itemCount} sản phẩm`}
              className="relative inline-flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-ink transition-shadow hover:shadow-card"
            >
              <ShoppingCart className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Giỏ hàng</span>
              {totals.itemCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-white">
                  {totals.itemCount}
                  <span className="hidden lg:inline">· {formatKg(totals.totalWeightKg)}</span>
                </span>
              )}
            </Link>
          )}

          {user ? (
            <div className="hidden items-center gap-2 md:flex">
              <div className="flex items-center gap-2 rounded-full border border-line bg-gray-50/70 px-3 py-1.5">
                <User className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                <div className="max-w-[160px] truncate text-xs leading-tight">
                  <p className="truncate font-semibold text-ink">
                    {restaurant?.name ?? user.full_name}
                  </p>
                  <p className="truncate text-[11px] text-ink-secondary">
                    {user.role === 'supplier_admin' ? 'Admin NCC' : user.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Đăng xuất"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-medium text-ink-secondary hover:bg-gray-100 hover:text-ink"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden lg:inline">Đăng xuất</span>
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-primary px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              Đăng nhập
            </Link>
          )}

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Menu di động"
          className="border-t border-line bg-white px-4 pb-4 pt-2 md:hidden"
        >
          <div className="flex flex-col gap-1">
            <Link
              to="/products"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-ink hover:bg-gray-50"
            >
              <Package className="h-4 w-4 text-primary" />
              Danh mục sản phẩm sỉ
            </Link>
            {user?.role === 'restaurant' && (
              <>
                <Link
                  to="/orders"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-ink hover:bg-gray-50"
                >
                  <ClipboardList className="h-4 w-4 text-primary" />
                  Lịch sử đơn &amp; Re-order
                </Link>
                <Link
                  to="/orders?tab=debt"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-ink hover:bg-gray-50"
                >
                  <Wallet className="h-4 w-4 text-fresh-green" />
                  Bảng đối soát công nợ
                </Link>
              </>
            )}
            {user?.role === 'supplier_admin' && (
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-ink hover:bg-gray-50"
              >
                <ShieldCheck className="h-4 w-4 text-primary" />
                Quản trị Nhà cung cấp
              </Link>
            )}
            {user && (
              <div className="mt-2 border-t border-line pt-2">
                <p className="px-3 py-1 text-xs text-ink-secondary">
                  Đang đăng nhập: <strong className="text-ink">{restaurant?.name ?? user.full_name}</strong>
                </p>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-danger hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Đăng xuất
                </button>
              </div>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
