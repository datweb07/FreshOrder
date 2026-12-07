import { Printer, X } from 'lucide-react';
import type { AdminOrderDetailDto } from '../../types/admin';
import {
  formatDateTimeVN,
  formatDateVN,
  formatDecimalVN,
  formatKg,
  formatVnd,
  PAYMENT_METHOD_LABELS,
} from '../../utils/format';

interface DeliverySlipModalProps {
  order: AdminOrderDetailDto;
  onClose: () => void;
}

export function DeliverySlipModal({ order, onClose }: DeliverySlipModalProps) {
  const qrPayload = `FRESHORDER|${order.order_code}|${order.delivery_date}|${order.total_amount}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=4&data=${encodeURIComponent(qrPayload)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-slip-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 print:static print:inset-auto print:bg-white print:p-0"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-line bg-white shadow-search-hover print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        {/* Non-print toolbar */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4 print:hidden">
          <h2 id="delivery-slip-title" className="text-base font-bold text-ink">
            Phiếu xuất kho &amp; giao hàng - {order.order_code}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              In phiếu ngay
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem trước phiếu xuất kho"
              className="rounded-full p-2 text-ink-secondary hover:bg-gray-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 print:p-4">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
            <div>
              <p className="text-xl font-bold tracking-tight">
                <span className="text-primary">Fresh</span>
                <span className="text-fresh-green">Order</span> Depot TP.HCM
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Kho Thực phẩm Sạch VietGAP / GlobalGAP / HACCP · Hotline: 1900-6868
              </p>
              <h3 className="mt-3 text-lg font-bold uppercase text-ink">
                PHIẾU XUẤT KHO &amp; BIÊN BẢN GIAO NHẬN
              </h3>
              <p className="text-sm text-ink-secondary">
                Mã đơn: <strong className="font-mono text-ink">{order.order_code}</strong> · Ngày
                in: {formatDateTimeVN(new Date().toISOString())}
              </p>
            </div>

            <div className="flex flex-col items-center rounded-xl border border-line p-2 text-center">
              <img
                src={qrImageUrl}
                alt={`Mã QR đơn hàng ${order.order_code}`}
                width={112}
                height={112}
                className="h-28 w-28"
              />
              <span className="mt-1 font-mono text-xs font-bold text-ink">{order.order_code}</span>
            </div>
          </div>

          {/* Recipient Info */}
          <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-line/80 bg-gray-50/70 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-ink-secondary">Đơn vị nhận hàng</p>
              <p className="font-bold text-ink">{order.restaurant_name}</p>
              <p className="mt-0.5 text-xs text-ink-secondary">{order.restaurant_address}</p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Người nhận: {order.restaurant_contact_name} · SĐT: {order.restaurant_phone}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Thông tin giao nhận &amp; thanh toán</p>
              <p className="font-semibold text-ink">
                Ngày giao: {formatDateVN(order.delivery_date)} ({order.delivery_slot})
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Tổng tải trọng xe: <strong className="text-ink">{formatKg(order.total_weight_kg)}</strong>
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Thanh toán: <strong className="text-ink">{PAYMENT_METHOD_LABELS[order.payment_method]}</strong> (
                {order.payment_status === 'paid' ? 'ĐÃ THANH TOÁN' : 'CHƯA THANH TOÁN'})
              </p>
            </div>
          </div>

          {order.note && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2 text-xs text-ink">
              <strong>Ghi chú bếp:</strong> {order.note}
            </p>
          )}

          {/* Items Table */}
          <table className="mt-5 w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-line bg-gray-50 text-xs uppercase text-ink-secondary">
                <th className="px-2 py-2.5">STT</th>
                <th className="px-2 py-2.5">Mã SKU</th>
                <th className="px-2 py-2.5">Tên hàng hóa</th>
                <th className="px-2 py-2.5 text-right">SL</th>
                <th className="px-2 py-2.5 text-right">Đơn giá</th>
                <th className="px-2 py-2.5 text-right">Thành tiền</th>
                <th className="px-2 py-2.5 text-center">Kiểm đủ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {order.items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="px-2 py-2.5 text-ink-secondary">{idx + 1}</td>
                  <td className="px-2 py-2.5 font-mono text-xs text-ink-secondary">
                    {item.product_sku}
                  </td>
                  <td className="px-2 py-2.5 font-medium text-ink">{item.product_name}</td>
                  <td className="px-2 py-2.5 text-right font-semibold text-ink">
                    {formatDecimalVN(item.quantity)} {item.product_unit}
                  </td>
                  <td className="px-2 py-2.5 text-right text-ink-secondary">
                    {formatVnd(item.unit_price)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-semibold text-ink">
                    {formatVnd(item.line_total)}
                  </td>
                  <td className="px-2 py-2.5 text-center">
                    <span className="inline-block h-4 w-4 rounded border border-ink-secondary" />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line font-bold">
                <td colSpan={3} className="px-2 py-3 text-right">
                  Tổng cộng ({formatKg(order.total_weight_kg)}):
                </td>
                <td colSpan={3} className="px-2 py-3 text-right text-base text-primary">
                  {formatVnd(order.total_amount)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>

          {/* Signature Footer */}
          <div className="mt-8 grid grid-cols-3 gap-4 pt-4 text-center text-xs text-ink-secondary">
            <div>
              <p className="font-semibold text-ink">Thủ kho xuất hàng</p>
              <p className="mt-12">(Ký, ghi rõ họ tên)</p>
            </div>
            <div>
              <p className="font-semibold text-ink">Nhân viên giao hàng</p>
              <p className="mt-12">(Ký, ghi rõ họ tên)</p>
            </div>
            <div>
              <p className="font-semibold text-ink">Đại diện nhà hàng nhận</p>
              <p className="mt-12">(Ký, ghi rõ họ tên)</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
