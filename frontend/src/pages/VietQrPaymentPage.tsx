import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { paymentsApi } from '../api/payments.api';
import { MainLayout } from '../components/layout/MainLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/ui/StatusBadge';
import { useToastStore } from '../stores/toast-store';
import { formatDateTimeVN, formatVnd } from '../utils/format';

export function VietQrPaymentPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [copiedField, setCopiedField] = useState<'account' | 'info' | 'amount' | null>(null);
  const pushToast = useToastStore((s) => s.push);

  const {
    data: payment,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['order-payment', orderId],
    queryFn: () => paymentsApi.getOrderPayment(orderId!),
    enabled: Boolean(orderId),
    // Poll every 4 seconds until SePay confirms payment_status === 'paid'
    refetchInterval: (query) => (query.state.data?.payment_status === 'paid' ? false : 4_000),
  });

  const handleCopy = async (text: string, field: 'account' | 'info' | 'amount', label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      pushToast({ variant: 'success', title: `Đã sao chép ${label}` });
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      pushToast({ variant: 'error', title: 'Trình duyệt không cho phép sao chép tự động' });
    }
  };

  if (isLoading) {
    return (
      <MainLayout>
        <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
          <p className="mt-3 text-sm text-ink-secondary">Đang tạo mã VietQR thanh toán...</p>
        </div>
      </MainLayout>
    );
  }

  if (isError || !payment) {
    return (
      <MainLayout>
        <div className="mx-auto max-w-2xl px-4 py-12">
          <EmptyState
            title="Không tìm thấy thông tin thanh toán"
            description="Đơn hàng không tồn tại hoặc không thuộc quyền truy cập của tài khoản hiện tại."
            action={
              <Link
                to="/orders"
                className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-6 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Về lịch sử đơn hàng
              </Link>
            }
          />
        </div>
      </MainLayout>
    );
  }

  const isPaid = payment.payment_status === 'paid';

  return (
    <MainLayout>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Danh sách đơn hàng
        </Link>

        <div className="mt-5 rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8">
          {/* Header status */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-ink-secondary">
                Thanh toán VietQR động
              </p>
              <h1 className="mt-1 text-2xl font-bold text-ink">Đơn hàng {payment.order_code}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={payment.order_status} />
              <PaymentStatusBadge status={payment.payment_status} />
            </div>
          </div>

          {isPaid ? (
            /* Paid Confirmation State */
            <div className="py-10 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-success">
                <CheckCircle2 className="h-10 w-10" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-2xl font-bold text-ink">Đã thanh toán thành công!</h2>
              <p className="mt-2 text-sm text-ink-secondary">
                Hệ thống đã tự động đối soát thanh toán cho đơn{' '}
                <strong className="text-ink">{payment.order_code}</strong> với tổng số tiền{' '}
                <strong className="text-success">{formatVnd(payment.paid_amount)}</strong>.
              </p>

              {payment.payments[0] && (
                <div className="mx-auto mt-5 max-w-md rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-left text-xs text-ink-secondary">
                  <p>
                    Thời gian ghi nhận:{' '}
                    <strong className="text-ink">
                      {formatDateTimeVN(payment.payments[0].paid_at ?? payment.payments[0].created_at)}
                    </strong>
                  </p>
                  {payment.payments[0].sepay_transaction_id && (
                    <p className="mt-1">
                      Mã giao dịch SePay:{' '}
                      <strong className="font-mono text-ink">
                        {payment.payments[0].sepay_transaction_id}
                      </strong>
                    </p>
                  )}
                </div>
              )}

              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link
                  to={`/orders?selected=${payment.order_id}`}
                  className="inline-flex min-h-[46px] items-center rounded-full bg-primary px-6 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Xem chi tiết đơn hàng
                </Link>
                <Link
                  to="/products"
                  className="inline-flex min-h-[46px] items-center rounded-full border border-line px-6 text-sm font-medium text-ink hover:bg-gray-50"
                >
                  Tiếp tục đặt hàng
                </Link>
              </div>
            </div>
          ) : (
            /* Waiting for VietQR / SePay State */
            <div className="mt-6 grid grid-cols-1 items-center gap-8 md:grid-cols-2">
              {/* Dynamic VietQR Image */}
              <div className="flex flex-col items-center">
                <div className="overflow-hidden rounded-2xl border border-line bg-white p-3 shadow-search">
                  <img
                    src={payment.vietqr.qr_url}
                    alt={`Mã VietQR thanh toán đơn ${payment.order_code}`}
                    width={320}
                    height={380}
                    className="h-auto w-full max-w-[300px] rounded-xl"
                  />
                </div>
                <p className="mt-3 text-center text-xs text-ink-secondary">
                  Mở ứng dụng Ngân hàng bất kỳ và quét mã QR (đã điền sẵn số tiền &amp; nội dung).
                </p>
              </div>

              {/* Transfer Details with Copy Buttons */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
                  <p className="text-xs font-medium text-ink-secondary">Số tiền cần chuyển</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-2xl font-bold text-primary">
                      {formatVnd(payment.vietqr.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(String(payment.vietqr.amount), 'amount', 'số tiền')
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-blue-200 bg-white px-3 text-xs font-medium text-primary hover:bg-blue-50"
                    >
                      {copiedField === 'amount' ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Sao chép
                    </button>
                  </div>
                </div>

                <dl className="space-y-3 rounded-2xl border border-line bg-gray-50/60 p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-secondary">Ngân hàng</dt>
                    <dd className="font-semibold text-ink">{payment.vietqr.bank_id}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-secondary">Chủ tài khoản</dt>
                    <dd className="font-semibold text-ink">{payment.vietqr.account_name}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-secondary">Số tài khoản</dt>
                    <dd className="flex items-center gap-2 font-mono font-semibold text-ink">
                      <span>{payment.vietqr.account_no}</span>
                      <button
                        type="button"
                        aria-label="Sao chép số tài khoản"
                        onClick={() =>
                          void handleCopy(payment.vietqr.account_no, 'account', 'số tài khoản')
                        }
                        className="rounded-full p-1 text-primary hover:bg-blue-50"
                      >
                        {copiedField === 'account' ? (
                          <Check className="h-4 w-4 text-success" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                    <dt className="font-medium text-ink">Nội dung CK *</dt>
                    <dd className="flex items-center gap-2">
                      <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-mono text-base font-bold text-amber-950">
                        {payment.vietqr.add_info}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            payment.vietqr.add_info,
                            'info',
                            'nội dung chuyển khoản',
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-primary px-3 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        {copiedField === 'info' ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Sao chép
                      </button>
                    </dd>
                  </div>
                </dl>

                {/* Auto-polling status */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-700" aria-hidden="true" />
                    <span>
                      Đang tự động kiểm tra giao dịch SePay mỗi 4 giây. Trang sẽ tự chuyển khi tiền
                      vào!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    disabled={isFetching}
                    aria-label="Kiểm tra lại trạng thái thanh toán"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-950 hover:bg-amber-100"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                    Kiểm tra
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
