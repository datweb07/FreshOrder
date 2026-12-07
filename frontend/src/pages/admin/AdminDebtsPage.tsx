import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CalendarRange,
  Download,
  Loader2,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { adminApi } from '../../api/admin.api';
import { EmptyState } from '../../components/ui/EmptyState';
import { OrderStatusBadge } from '../../components/ui/StatusBadge';
import { ApiClientError } from '../../lib/api-client';
import { useToastStore } from '../../stores/toast-store';
import { formatDateTimeVN, formatDateVN, formatVnd } from '../../utils/format';

export function AdminDebtsPage() {
  const qc = useQueryClient();
  const [searchQ, setSearchQ] = useState('');
  const [onlyWithDebt, setOnlyWithDebt] = useState(false);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Payment recording modal state
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'bank_transfer' | 'cash' | 'vietqr'>('bank_transfer');
  const [payOrderId, setPayOrderId] = useState('');
  const [payNote, setPayNote] = useState('');

  const pushToast = useToastStore((s) => s.push);

  const { data: debtsRes, isLoading } = useQuery({
    queryKey: ['admin-debts', searchQ.trim(), onlyWithDebt],
    queryFn: () =>
      adminApi.listDebts({
        q: searchQ.trim() || undefined,
        only_with_debt: onlyWithDebt,
      }),
    refetchInterval: 15_000,
  });

  const { data: detail, isLoading: loadingDetail } = useQuery({
    queryKey: ['admin-debt-detail', selectedRestaurantId],
    queryFn: () => adminApi.getRestaurantDebtDetail(selectedRestaurantId!),
    enabled: Boolean(selectedRestaurantId),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: () =>
      adminApi.recordDebtPayment(selectedRestaurantId!, {
        amount: Math.round(Number(payAmount)),
        method: payMethod,
        order_id: payOrderId || undefined,
        note: payNote.trim() || undefined,
      }),
    onSuccess: (res) => {
      setPayModalOpen(false);
      setPayAmount('');
      setPayOrderId('');
      setPayNote('');
      void qc.invalidateQueries({ queryKey: ['admin-debts'] });
      void qc.invalidateQueries({ queryKey: ['admin-debt-detail', selectedRestaurantId] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      pushToast({
        variant: 'success',
        title: `Đã ghi nhận thu công nợ ${formatVnd(res.paid_amount)}`,
        description: `Phân bổ thành công cho ${res.allocations.length} đơn hàng.`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Ghi nhận thanh toán thất bại',
        description: err instanceof ApiClientError ? err.message : 'Vui lòng kiểm tra lại số tiền.',
      });
    },
  });

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      await adminApi.downloadDebtsCsv();
      pushToast({ variant: 'success', title: 'Đã tải xuống bảng đối soát công nợ (.csv)' });
    } catch {
      pushToast({ variant: 'error', title: 'Xuất file CSV thất bại' });
    } finally {
      setExportingCsv(false);
    }
  };

  const openPaymentModal = (presetAmount?: number, presetOrderId?: string) => {
    setPayAmount(presetAmount ? String(presetAmount) : '');
    setPayOrderId(presetOrderId ?? '');
    setPayMethod('bank_transfer');
    setPayNote('');
    setPayModalOpen(true);
  };

  const rows = debtsRes?.data ?? [];
  const totals = debtsRes?.totals ?? {
    total_receivable: 0,
    total_overdue: 0,
    total_current_week: 0,
    total_in_progress: 0,
  };

  const unpaidDeliveredOrders =
    detail?.orders.filter((o) => o.status === 'delivered' && o.remaining_debt > 0) ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Công nợ &amp; Đối soát gối đầu 7 ngày
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Theo dõi tổng nợ theo nhà hàng, đối chiếu từng chu kỳ 7 ngày, ghi nhận thu nợ và xuất
            CSV kế toán.
          </p>
        </div>

        <button
          type="button"
          disabled={exportingCsv}
          onClick={() => void handleExportCsv()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-emerald-300 bg-white px-5 text-sm font-semibold text-emerald-800 shadow-sm hover:bg-emerald-50 disabled:opacity-60"
        >
          {exportingCsv ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" aria-hidden="true" />
          )}
          Xuất CSV đối soát
        </button>
      </div>

      {/* 4 Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-ink-secondary">Tổng công nợ phải thu</p>
          <p className="mt-2 text-2xl font-bold text-ink">{formatVnd(totals.total_receivable)}</p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-primary">Công nợ chu kỳ 7 ngày gần nhất</p>
          <p className="mt-2 text-2xl font-bold text-primary">
            {formatVnd(totals.total_current_week)}
          </p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-danger">Nợ quá hạn thanh toán</p>
          <p className="mt-2 text-2xl font-bold text-danger">{formatVnd(totals.total_overdue)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-ink-secondary">Đơn công nợ đang giao / chờ duyệt</p>
          <p className="mt-2 text-2xl font-bold text-ink">{formatVnd(totals.total_in_progress)}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card sm:flex-row sm:items-center">
        <div className="flex min-h-[42px] flex-1 items-center rounded-full border border-line bg-white px-3.5 focus-within:border-primary">
          <Search className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          <label htmlFor="admin-debt-search" className="sr-only">
            Tìm nhà hàng theo tên hoặc số điện thoại
          </label>
          <input
            id="admin-debt-search"
            type="search"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Tìm tên nhà hàng, người liên hệ, SĐT..."
            className="mx-2 flex-1 bg-transparent text-sm text-ink focus:outline-none"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line px-4 py-2 text-xs font-medium text-ink">
          <input
            type="checkbox"
            checked={onlyWithDebt}
            onChange={(e) => setOnlyWithDebt(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          Chỉ nhà hàng đang có nợ
        </label>
      </div>

      {/* Restaurants Debt Summary Table */}
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        {isLoading ? (
          <div className="space-y-3 p-5 animate-pulse">
            <div className="h-12 rounded-xl bg-gray-100" />
            <div className="h-12 rounded-xl bg-gray-100" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Không có nhà hàng phù hợp"
              description="Thử tắt bộ lọc hoặc tìm bằng tên nhà hàng khác."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-line bg-gray-50 text-xs uppercase text-ink-secondary">
                <tr>
                  <th className="px-5 py-3 font-medium">Nhà hàng</th>
                  <th className="px-4 py-3 text-right font-medium">Hạn mức cấp</th>
                  <th className="px-4 py-3 text-right font-medium">Nợ 7 ngày (Tuần)</th>
                  <th className="px-4 py-3 text-right font-medium">Quá hạn</th>
                  <th className="px-4 py-3 text-right font-medium">Tổng nợ đã giao</th>
                  <th className="px-4 py-3 text-right font-medium">Khả dụng</th>
                  <th className="px-5 py-3 text-right font-medium">Đối soát</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {rows.map((r) => (
                  <tr
                    key={r.restaurant_id}
                    onClick={() => setSelectedRestaurantId(r.restaurant_id)}
                    className={`cursor-pointer transition-colors hover:bg-blue-50/40 ${selectedRestaurantId === r.restaurant_id ? 'bg-blue-50/60' : ''
                      }`}
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-ink">{r.restaurant_name}</p>
                      <p className="text-xs text-ink-secondary">
                        {r.contact_name} · {r.phone} · Kỳ hạn {r.debt_term_days} ngày
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right text-ink-secondary">
                      {formatVnd(r.credit_limit)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-primary">
                      {formatVnd(r.current_week_debt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span
                        className={
                          r.overdue_debt > 0 ? 'font-bold text-danger' : 'text-ink-secondary'
                        }
                      >
                        {formatVnd(r.overdue_debt)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-ink">
                      {formatVnd(r.total_debt)}
                      <p className="text-[11px] font-normal text-ink-secondary">
                        {r.unpaid_delivered_orders_count} đơn chưa trả
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium text-success">
                      {formatVnd(r.available_credit)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRestaurantId(r.restaurant_id);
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

      {/* Selected Restaurant 7-Day Cycle Detail Section */}
      {selectedRestaurantId && (
        <section className="rounded-3xl border border-blue-200 bg-white p-6 shadow-card">
          {loadingDetail || !detail ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                    <Wallet className="h-3.5 w-3.5" />
                    Bảng đối soát chi tiết theo chu kỳ {detail.summary.debt_term_days} ngày
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-ink">
                    {detail.summary.restaurant_name}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {detail.summary.contact_name} · {detail.summary.phone} · Hạn mức:{' '}
                    {formatVnd(detail.summary.credit_limit)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {detail.summary.total_debt > 0 && (
                    <button
                      type="button"
                      onClick={() => openPaymentModal(detail.summary.total_debt)}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-success px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Banknote className="h-4 w-4" aria-hidden="true" />
                      Ghi nhận thanh toán nợ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedRestaurantId(null)}
                    aria-label="Đóng chi tiết đối soát"
                    className="rounded-full p-2 text-ink-secondary hover:bg-gray-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Cycles Breakdown */}
              {detail.cycles.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-secondary">
                  Nhà hàng này chưa có đơn hàng công nợ đã giao nào.
                </p>
              ) : (
                <div className="space-y-4">
                  {detail.cycles.map((cycle) => (
                    <div
                      key={cycle.cycle_label}
                      className="overflow-hidden rounded-2xl border border-line"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 px-4 py-3 text-xs">
                        <span className="flex items-center gap-1.5 font-bold text-ink">
                          <CalendarRange className="h-4 w-4 text-primary" />
                          Chu kỳ tuần: {formatDateVN(cycle.cycle_start_date)} –{' '}
                          {formatDateVN(cycle.cycle_end_date)} ({cycle.order_count} đơn)
                        </span>
                        <div className="flex flex-wrap items-center gap-4">
                          <span className="text-ink-secondary">
                            Tổng phát sinh: <strong className="text-ink">{formatVnd(cycle.total_billed)}</strong>
                          </span>
                          <span className="text-ink-secondary">
                            Đã thu: <strong className="text-success">{formatVnd(cycle.total_paid)}</strong>
                          </span>
                          <span className="text-ink-secondary">
                            Còn nợ:{' '}
                            <strong
                              className={
                                cycle.total_remaining > 0 ? 'text-danger' : 'text-success'
                              }
                            >
                              {formatVnd(cycle.total_remaining)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[660px] text-left text-xs sm:text-sm">
                          <thead className="border-y border-line/70 bg-white text-xs text-ink-secondary">
                            <tr>
                              <th className="px-4 py-2.5 font-medium">Mã đơn</th>
                              <th className="px-3 py-2.5 font-medium">Ngày giao</th>
                              <th className="px-3 py-2.5 font-medium">Hạn thanh toán</th>
                              <th className="px-3 py-2.5 font-medium">Trạng thái</th>
                              <th className="px-3 py-2.5 text-right font-medium">Giá trị đơn</th>
                              <th className="px-3 py-2.5 text-right font-medium">Còn nợ</th>
                              <th className="px-4 py-2.5 text-right font-medium">Thu tiền</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line/60">
                            {cycle.orders.map((o) => (
                              <tr key={o.order_id}>
                                <td className="px-4 py-2.5 font-mono font-bold text-ink">
                                  {o.order_code}
                                </td>
                                <td className="px-3 py-2.5 text-ink-secondary">
                                  {formatDateVN(o.delivered_at ?? o.delivery_date)}
                                </td>
                                <td className="px-3 py-2.5">
                                  <span
                                    className={
                                      o.is_overdue
                                        ? 'font-semibold text-danger'
                                        : 'text-ink-secondary'
                                    }
                                  >
                                    {formatDateVN(o.due_date)}
                                    {o.is_overdue && ' (Quá hạn)'}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5">
                                  <OrderStatusBadge status={o.status} />
                                </td>
                                <td className="px-3 py-2.5 text-right text-ink">
                                  {formatVnd(o.total_amount)}
                                </td>
                                <td className="px-3 py-2.5 text-right font-bold text-ink">
                                  {formatVnd(o.remaining_debt)}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  {o.remaining_debt > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => openPaymentModal(o.remaining_debt, o.order_id)}
                                      className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                                    >
                                      Thu đơn này
                                    </button>
                                  ) : (
                                    <span className="text-xs font-medium text-success">Đã tất toán</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Payment History */}
              {detail.payments.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-ink">Lịch sử phiếu thu công nợ</h3>
                  <div className="mt-2 overflow-x-auto rounded-2xl border border-line">
                    <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
                      <thead className="bg-gray-50 text-xs text-ink-secondary">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Thời gian thu</th>
                          <th className="px-3 py-2.5 font-medium">Đơn hàng</th>
                          <th className="px-3 py-2.5 font-medium">Kênh</th>
                          <th className="px-3 py-2.5 text-right font-medium">Số tiền</th>
                          <th className="px-4 py-2.5 font-medium">Ghi chú</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {detail.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-2.5 text-ink-secondary">
                              {formatDateTimeVN(p.paid_at ?? p.created_at)}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-ink">
                              {p.order_code}
                            </td>
                            <td className="px-3 py-2.5 uppercase text-ink-secondary">{p.method}</td>
                            <td className="px-3 py-2.5 text-right font-bold text-success">
                              +{formatVnd(p.amount)}
                            </td>
                            <td className="px-4 py-2.5 text-ink-secondary">{p.note ?? '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Record Debt Payment Modal */}
      {payModalOpen && detail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ghi nhận thanh toán công nợ"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-search-hover">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-ink">Ghi nhận thanh toán công nợ</h2>
                <p className="text-xs text-ink-secondary">
                  {detail.summary.restaurant_name} · Dư nợ hiện tại:{' '}
                  <strong className="text-danger">{formatVnd(detail.summary.total_debt)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                aria-label="Đóng"
                className="rounded-full p-1.5 text-ink-secondary hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                recordPaymentMutation.mutate();
              }}
              className="mt-5 space-y-4"
            >
              <div>
                <label htmlFor="debt-pay-order" className="block text-xs font-semibold text-ink">
                  Phân bổ vào đơn hàng
                </label>
                <select
                  id="debt-pay-order"
                  value={payOrderId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPayOrderId(id);
                    const found = unpaidDeliveredOrders.find((o) => o.order_id === id);
                    if (found) setPayAmount(String(found.remaining_debt));
                  }}
                  className="mt-1 block min-h-[42px] w-full rounded-xl border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  <option value="">Tự phân bổ FIFO (từ đơn nợ cũ nhất trước)</option>
                  {unpaidDeliveredOrders.map((o) => (
                    <option key={o.order_id} value={o.order_id}>
                      {o.order_code} - Còn nợ {formatVnd(o.remaining_debt)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="debt-pay-amount" className="block text-xs font-semibold text-ink">
                  Số tiền đã thu (VND) *
                </label>
                <input
                  id="debt-pay-amount"
                  type="number"
                  required
                  min={1000}
                  max={detail.summary.total_debt}
                  step={1000}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1 block min-h-[42px] w-full rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="debt-pay-method" className="block text-xs font-semibold text-ink">
                  Phương thức nhận tiền
                </label>
                <select
                  id="debt-pay-method"
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as 'bank_transfer' | 'cash' | 'vietqr')
                  }
                  className="mt-1 block min-h-[42px] w-full rounded-xl border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  <option value="bank_transfer">Chuyển khoản ngân hàng</option>
                  <option value="cash">Tiền mặt tại kho / văn phòng</option>
                  <option value="vietqr">VietQR</option>
                </select>
              </div>

              <div>
                <label htmlFor="debt-pay-note" className="block text-xs font-semibold text-ink">
                  Mã tham chiếu / Ghi chú phiếu thu
                </label>
                <input
                  id="debt-pay-note"
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="VD: UNC Vietcombank #20261207 - Tất toán công nợ tuần"
                  className="mt-1 block min-h-[42px] w-full rounded-xl border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="min-h-[42px] rounded-full border border-line px-5 text-sm font-medium text-ink"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={!payAmount || Number(payAmount) <= 0 || recordPaymentMutation.isPending}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-success px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {recordPaymentMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Lưu thanh toán
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
