import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Loader2,
  QrCode,
  RotateCcw,
  Truck,
  Wallet,
} from 'lucide-react';
import { debtApi } from '../api/debt.api';
import { ordersApi } from '../api/orders.api';
import { MainLayout } from '../components/layout/MainLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { OrderRowSkeleton } from '../components/ui/Skeleton';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/ui/StatusBadge';
import { ApiClientError } from '../lib/api-client';
import { useCartStore } from '../stores/cart-store';
import { useToastStore } from '../stores/toast-store';
import type { OrderStatus } from '../types/api';
import {
  formatDateTimeVN,
  formatDateVN,
  formatDecimalVN,
  formatKg,
  formatVnd,
  PAYMENT_METHOD_LABELS,
} from '../utils/format';

const STATUS_FILTERS: Array<{ value: '' | OrderStatus; label: string }> = [
  { value: '', label: 'Tất cả' },
  { value: 'pending', label: 'Chờ xác nhận' },
  { value: 'confirmed', label: 'Đã xác nhận' },
  { value: 'delivering', label: 'Đang giao' },
  { value: 'delivered', label: 'Đã giao' },
  { value: 'cancelled', label: 'Đã hủy' },
];

export function OrdersHistoryPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'debt' ? 'debt' : 'orders';
  const [statusFilter, setStatusFilter] = useState<'' | OrderStatus>('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(
    searchParams.get('selected'),
  );
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const replaceFromReorder = useCartStore((s) => s.replaceFromReorder);
  const pushToast = useToastStore((s) => s.push);

  const {
    data: ordersRes,
    isLoading: loadingOrders,
    isError: errorOrders,
    refetch: refetchOrders,
  } = useQuery({
    queryKey: ['my-orders', statusFilter],
    queryFn: () =>
      ordersApi.listMyOrders({
        status: statusFilter || undefined,
        limit: 50,
      }),
    refetchInterval: 10_000,
    enabled: activeTab === 'orders',
  });

  const { data: expandedOrder, isLoading: loadingDetail } = useQuery({
    queryKey: ['order-detail', expandedOrderId],
    queryFn: () => ordersApi.getOrderById(expandedOrderId!),
    enabled: Boolean(expandedOrderId),
  });

  const {
    data: myDebt,
    isLoading: loadingDebt,
    isError: errorDebt,
  } = useQuery({
    queryKey: ['my-debt'],
    queryFn: () => debtApi.getMyDebt(),
    enabled: activeTab === 'debt',
    refetchInterval: 15_000,
  });

  // FR-04 & AT-03: 1-Click Re-order
  const reorderMutation = useMutation({
    mutationFn: (orderId: string) => ordersApi.reorderOrder(orderId),
    onMutate: (orderId) => setReorderingId(orderId),
    onSuccess: (preview) => {
      if (preview.items.every((i) => i.suggested_quantity <= 0)) {
        pushToast({
          variant: 'error',
          title: 'Không thể đặt lại đơn này',
          description: 'Tất cả sản phẩm trong đơn cũ hiện đã hết hàng hoặc ngừng kinh doanh.',
        });
        return;
      }

      replaceFromReorder(preview.items);
      pushToast({
        variant: preview.warnings.length > 0 ? 'warning' : 'success',
        title: `Đã nạp ${preview.summary.available_items + preview.summary.adjusted_items} món từ ${preview.source_order_code}`,
        description:
          preview.warnings.length > 0
            ? 'Đã cập nhật giá mới nhất và điều chỉnh món thiếu tồn.'
            : 'Tất cả món đã sẵn sàng theo giá sỉ mới nhất.',
      });

      navigate('/cart', {
        state: {
          reorderCode: preview.source_order_code,
          reorderWarnings: preview.warnings,
        },
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Đặt lại đơn thất bại',
        description: err instanceof ApiClientError ? err.message : 'Vui lòng thử lại.',
      });
    },
    onSettled: () => setReorderingId(null),
  });

  const setTab = (tab: 'orders' | 'debt') => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'debt') next.set('tab', 'debt');
    else next.delete('tab');
    setSearchParams(next, { replace: true });
  };

  const orders = ordersRes?.data ?? [];

  return (
    <MainLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {activeTab === 'orders' ? 'Lịch sử đơn hàng & Đặt lại nhanh' : 'Bảng đối soát công nợ'}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              {activeTab === 'orders'
                ? 'Theo dõi trạng thái đơn theo thời gian thực và đặt lại đơn cũ chỉ với 1 chạm.'
                : 'Minh bạch tổng nợ, chu kỳ gối đầu 7 ngày và hạn mức còn khả dụng.'}
            </p>
          </div>

          {/* Switcher Tabs */}
          <div className="inline-flex rounded-full border border-line bg-gray-50 p-1">
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors ${
                activeTab === 'orders'
                  ? 'bg-white text-primary shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              Đơn hàng
            </button>
            <button
              type="button"
              onClick={() => setTab('debt')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors ${
                activeTab === 'debt'
                  ? 'bg-white text-primary shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              Công nợ 7 ngày
            </button>
          </div>
        </div>

        {activeTab === 'orders' ? (
          <>
            {/* Status Filter Chips */}
            <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái đơn">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.value || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(f.value)}
                  aria-pressed={statusFilter === f.value}
                  className={`min-h-[38px] rounded-full border px-4 text-sm font-medium transition-colors ${
                    statusFilter === f.value
                      ? 'border-primary bg-blue-50 text-primary'
                      : 'border-line bg-white text-ink-secondary hover:bg-gray-50 hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Orders List */}
            <div className="mt-6 space-y-4">
              {loadingOrders ? (
                <>
                  <OrderRowSkeleton />
                  <OrderRowSkeleton />
                  <OrderRowSkeleton />
                </>
              ) : errorOrders ? (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
                  <AlertCircle className="mx-auto h-7 w-7 text-danger" />
                  <p className="mt-2 font-semibold text-ink">Không thể tải lịch sử đơn hàng</p>
                  <button
                    type="button"
                    onClick={() => void refetchOrders()}
                    className="mt-3 min-h-[40px] rounded-full bg-primary px-5 text-sm font-medium text-white"
                  >
                    Thử lại
                  </button>
                </div>
              ) : orders.length === 0 ? (
                <EmptyState
                  title="Chưa có đơn hàng nào"
                  description="Các đơn hàng bạn đặt sẽ hiển thị tại đây cùng nút Đặt lại đơn cũ chỉ 1 chạm."
                  action={
                    <Link
                      to="/products"
                      className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-6 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Đặt đơn đầu tiên
                    </Link>
                  }
                />
              ) : (
                orders.map((order) => {
                  const isExpanded = expandedOrderId === order.id;
                  const isReordering = reorderingId === order.id;
                  const showPayQrButton =
                    order.payment_method === 'vietqr' &&
                    order.payment_status === 'unpaid' &&
                    order.status !== 'cancelled';

                  return (
                    <article
                      key={order.id}
                      className="overflow-hidden rounded-2xl border border-line bg-white shadow-card transition-shadow hover:shadow-search"
                    >
                      <div className="p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h2 className="text-lg font-bold text-ink">{order.order_code}</h2>
                              <OrderStatusBadge status={order.status} />
                              <PaymentStatusBadge status={order.payment_status} />
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              Đặt lúc {formatDateTimeVN(order.created_at)} ·{' '}
                              {PAYMENT_METHOD_LABELS[order.payment_method]}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="text-xl font-bold text-ink">
                              {formatVnd(order.total_amount)}
                            </p>
                            <p className="flex items-center justify-end gap-1 text-xs text-ink-secondary">
                              <Truck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              {formatKg(order.total_weight_kg)} · {order.item_count ?? '—'} món
                            </p>
                          </div>
                        </div>

                        {/* Meta row + Actions */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3.5">
                          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              Giao: <strong className="text-ink">{formatDateVN(order.delivery_date)}</strong> ({order.delivery_slot})
                            </span>
                            {order.cancel_reason && (
                              <span className="text-danger">
                                Lý do hủy: <strong>{order.cancel_reason}</strong>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {showPayQrButton && (
                              <Link
                                to={`/payment/${order.id}`}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-primary bg-blue-50 px-4 text-xs font-semibold text-primary hover:bg-blue-100"
                              >
                                <QrCode className="h-4 w-4" aria-hidden="true" />
                                Thanh toán VietQR
                              </Link>
                            )}

                            <button
                              type="button"
                              disabled={isReordering}
                              onClick={() => reorderMutation.mutate(order.id)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                            >
                              {isReordering ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              Đặt lại đơn này
                            </button>

                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-line bg-white px-3.5 text-xs font-medium text-ink-secondary hover:bg-gray-50 hover:text-ink"
                            >
                              Chi tiết
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Expanded Order Detail */}
                      {isExpanded && (
                        <div className="border-t border-line bg-gray-50/70 px-5 py-4">
                          {loadingDetail || !expandedOrder || expandedOrder.id !== order.id ? (
                            <p className="py-3 text-sm text-ink-secondary">Đang tải chi tiết món...</p>
                          ) : (
                            <div className="space-y-3">
                              <div className="overflow-x-auto">
                                <table className="w-full min-w-[480px] text-left text-sm">
                                  <thead>
                                    <tr className="border-b border-line text-xs uppercase text-ink-secondary">
                                      <th className="py-2 font-medium">Sản phẩm</th>
                                      <th className="py-2 text-right font-medium">Số lượng</th>
                                      <th className="py-2 text-right font-medium">Đơn giá lúc đặt</th>
                                      <th className="py-2 text-right font-medium">Thành tiền</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-line/60">
                                    {expandedOrder.items.map((item) => (
                                      <tr key={item.id}>
                                        <td className="py-2.5">
                                          <p className="font-medium text-ink">{item.product_name}</p>
                                          <p className="text-xs text-ink-secondary">{item.product_sku}</p>
                                        </td>
                                        <td className="py-2.5 text-right text-ink">
                                          {formatDecimalVN(item.quantity)} {item.product_unit}
                                        </td>
                                        <td className="py-2.5 text-right text-ink-secondary">
                                          {formatVnd(item.unit_price)}
                                        </td>
                                        <td className="py-2.5 text-right font-semibold text-ink">
                                          {formatVnd(item.line_total)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                              {expandedOrder.note && (
                                <p className="rounded-xl border border-line/80 bg-white px-3.5 py-2.5 text-xs text-ink-secondary">
                                  <strong className="text-ink">Ghi chú:</strong> {expandedOrder.note}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </>
        ) : (
          /* My Debt Tab (FR-10, AT-07) */
          <div className="mt-6">
            {loadingDebt ? (
              <div className="space-y-4">
                <OrderRowSkeleton />
                <OrderRowSkeleton />
              </div>
            ) : errorDebt || !myDebt ? (
              <EmptyState
                title="Không tải được dữ liệu công nợ"
                description="Vui lòng thử tải lại trang hoặc liên hệ bộ phận kế toán FreshOrder Depot."
              />
            ) : (
              <div className="space-y-6">
                {/* 4 KPI Summary Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
                    <p className="text-xs font-medium text-ink-secondary">Tổng công nợ đã giao</p>
                    <p className="mt-2 text-2xl font-bold text-ink">
                      {formatVnd(myDebt.summary.total_debt)}
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {myDebt.summary.unpaid_delivered_orders_count} đơn chưa tất toán
                    </p>
                  </div>

                  <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5 shadow-card">
                    <p className="text-xs font-medium text-primary">Công nợ chu kỳ 7 ngày gần nhất</p>
                    <p className="mt-2 text-2xl font-bold text-primary">
                      {formatVnd(myDebt.summary.current_week_debt)}
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Khớp 100% đơn công nợ đã giao trong 7 ngày
                    </p>
                  </div>

                  <div className="rounded-2xl border border-red-200 bg-red-50/40 p-5 shadow-card">
                    <p className="text-xs font-medium text-danger">Nợ quá hạn thanh toán</p>
                    <p className="mt-2 text-2xl font-bold text-danger">
                      {formatVnd(myDebt.summary.overdue_debt)}
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Kỳ hạn: {myDebt.summary.debt_term_days} ngày từ ngày giao
                    </p>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-card">
                    <p className="text-xs font-medium text-emerald-800">Hạn mức còn khả dụng</p>
                    <p className="mt-2 text-2xl font-bold text-success">
                      {formatVnd(myDebt.summary.available_credit)}
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Hạn mức cấp: {formatVnd(myDebt.summary.credit_limit)}
                    </p>
                  </div>
                </div>

                {/* Orders Table */}
                {myDebt.orders.length === 0 ? (
                  <EmptyState
                    title="Chưa có đơn hàng công nợ nào"
                    description={
                      myDebt.summary.credit_limit > 0
                        ? 'Bạn có thể chọn phương thức Công nợ gối đầu 7 ngày khi thanh toán.'
                        : 'Nhà hàng hiện chưa đăng ký hạn mức công nợ 7 ngày.'
                    }
                  />
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                    <div className="border-b border-line px-5 py-4">
                      <h2 className="text-base font-bold text-ink">Chi tiết các đơn công nợ</h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <thead className="bg-gray-50 text-xs uppercase text-ink-secondary">
                          <tr>
                            <th className="px-5 py-3 font-medium">Mã đơn</th>
                            <th className="px-4 py-3 font-medium">Ngày giao</th>
                            <th className="px-4 py-3 font-medium">Hạn thanh toán</th>
                            <th className="px-4 py-3 font-medium">Trạng thái</th>
                            <th className="px-4 py-3 text-right font-medium">Tổng đơn</th>
                            <th className="px-4 py-3 text-right font-medium">Đã trả</th>
                            <th className="px-5 py-3 text-right font-medium">Còn nợ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line/70">
                          {myDebt.orders.map((o) => (
                            <tr key={o.order_id} className="hover:bg-gray-50/60">
                              <td className="px-5 py-3.5 font-semibold text-ink">{o.order_code}</td>
                              <td className="px-4 py-3.5 text-ink-secondary">
                                {formatDateVN(o.delivered_at ?? o.delivery_date)}
                              </td>
                              <td className="px-4 py-3.5">
                                <span className={o.is_overdue ? 'font-semibold text-danger' : 'text-ink-secondary'}>
                                  {formatDateVN(o.due_date)}
                                  {o.is_overdue && ' (Quá hạn)'}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <OrderStatusBadge status={o.status} />
                              </td>
                              <td className="px-4 py-3.5 text-right text-ink">
                                {formatVnd(o.total_amount)}
                              </td>
                              <td className="px-4 py-3.5 text-right text-success">
                                {formatVnd(o.paid_amount)}
                              </td>
                              <td className="px-5 py-3.5 text-right font-bold text-ink">
                                {formatVnd(o.remaining_debt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
