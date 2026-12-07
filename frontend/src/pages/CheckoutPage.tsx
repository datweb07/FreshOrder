import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Calendar,
  Clock,
  Loader2,
  MapPin,
  QrCode,
  Truck,
  Wallet,
} from 'lucide-react';
import { authApi } from '../api/auth.api';
import { debtApi } from '../api/debt.api';
import { ordersApi } from '../api/orders.api';
import { MainLayout } from '../components/layout/MainLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { ApiClientError } from '../lib/api-client';
import { useAuthStore } from '../stores/auth-store';
import { useCartStore } from '../stores/cart-store';
import { useToastStore } from '../stores/toast-store';
import type { PaymentMethod, StockShortageItem } from '../types/api';
import { calculateCartTotals, calculateLineTotal } from '../utils/cart-math';
import {
  formatDecimalVN,
  formatKg,
  formatVnd,
  getDefaultTomorrowIsoDate,
} from '../utils/format';

export function CheckoutPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { user, restaurant, setProfile } = useAuthStore();
  const { items, updateQuantity, removeItem, clearCart } = useCartStore();
  const pushToast = useToastStore((s) => s.push);

  const [deliveryDate, setDeliveryDate] = useState(getDefaultTomorrowIsoDate);
  const [deliverySlot, setDeliverySlot] = useState('05:00-06:00');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('vietqr');
  const [note, setNote] = useState('');
  const [shortages, setShortages] = useState<StockShortageItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: settings } = useQuery({
    queryKey: ['order-settings'],
    queryFn: () => ordersApi.getSettings(),
    staleTime: 60_000,
  });

  // Refresh latest restaurant credit_limit & contact info
  const { data: meData } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => authApi.me(),
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (meData) {
      setProfile(meData.user, meData.restaurant);
    }
  }, [meData, setProfile]);

  const { data: myDebt } = useQuery({
    queryKey: ['my-debt'],
    queryFn: () => debtApi.getMyDebt(),
    enabled: user?.role === 'restaurant',
  });

  const totals = calculateCartTotals(items);
  const creditLimit = myDebt?.summary.credit_limit ?? restaurant?.credit_limit ?? 0;
  const availableCredit = myDebt?.summary.available_credit ?? creditLimit;
  const canUseDebt = creditLimit > 0 && totals.totalAmount <= availableCredit;

  const isSameDayPastCutoff =
    Boolean(settings) &&
    deliveryDate === settings!.server_vn_date &&
    settings!.server_vn_hour >= settings!.cutoff_hour;

  const createOrderMutation = useMutation({
    mutationFn: () =>
      ordersApi.createOrder({
        delivery_date: deliveryDate,
        delivery_slot: deliverySlot,
        payment_method: paymentMethod,
        note: note.trim() || undefined,
        items: items.map((i) => ({
          product_id: i.product_id,
          quantity: i.quantity,
        })),
      }),
    onSuccess: (created) => {
      clearCart();
      setShortages([]);
      setErrorMessage(null);
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['my-orders'] });
      void qc.invalidateQueries({ queryKey: ['my-debt'] });

      pushToast({
        variant: 'success',
        title: `Đặt hàng thành công: ${created.order_code}`,
        description:
          created.payment_method === 'vietqr'
            ? 'Vui lòng quét mã VietQR để hoàn tất thanh toán tự động.'
            : 'Đơn hàng đang ở trạng thái Chờ xác nhận và đã giữ tồn kho.',
      });

      if (created.payment_method === 'vietqr') {
        navigate(`/payment/${created.id}`, { replace: true });
      } else {
        navigate(`/orders?selected=${created.id}`, { replace: true });
      }
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        if (err.code === 'INSUFFICIENT_STOCK' && err.details && typeof err.details === 'object') {
          const det = err.details as { shortages?: StockShortageItem[] };
          setShortages(det.shortages ?? []);
        } else {
          setShortages([]);
        }
      } else {
        setErrorMessage('Không thể gửi đơn hàng. Vui lòng thử lại.');
      }
    },
  });

  const handleAutoFixShortages = () => {
    for (const s of shortages) {
      if (s.available_qty <= 0) {
        removeItem(s.product_id);
      } else {
        updateQuantity(s.product_id, s.available_qty);
      }
    }
    setShortages([]);
    setErrorMessage(null);
    pushToast({
      variant: 'success',
      title: 'Đã cập nhật giỏ hàng theo số lượng tồn thực tế',
      description: 'Bạn có thể kiểm tra lại và bấm Xác nhận đặt hàng ngay.',
    });
  };

  if (items.length === 0) {
    return (
      <MainLayout>
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <EmptyState
            title="Chưa có sản phẩm nào để thanh toán"
            description="Hãy thêm sản phẩm vào giỏ hàng trước khi tiến hành xác nhận đặt hàng."
            action={
              <Link
                to="/products"
                className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-6 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Quay về danh mục sỉ
              </Link>
            }
          />
        </div>
      </MainLayout>
    );
  }

  const slots = settings?.delivery_slots ?? [
    '04:00-05:00',
    '05:00-06:00',
    '06:00-07:00',
    '07:00-08:00',
    '08:00-09:00',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (isSameDayPastCutoff) {
      setErrorMessage(
        `Đã quá giờ chốt đơn giao trong ngày (trước ${String(settings?.cutoff_hour ?? 4).padStart(2, '0')}:00). Vui lòng chọn ngày giao tiếp theo.`,
      );
      return;
    }
    if (paymentMethod === 'debt' && !canUseDebt) {
      setErrorMessage('Không đủ hạn mức công nợ khả dụng. Vui lòng chọn COD hoặc VietQR.');
      return;
    }
    createOrderMutation.mutate();
  };

  return (
    <MainLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link
          to="/cart"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Quay lại giỏ hàng
        </Link>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Xác nhận đặt hàng
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Chọn khung giờ giao hàng sáng sớm và phương thức thanh toán phù hợp.
        </p>

        {/* Server error / INSUFFICIENT_STOCK inline recovery */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
              <div className="flex-1">
                <p className="font-semibold">{errorMessage}</p>

                {shortages.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <ul className="space-y-1.5 rounded-xl border border-red-200 bg-white p-3 text-xs text-ink">
                      {shortages.map((s) => (
                        <li key={s.product_id} className="flex flex-wrap justify-between gap-2">
                          <span className="font-medium">
                            {s.product_name} ({s.sku})
                          </span>
                          <span>
                            Đặt: <strong>{formatDecimalVN(s.requested_qty)} {s.unit}</strong> · Kho
                            chỉ còn:{' '}
                            <strong className="text-danger">
                              {formatDecimalVN(s.available_qty)} {s.unit}
                            </strong>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={handleAutoFixShortages}
                      className="inline-flex min-h-[40px] items-center rounded-full bg-danger px-4 text-xs font-semibold text-white hover:bg-red-600"
                    >
                      Tự điều chỉnh giỏ theo tồn kho thực tế
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left Form Column */}
          <div className="space-y-6 lg:col-span-2">
            {/* Delivery Address Info */}
            {restaurant && (
              <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
                <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                  <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                  Địa chỉ nhận hàng
                </h2>
                <div className="mt-3 rounded-xl bg-gray-50/80 p-3.5 text-sm">
                  <p className="font-semibold text-ink">{restaurant.name}</p>
                  <p className="mt-0.5 text-ink-secondary">{restaurant.address}</p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Người nhận: {restaurant.contact_name} · SĐT: {user?.phone}
                  </p>
                </div>
              </section>
            )}

            {/* Delivery Date & Slot (FR-05) */}
            <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                Thời gian nhận hàng (Bắt buộc)
              </h2>

              <div className="mt-4">
                <label htmlFor="delivery-date" className="block text-sm font-medium text-ink">
                  Ngày giao hàng
                </label>
                <input
                  id="delivery-date"
                  type="date"
                  required
                  min={settings?.server_vn_date ?? getDefaultTomorrowIsoDate()}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full max-w-xs rounded-xl border border-line bg-white px-3.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                {settings && (
                  <p className="mt-1.5 text-xs text-ink-secondary">
                    Giờ chốt đơn giao cùng ngày: trước{' '}
                    <strong>{String(settings.cutoff_hour).padStart(2, '0')}:00</strong> sáng.
                  </p>
                )}
                {isSameDayPastCutoff && (
                  <p className="mt-1.5 text-xs font-medium text-danger">
                    Đã quá giờ chốt đơn giao hôm nay. Vui lòng chọn từ ngày mai trở đi.
                  </p>
                )}
              </div>

              <div className="mt-5">
                <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Clock className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                  Khung giờ nhận hàng sáng sớm
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2.5" role="radiogroup" aria-label="Chọn khung giờ nhận hàng">
                  {slots.map((slot) => {
                    const active = deliverySlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setDeliverySlot(slot)}
                        className={`min-h-[44px] rounded-full border px-4 text-sm font-medium transition-colors ${
                          active
                            ? 'border-primary bg-blue-50 text-primary ring-1 ring-primary/30'
                            : 'border-line bg-white text-ink hover:bg-gray-50'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Payment Method (FR-06) */}
            <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <h2 className="text-base font-semibold text-ink">Phương thức thanh toán</h2>
              <div className="mt-4 space-y-3" role="radiogroup" aria-label="Chọn phương thức thanh toán">
                {/* VietQR */}
                <label
                  className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-colors ${
                    paymentMethod === 'vietqr'
                      ? 'border-primary bg-blue-50/40 ring-1 ring-primary/30'
                      : 'border-line hover:bg-gray-50/70'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_method"
                    value="vietqr"
                    checked={paymentMethod === 'vietqr'}
                    onChange={() => setPaymentMethod('vietqr')}
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <QrCode className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span className="text-sm font-semibold text-ink">
                        Chuyển khoản VietQR (Khuyên dùng)
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Sinh mã QR động đúng số tiền và nội dung <code>FOxxxx</code>, tự động xác nhận
                      qua SePay trong vài giây.
                    </p>
                  </div>
                </label>

                {/* COD */}
                <label
                  className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-colors ${
                    paymentMethod === 'cod'
                      ? 'border-primary bg-blue-50/40 ring-1 ring-primary/30'
                      : 'border-line hover:bg-gray-50/70'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_method"
                    value="cod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-success" aria-hidden="true" />
                      <span className="text-sm font-semibold text-ink">
                        Thanh toán tiền mặt khi nhận hàng (COD)
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Kiểm hàng tại bếp và thanh toán trực tiếp cho tài xế giao hàng.
                    </p>
                  </div>
                </label>

                {/* 7-Day Debt */}
                <label
                  className={`flex items-start gap-3.5 rounded-2xl border p-4 transition-colors ${
                    !canUseDebt
                      ? 'cursor-not-allowed border-line/70 bg-gray-50/80 opacity-70'
                      : paymentMethod === 'debt'
                        ? 'cursor-pointer border-primary bg-blue-50/40 ring-1 ring-primary/30'
                        : 'cursor-pointer border-line hover:bg-gray-50/70'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_method"
                    value="debt"
                    disabled={!canUseDebt}
                    checked={paymentMethod === 'debt'}
                    onChange={() => setPaymentMethod('debt')}
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Wallet className="h-4 w-4 text-fresh-carrot" aria-hidden="true" />
                        Công nợ gối đầu {restaurant?.debt_term_days ?? 7} ngày
                      </span>
                      {creditLimit > 0 && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                          Khả dụng: {formatVnd(availableCredit)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {creditLimit <= 0
                        ? 'Tài khoản chưa được cấp hạn mức công nợ. Liên hệ FreshOrder Depot để đăng ký đối tác gối đầu.'
                        : totals.totalAmount > availableCredit
                          ? `Giá trị đơn (${formatVnd(totals.totalAmount)}) vượt hạn mức khả dụng (${formatVnd(availableCredit)}).`
                          : `Hạn mức được cấp: ${formatVnd(creditLimit)} · Đối soát minh bạch theo chu kỳ 7 ngày.`}
                    </p>
                  </div>
                </label>
              </div>
            </section>

            {/* Notes */}
            <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <label htmlFor="order-note" className="block text-base font-semibold text-ink">
                Ghi chú giao hàng (không bắt buộc)
              </label>
              <textarea
                id="order-note"
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Giao cửa bếp phía sau, gọi bảo vệ mở cổng lúc 05:15, đóng riêng rau lá..."
                className="mt-3 block w-full rounded-xl border border-line bg-white p-3.5 text-sm text-ink placeholder:text-ink-secondary/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </section>
          </div>

          {/* Right Order Summary */}
          <aside className="lg:col-span-1">
            <div className="sticky top-24 rounded-3xl border border-line bg-white p-6 shadow-card">
              <h2 className="text-lg font-bold text-ink">Đơn hàng ({totals.itemCount} món)</h2>

              <ul className="mt-4 max-h-72 divide-y divide-line/60 overflow-y-auto pr-1 text-sm">
                {items.map((item) => (
                  <li key={item.product_id} className="flex items-start justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{item.name}</p>
                      <p className="text-xs text-ink-secondary">
                        {formatDecimalVN(item.quantity)} {item.unit} × {formatVnd(item.price)}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold text-ink">
                      {formatVnd(calculateLineTotal(item.quantity, item.price))}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
                <div className="flex items-center justify-between text-ink-secondary">
                  <span className="flex items-center gap-1.5">
                    <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
                    Tổng trọng lượng xe
                  </span>
                  <strong className="text-ink">{formatKg(totals.totalWeightKg)}</strong>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold text-ink">Tổng thanh toán</span>
                  <span className="text-2xl font-bold text-primary">
                    {formatVnd(totals.totalAmount)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={createOrderMutation.isPending || isSameDayPastCutoff}
                className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {createOrderMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Đang khóa tồn &amp; tạo đơn...
                  </>
                ) : (
                  'Xác nhận đặt hàng'
                )}
              </button>
              <p className="mt-2.5 text-center text-xs text-ink-secondary">
                Tồn kho sẽ được giữ ngay khi xác nhận theo giao dịch ACID.
              </p>
            </div>
          </aside>
        </form>
      </div>
    </MainLayout>
  );
}
