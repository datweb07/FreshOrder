import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Info,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react';
import { catalogApi } from '../api/catalog.api';
import { MainLayout } from '../components/layout/MainLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { useAuthStore } from '../stores/auth-store';
import { useCartStore } from '../stores/cart-store';
import { useToastStore } from '../stores/toast-store';
import {
  calculateCartTotals,
  calculateLineTotal,
  calculateLineWeightKg,
} from '../utils/cart-math';
import { formatDecimalVN, formatKg, formatVnd } from '../utils/format';

export function CartPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const reorderState = location.state as
    | { reorderCode?: string; reorderWarnings?: string[] }
    | null;

  const user = useAuthStore((s) => s.user);
  const { items, updateQuantity, removeItem, clearCart, syncStockAndPrices } = useCartStore();
  const pushToast = useToastStore((s) => s.push);

  // Sync live prices & stock whenever user opens Cart
  const { data: liveCatalog } = useQuery({
    queryKey: ['products-cart-sync'],
    queryFn: () => catalogApi.getProducts({ limit: 100 }),
    enabled: items.length > 0,
    refetchInterval: 8_000,
  });

  useEffect(() => {
    if (liveCatalog?.data) {
      syncStockAndPrices(liveCatalog.data);
    }
  }, [liveCatalog, syncStockAndPrices]);

  const totals = calculateCartTotals(items);
  const overflowingItems = items.filter((i) => i.quantity > i.stock_qty);
  const belowMinItems = items.filter((i) => i.quantity < i.min_order_qty);
  const hasBlockers = overflowingItems.length > 0 || belowMinItems.length > 0;

  const handleAdjustAllToStock = () => {
    for (const item of overflowingItems) {
      if (item.stock_qty <= 0) {
        removeItem(item.product_id);
      } else {
        updateQuantity(item.product_id, item.stock_qty);
      }
    }
    pushToast({
      variant: 'success',
      title: 'Đã tự động điều chỉnh giỏ hàng theo tồn kho khả dụng',
    });
  };

  const handleProceedCheckout = () => {
    if (hasBlockers) {
      pushToast({
        variant: 'warning',
        title: 'Vui lòng điều chỉnh các sản phẩm vượt tồn hoặc dưới mức tối thiểu trước khi đặt hàng',
      });
      return;
    }
    if (!user) {
      navigate('/login', { state: { from: '/checkout' } });
      return;
    }
    navigate('/checkout');
  };

  return (
    <MainLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Giỏ hàng B2B
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Nhập số lượng thập phân (VD: 3,5 kg), tự động tính thành tiền &amp; tổng tải trọng xe
              tải.
            </p>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearCart();
                pushToast({ variant: 'info', title: 'Đã làm trống giỏ hàng' });
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line px-4 text-sm font-medium text-ink-secondary hover:bg-red-50 hover:text-danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Xóa tất cả
            </button>
          )}
        </div>

        {/* Re-order warnings banner (FR-04 / AT-03) */}
        {reorderState?.reorderCode && (
          <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-sm">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-semibold text-ink">
                  Đã nạp lại sản phẩm từ đơn {reorderState.reorderCode} theo giá sỉ mới nhất
                </p>
                {reorderState.reorderWarnings && reorderState.reorderWarnings.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                    {reorderState.reorderWarnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Overflow warning summary */}
        {overflowingItems.length > 0 && (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Có {overflowingItems.length} sản phẩm đang vượt tồn kho thực tế
                </p>
                <p className="text-xs text-red-800">
                  Hãy giảm số lượng hoặc nhấn nút bên cạnh để hệ thống tự khớp theo tồn còn lại.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleAdjustAllToStock}
              className="min-h-[40px] rounded-full bg-danger px-4 text-xs font-semibold text-white hover:bg-red-600"
            >
              Điều chỉnh theo tồn kho
            </button>
          </div>
        )}

        {items.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              title="Giỏ hàng đang trống"
              description="Hãy chọn rau củ, nấm, thịt sạch từ danh mục giá sỉ hoặc đặt lại nhanh từ lịch sử đơn hàng."
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  <Link
                    to="/products"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    Duyệt danh mục sỉ
                  </Link>
                  {user?.role === 'restaurant' && (
                    <Link
                      to="/orders"
                      className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-white px-6 text-sm font-medium text-ink hover:bg-gray-50"
                    >
                      Đặt lại từ đơn cũ
                    </Link>
                  )}
                </div>
              }
            />
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Cart Items List */}
            <div className="space-y-3 lg:col-span-2">
              {items.map((item) => {
                const lineTotal = calculateLineTotal(item.quantity, item.price);
                const lineKg = calculateLineWeightKg(item.quantity, item.weight_kg_per_unit);
                const isOver = item.quantity > item.stock_qty;
                const isBelowMin = item.quantity < item.min_order_qty;

                return (
                  <article
                    key={item.product_id}
                    className={`rounded-2xl border bg-white p-4 shadow-card transition-colors ${
                      isOver ? 'border-red-300 bg-red-50/30' : 'border-line/90'
                    }`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <Link
                        to={`/products/${item.product_id}`}
                        className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-line/60 bg-gray-50"
                      >
                        <img
                          src={
                            item.image_url ??
                            'https://placehold.co/240x180/F8F9FA/5F6368?text=FreshOrder'
                          }
                          alt={item.name}
                          width={96}
                          height={80}
                          className="h-full w-full object-cover"
                        />
                      </Link>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/products/${item.product_id}`}
                              className="font-semibold text-ink hover:text-primary"
                            >
                              {item.name}
                            </Link>
                            <p className="text-xs text-ink-secondary">
                              {item.sku} · {formatVnd(item.price)}/{item.unit}
                              {item.unit !== 'kg' && (
                                <span> (1 {item.unit} = {formatKg(item.weight_kg_per_unit)})</span>
                              )}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(item.product_id)}
                            aria-label={`Xóa ${item.name} khỏi giỏ hàng`}
                            className="rounded-full p-2 text-ink-secondary hover:bg-red-50 hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <QuantityStepper
                              value={item.quantity}
                              min={item.min_order_qty}
                              step={item.unit === 'kg' ? 0.5 : 1}
                              unit={item.unit}
                              productName={item.name}
                              onChange={(next) => updateQuantity(item.product_id, next)}
                            />
                            <span className="text-xs text-ink-secondary">
                              Tồn kho: <strong>{formatDecimalVN(item.stock_qty)} {item.unit}</strong>
                            </span>
                          </div>

                          <div className="text-right">
                            <p className="text-base font-bold text-ink">{formatVnd(lineTotal)}</p>
                            <p className="text-xs text-ink-secondary">
                              Trọng lượng: {formatKg(lineKg)}
                            </p>
                          </div>
                        </div>

                        {isOver && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">
                            <span>
                              Vượt tồn kho khả dụng (còn {formatDecimalVN(item.stock_qty)}{' '}
                              {item.unit})!
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                item.stock_qty > 0
                                  ? updateQuantity(item.product_id, item.stock_qty)
                                  : removeItem(item.product_id)
                              }
                              className="font-semibold text-danger underline"
                            >
                              {item.stock_qty > 0
                                ? `Đặt về ${formatDecimalVN(item.stock_qty)} ${item.unit}`
                                : 'Bỏ món hết hàng'}
                            </button>
                          </div>
                        )}

                        {isBelowMin && (
                          <p className="mt-2 text-xs font-medium text-amber-800">
                            Số lượng đặt tối thiểu là {formatDecimalVN(item.min_order_qty)}{' '}
                            {item.unit}.
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Summary Sidebar */}
            <aside className="lg:col-span-1">
              <div className="sticky top-24 rounded-3xl border border-line bg-white p-6 shadow-card">
                <h2 className="text-lg font-bold text-ink">Tóm tắt đơn hàng</h2>

                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-ink-secondary">Số dòng sản phẩm</dt>
                    <dd className="font-semibold text-ink">{totals.itemCount} món</dd>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-blue-50/70 px-3.5 py-2.5">
                    <dt className="flex items-center gap-1.5 font-medium text-primary">
                      <Truck className="h-4 w-4" aria-hidden="true" />
                      Tổng trọng lượng xe tải
                    </dt>
                    <dd className="text-base font-bold text-primary">
                      {formatKg(totals.totalWeightKg)}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between border-t border-line pt-3">
                    <dt className="font-semibold text-ink">Tổng tiền thanh toán</dt>
                    <dd className="text-2xl font-bold text-ink">{formatVnd(totals.totalAmount)}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  disabled={hasBlockers}
                  onClick={handleProceedCheckout}
                  className="mt-6 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-ink-secondary"
                >
                  {user ? 'Tiến hành đặt hàng' : 'Đăng nhập để đặt hàng'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <Link
                  to="/products"
                  className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center rounded-full border border-line text-sm font-medium text-ink-secondary hover:bg-gray-50 hover:text-ink"
                >
                  Tiếp tục chọn thêm sản phẩm
                </Link>
              </div>
            </aside>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
