import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BellOff,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Wallet,
  X,
} from 'lucide-react';
import { adminApi } from '../../api/admin.api';
import { authApi } from '../../api/auth.api';
import { useAuthStore } from '../../stores/auth-store';
import { useToastStore } from '../../stores/toast-store';
import { playNewOrderChime } from '../../utils/sound';

export function AdminLayout() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const prevPendingRef = useRef<number | null>(null);

  const { user, clearAuth } = useAuthStore();
  const pushToast = useToastStore((s) => s.push);

  // Poll dashboard KPI every 8s to drive live pending-order badge & gentle sound alert
  const { data: dashboard } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => adminApi.getDashboard(),
    refetchInterval: 8_000,
  });

  const pendingCount = dashboard?.kpis.pending_orders ?? 0;
  const lowStockCount = dashboard?.kpis.low_stock_count ?? 0;

  useEffect(() => {
    if (dashboard === undefined) return;
    const current = dashboard.kpis.pending_orders;
    if (prevPendingRef.current !== null && current > prevPendingRef.current) {
      const diff = current - prevPendingRef.current;
      if (soundEnabled) {
        playNewOrderChime();
      }
      pushToast({
        variant: 'info',
        title: `Có ${diff} đơn hàng mới chờ xác nhận!`,
        description: `Tổng cộng hiện có ${current} đơn đang chờ duyệt.`,
      });
    }
    prevPendingRef.current = current;
  }, [dashboard, soundEnabled, pushToast]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore logout network errors
    }
    clearAuth();
    pushToast({ variant: 'info', title: 'Đã đăng xuất khỏi Admin Panel' });
    navigate('/login');
  };

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[44px] items-center justify-between rounded-full px-4 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-blue-50 text-primary'
        : 'text-ink-secondary hover:bg-gray-100 hover:text-ink'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-line/80 px-5">
        <Link to="/admin" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span>
            <span className="text-primary">Fresh</span>
            <span className="text-fresh-green">Order</span>
          </span>
          <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-primary">
            Admin
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="rounded-full p-1.5 text-ink-secondary hover:bg-gray-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Nav Links */}
      <nav aria-label="Điều hướng quản trị nhà cung cấp" className="flex-1 space-y-1 p-3">
        <NavLink
          to="/admin"
          end
          onClick={() => setSidebarOpen(false)}
          className={navItemClass}
        >
          <span className="flex items-center gap-3">
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            Tổng quan
          </span>
        </NavLink>

        <NavLink
          to="/admin/orders"
          onClick={() => setSidebarOpen(false)}
          className={navItemClass}
        >
          <span className="flex items-center gap-3">
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            Đơn hàng
          </span>
          {pendingCount > 0 && (
            <span
              aria-label={`${pendingCount} đơn chờ xác nhận`}
              className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white"
            >
              {pendingCount}
            </span>
          )}
        </NavLink>

        <NavLink
          to="/admin/products"
          onClick={() => setSidebarOpen(false)}
          className={navItemClass}
        >
          <span className="flex items-center gap-3">
            <Package className="h-4 w-4" aria-hidden="true" />
            Sản phẩm &amp; Giá sỉ
          </span>
          {lowStockCount > 0 && (
            <span
              aria-label={`${lowStockCount} sản phẩm sắp hết hàng`}
              className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900"
            >
              {lowStockCount}
            </span>
          )}
        </NavLink>

        <NavLink
          to="/admin/debts"
          onClick={() => setSidebarOpen(false)}
          className={navItemClass}
        >
          <span className="flex items-center gap-3">
            <Wallet className="h-4 w-4" aria-hidden="true" />
            Công nợ &amp; Đối soát
          </span>
        </NavLink>
      </nav>

      {/* Bottom Footer Actions */}
      <div className="space-y-1.5 border-t border-line/80 p-3">
        <Link
          to="/products"
          className="flex min-h-[40px] items-center gap-2.5 rounded-full px-4 text-xs font-medium text-ink-secondary hover:bg-gray-100 hover:text-ink"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Xem B2B Portal nhà hàng
        </Link>

        <div className="flex items-center justify-between rounded-2xl border border-line/70 bg-gray-50/70 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{user?.full_name}</p>
            <p className="truncate text-[11px] text-ink-secondary">FreshOrder Depot</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Đăng xuất"
            className="rounded-full p-2 text-ink-secondary hover:bg-red-50 hover:text-danger"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8F9FA] text-ink print:bg-white">
      {/* Desktop Sticky White Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-line/80 bg-white lg:block print:hidden">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-ink/30 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shadow-search-hover">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line/80 bg-white/95 px-4 backdrop-blur sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Mở menu quản trị"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-sm font-medium text-ink-secondary">
              Hệ thống quản trị kho &amp; đơn hàng B2B
            </p>
          </div>

          <div className="flex items-center gap-2">
            {pendingCount > 0 && (
              <Link
                to="/admin/orders?status=pending"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-danger" aria-hidden="true" />
                {pendingCount} đơn chờ duyệt
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playNewOrderChime();
                pushToast({
                  variant: 'info',
                  title: next ? 'Đã bật âm báo khi có đơn mới' : 'Đã tắt âm báo đơn mới',
                });
              }}
              aria-label={soundEnabled ? 'Tắt âm báo đơn mới' : 'Bật âm báo đơn mới'}
              title={soundEnabled ? 'Âm báo đơn mới: Đang bật' : 'Âm báo đơn mới: Đang tắt'}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                soundEnabled
                  ? 'border-blue-200 bg-blue-50 text-primary'
                  : 'border-line bg-white text-ink-secondary'
              }`}
            >
              {soundEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
