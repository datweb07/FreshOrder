import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  Search,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../api/admin.api';
import { DeliverySlipModal } from '../../components/admin/DeliverySlipModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/ui/StatusBadge';
import { ApiClientError } from '../../lib/api-client';
import { useToastStore } from '../../stores/toast-store';
import type { OrderStatus } from '../../types/api';
import {
  formatDateTimeVN,
  formatDateVN,
  formatDecimalVN,
  formatKg,
  formatVnd,
  PAYMENT_METHOD_LABELS,
} from '../../utils/format';

const STATUS_TABS: Array<{ value: '' | OrderStatus; label: string }> = [
  { value: '', label: 'Tất cả' },
  { value: 'pending', label: 'Chờ xác nhận' },
  { value: 'confirmed', label: 'Đã xác nhận' },
  { value: 'delivering', label: 'Đang giao' },
  { value: 'delivered', label: 'Đã giao' },
  { value: 'cancelled', label: 'Đã hủy' },
];

export function AdminOrdersPage() {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = (searchParams.get('status') ?? '') as '' | OrderStatus;

  const [searchInput, setSearchInput] = useState('');
  const [deliveryDateFilter, setDeliveryDateFilter] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  // Cancel modal state
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Print slip modal state
  const [printSlipOpen, setPrintSlipOpen] = useState(false);

  const pushToast = useToastStore((s) => s.push);

  const {
    data: ordersRes,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['admin-orders', statusFilter, searchInput.trim(), deliveryDateFilter],
    queryFn: () =>
      adminApi.listOrders({
        status: statusFilter || undefined,
        q: searchInput.trim() || undefined,
        delivery_date: deliveryDateFilter || undefined,
        limit: 50,
      }),
    refetchInterval: 8_000,
  });

  const {
    data: orderDetail,
    isLoading: loadingDetail,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['admin-order-detail', selectedOrderId],
    queryFn: () => adminApi.getOrderDetail(selectedOrderId!),
    enabled: Boolean(selectedOrderId),
  });

  const handleMutationConflict = (err: unknown) => {
    if (
      err instanceof ApiClientError &&
      (err.code === 'ORDER_VERSION_CONFLICT' || err.code === 'INVALID_STATUS_TRANSITION')
    ) {
      setConflictBanner(
        'Đơn hàng vừa được thay đổi trạng thái bởi người dùng khác. Hệ thống đã tự động tải lại dữ liệu mới nhất!',
      );
      pushToast({
        variant: 'warning',
        title: 'Phát hiện xung đột cập nhật đơn hàng',
        description: err.message,
      });
      void refetchDetail();
      void refetch();
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      return;
    }

    pushToast({
      variant: 'error',
      title: 'Thao tác thất bại',
      description: err instanceof ApiClientError ? err.message : 'Vui lòng thử lại.',
    });
  };

  const statusMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      status: 'confirmed' | 'delivering' | 'delivered';
      expected_version: number;
    }) =>
      adminApi.updateOrderStatus(payload.id, {
        status: payload.status,
        expected_version: payload.expected_version,
      }),
    onSuccess: (updated) => {
      setConflictBanner(null);
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-order-detail', updated.id] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void qc.invalidateQueries({ queryKey: ['admin-debts'] });
      pushToast({
        variant: 'success',
        title: `Đã cập nhật trạng thái đơn ${updated.order_code}`,
      });
    },
    onError: handleMutationConflict,
  });

  const cancelMutation = useMutation({
    mutationFn: (payload: { id: string; reason: string; expected_version: number }) =>
      adminApi.cancelOrder(payload.id, {
        reason: payload.reason,
        expected_version: payload.expected_version,
      }),
    onSuccess: (res) => {
      setConflictBanner(null);
      setCancelOpen(false);
      setCancelReason('');
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-order-detail', res.order.id] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      pushToast({
        variant: 'success',
        title: res.already_cancelled
          ? `Đơn ${res.order.order_code} đã được hủy trước đó`
          : `Đã hủy đơn ${res.order.order_code} và hoàn kho tự động`,
      });
    },
    onError: handleMutationConflict,
  });

  const markPaidMutation = useMutation({
    mutationFn: (id: string) => adminApi.markOrderPaid(id),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-order-detail', res.order_id] });
      void qc.invalidateQueries({ queryKey: ['admin-debts'] });
      pushToast({
        variant: 'success',
        title: `Đã xác nhận thu tiền đơn ${res.order_code}`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Không thể xác nhận thanh toán',
        description: err instanceof ApiClientError ? err.message : 'Vui lòng thử lại.',
      });
    },
  });

  const setStatusTab = (val: '' | OrderStatus) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set('status', val);
    else next.delete('status');
    setSearchParams(next, { replace: true });
  };

  const orders = ordersRes?.data ?? [];

  return (
    <>
      <div className="mx-auto max-w-7xl space-y-5 print:hidden">
        {/* Page Title */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">Quản lý đơn hàng B2B</h1>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Duyệt đơn, điều phối giao hàng, hủy kèm lý do hoàn kho và in phiếu xuất kho QR.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-gray-50"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin text-primary' : ''}`} />
            Tải mới
          </button>
        </div>

        {/* Filters Toolbar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc trạng thái đơn">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                onClick={() => setStatusTab(tab.value)}
                aria-pressed={statusFilter === tab.value}
                className={`min-h-[36px] rounded-full border px-3.5 text-xs font-semibold transition-colors ${statusFilter === tab.value
                    ? 'border-primary bg-blue-50 text-primary'
                    : 'border-line bg-white text-ink-secondary hover:bg-gray-50 hover:text-ink'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex min-h-[42px] flex-1 items-center rounded-full border border-line bg-white px-3.5 focus-within:border-primary">
              <Search className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              <label htmlFor="admin-order-search" className="sr-only">
                Tìm mã đơn, tên nhà hàng hoặc số điện thoại
              </label>
              <input
                id="admin-order-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm mã đơn (FO-1005), tên nhà hàng, SĐT..."
                className="mx-2 flex-1 bg-transparent text-sm text-ink focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="admin-order-date" className="text-xs font-medium text-ink-secondary">
                Ngày giao:
              </label>
              <input
                id="admin-order-date"
                type="date"
                value={deliveryDateFilter}
                onChange={(e) => setDeliveryDateFilter(e.target.value)}
                className="min-h-[42px] rounded-full border border-line bg-white px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
              {deliveryDateFilter && (
                <button
                  type="button"
                  onClick={() => setDeliveryDateFilter('')}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Xóa
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Orders Table */}
        <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
          {isLoading ? (
            <div className="space-y-3 p-5 animate-pulse">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 rounded-xl bg-gray-100" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Không có đơn hàng nào khớp bộ lọc"
                description="Thử chọn trạng thái 'Tất cả' hoặc xóa từ khóa tìm kiếm."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-line bg-gray-50 text-xs uppercase text-ink-secondary">
                  <tr>
                    <th className="px-5 py-3 font-medium">Mã đơn</th>
                    <th className="px-4 py-3 font-medium">Nhà hàng</th>
                    <th className="px-4 py-3 font-medium">Lịch giao</th>
                    <th className="px-4 py-3 text-right font-medium">Khối lượng / Tổng</th>
                    <th className="px-4 py-3 font-medium">Thanh toán</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-5 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {orders.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => {
                        setSelectedOrderId(o.id);
                        setConflictBanner(null);
                        setCancelOpen(false);
                      }}
                      className={`cursor-pointer transition-colors hover:bg-blue-50/40 ${selectedOrderId === o.id ? 'bg-blue-50/60' : ''
                        }`}
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-mono font-bold text-ink">{o.order_code}</p>
                        <p className="text-[11px] text-ink-secondary">
                          {formatDateTimeVN(o.created_at)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-ink">{o.restaurant_name}</p>
                        <p className="text-xs text-ink-secondary">{o.restaurant_phone}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-ink">{formatDateVN(o.delivery_date)}</p>
                        <p className="text-xs text-ink-secondary">{o.delivery_slot}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <p className="font-bold text-ink">{formatVnd(o.total_amount)}</p>
                        <p className="text-xs text-ink-secondary">
                          {formatKg(o.total_weight_kg)} · {o.item_count} món
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium uppercase text-ink-secondary">
                          {o.payment_method}
                        </p>
                        <div className="mt-1">
                          <PaymentStatusBadge status={o.payment_status} />
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <OrderStatusBadge status={o.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrderId(o.id);
                            setConflictBanner(null);
                            setCancelOpen(false);
                          }}
                          className="rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-blue-50"
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Slide-over Order Detail Drawer */}
        {selectedOrderId && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết đơn hàng"
            className="fixed inset-0 z-40 flex justify-end bg-ink/30 backdrop-blur-[1px]"
          >
            <div className="fixed inset-0" onClick={() => setSelectedOrderId(null)} />
            <div className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-search-hover">
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-line px-6 py-4">
                <div>
                  <h2 className="text-lg font-bold text-ink">
                    {orderDetail ? `Đơn hàng ${orderDetail.order_code}` : 'Đang tải chi tiết...'}
                  </h2>
                  {orderDetail && (
                    <p className="text-xs text-ink-secondary">
                      Phiên bản #{orderDetail.version} · Đặt lúc {formatDateTimeVN(orderDetail.created_at)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {orderDetail && (
                    <button
                      type="button"
                      onClick={() => setPrintSlipOpen(true)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold text-ink hover:bg-gray-50"
                    >
                      <Printer className="h-4 w-4 text-primary" aria-hidden="true" />
                      In phiếu xuất kho
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedOrderId(null)}
                    aria-label="Đóng chi tiết đơn"
                    className="rounded-full p-2 text-ink-secondary hover:bg-gray-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {conflictBanner && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>{conflictBanner}</span>
                  </div>
                )}

                {loadingDetail || !orderDetail ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                ) : (
                  <>
                    {/* Status badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <OrderStatusBadge status={orderDetail.status} />
                        <PaymentStatusBadge status={orderDetail.payment_status} />
                      </div>
                      <span className="text-xs font-medium text-ink-secondary">
                        {PAYMENT_METHOD_LABELS[orderDetail.payment_method]}
                      </span>
                    </div>

                    {/* Restaurant Info */}
                    <div className="rounded-2xl border border-line/80 bg-gray-50/70 p-4 text-sm">
                      <p className="font-bold text-ink">{orderDetail.restaurant_name}</p>
                      <p className="mt-1 flex items-start gap-1.5 text-xs text-ink-secondary">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {orderDetail.restaurant_address}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        {orderDetail.restaurant_contact_name} - {orderDetail.restaurant_phone}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        Giao: <strong className="text-ink">{formatDateVN(orderDetail.delivery_date)}</strong> ({orderDetail.delivery_slot})
                      </p>
                    </div>

                    {orderDetail.note && (
                      <div className="rounded-xl border border-blue-200 bg-blue-50/50 px-3.5 py-2.5 text-xs text-ink">
                        <strong>Ghi chú nhà hàng:</strong> {orderDetail.note}
                      </div>
                    )}

                    {orderDetail.cancel_reason && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                        <strong>Lý do hủy đơn:</strong> {orderDetail.cancel_reason}
                      </div>
                    )}

                    {/* Line items */}
                    <div>
                      <h3 className="text-sm font-bold text-ink">
                        Chi tiết sản phẩm ({orderDetail.items.length} món ·{' '}
                        {formatKg(orderDetail.total_weight_kg)})
                      </h3>
                      <div className="mt-2.5 overflow-hidden rounded-2xl border border-line">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="bg-gray-50 text-xs text-ink-secondary">
                            <tr>
                              <th className="px-3.5 py-2.5 font-medium">Sản phẩm</th>
                              <th className="px-3 py-2.5 text-right font-medium">SL</th>
                              <th className="px-3.5 py-2.5 text-right font-medium">Thành tiền</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line/60">
                            {orderDetail.items.map((item) => (
                              <tr key={item.id}>
                                <td className="px-3.5 py-2.5">
                                  <p className="font-medium text-ink">{item.product_name}</p>
                                  <p className="text-[11px] text-ink-secondary">
                                    {formatVnd(item.unit_price)}/{item.product_unit}
                                  </p>
                                </td>
                                <td className="px-3 py-2.5 text-right font-medium text-ink">
                                  {formatDecimalVN(item.quantity)} {item.product_unit}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-semibold text-ink">
                                  {formatVnd(item.line_total)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="border-t border-line bg-gray-50/80">
                            <tr>
                              <td colSpan={2} className="px-3.5 py-3 font-semibold text-ink">
                                Tổng giá trị đơn hàng
                              </td>
                              <td className="px-3.5 py-3 text-right text-base font-bold text-primary">
                                {formatVnd(orderDetail.total_amount)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    {/* Mandatory Cancel Reason Inline Form (FR-08, FR-09) */}
                    {cancelOpen && (
                      <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4">
                        <label htmlFor="cancel-reason-input" className="block text-sm font-bold text-red-900">
                          Nhập lý do hủy / từ chối đơn (bắt buộc) *
                        </label>
                        <p className="mt-0.5 text-xs text-red-800">
                          Khi xác nhận hủy, toàn bộ tồn kho của đơn này sẽ được hoàn lại tự động theo
                          giao dịch ACID.
                        </p>
                        <textarea
                          id="cancel-reason-input"
                          rows={3}
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="VD: Khách báo hủy do đóng bếp đột xuất / Hết nguồn hàng chuẩn VietGAP..."
                          className="mt-2.5 block w-full rounded-xl border border-red-200 bg-white p-3 text-sm text-ink focus:border-danger focus:outline-none"
                        />
                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCancelOpen(false);
                              setCancelReason('');
                            }}
                            className="min-h-[38px] rounded-full border border-line bg-white px-4 text-xs font-medium text-ink"
                          >
                            Đóng
                          </button>
                          <button
                            type="button"
                            disabled={cancelReason.trim().length < 3 || cancelMutation.isPending}
                            onClick={() =>
                              cancelMutation.mutate({
                                id: orderDetail.id,
                                reason: cancelReason.trim(),
                                expected_version: orderDetail.version,
                              })
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-danger px-4 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
                          >
                            {cancelMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Xác nhận hủy &amp; hoàn kho
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Sticky Action Bar inside Drawer */}
              {orderDetail && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-gray-50/70 px-6 py-4">
                  <div className="flex flex-wrap gap-2">
                    {orderDetail.status === 'pending' && (
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: orderDetail.id,
                            status: 'confirmed',
                            expected_version: orderDetail.version,
                          })
                        }
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Duyệt đơn (Đã xác nhận)
                      </button>
                    )}

                    {orderDetail.status === 'confirmed' && (
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: orderDetail.id,
                            status: 'delivering',
                            expected_version: orderDetail.version,
                          })
                        }
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-fresh-carrot px-5 text-xs font-semibold text-white shadow-sm hover:bg-orange-600 disabled:opacity-60"
                      >
                        <Truck className="h-4 w-4" aria-hidden="true" />
                        Chuyển Đang giao
                      </button>
                    )}

                    {orderDetail.status === 'delivering' && (
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: orderDetail.id,
                            status: 'delivered',
                            expected_version: orderDetail.version,
                          })
                        }
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-success px-5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Xác nhận Đã giao
                      </button>
                    )}

                    {orderDetail.payment_status === 'unpaid' &&
                      orderDetail.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={markPaidMutation.isPending}
                          onClick={() => markPaidMutation.mutate(orderDetail.id)}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-emerald-400 bg-white px-4 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
                        >
                          <Banknote className="h-4 w-4" aria-hidden="true" />
                          Xác nhận đã thu tiền
                        </button>
                      )}
                  </div>

                  {orderDetail.status !== 'delivered' && orderDetail.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => setCancelOpen(true)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-red-300 bg-white px-4 text-xs font-semibold text-danger hover:bg-red-50"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Hủy đơn
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Printable Delivery Slip Modal with QR (outside print:hidden wrapper) */}
      {printSlipOpen && orderDetail && (
        <DeliverySlipModal order={orderDetail} onClose={() => setPrintSlipOpen(false)} />
      )}
    </>
  );
}
