import type { OrderStatus, PaymentMethod, PaymentStatus } from '../types/api';

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
});

/**
 * Formats integer VND amount as Vietnamese currency: `1.250.000 ₫`
 */
export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${vndFormatter.format(safe)} ₫`;
}

/**
 * Formats decimal numbers with Vietnamese comma separator: `3,5`, `100`, `0,25`
 */
export function formatDecimalVN(value: number, maxFractionDigits = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(safe);
}

/**
 * Formats weight in kg with Vietnamese comma: `3,5 kg`, `45 kg`
 */
export function formatKg(kg: number): string {
  return `${formatDecimalVN(kg, 3)} kg`;
}

export function formatDateVN(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeVN(isoString: string | null | undefined): string {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; className: string; dotClass: string }
> = {
  pending: {
    label: 'Chờ xác nhận',
    className: 'border-amber-400 bg-amber-50 text-amber-900',
    dotClass: 'bg-warning',
  },
  confirmed: {
    label: 'Đã xác nhận',
    className: 'border-blue-300 bg-blue-50 text-blue-800',
    dotClass: 'bg-primary',
  },
  delivering: {
    label: 'Đang giao',
    className: 'border-orange-300 bg-orange-50 text-orange-800',
    dotClass: 'bg-fresh-carrot',
  },
  delivered: {
    label: 'Đã giao',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    dotClass: 'bg-success',
  },
  cancelled: {
    label: 'Đã hủy',
    className: 'border-red-300 bg-red-50 text-red-800',
    dotClass: 'bg-danger',
  },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  unpaid: {
    label: 'Chưa thanh toán',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  paid: {
    label: 'Đã thanh toán',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  refunded: {
    label: 'Đã hoàn tiền',
    className: 'border-line bg-gray-50 text-ink-secondary',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: 'Thanh toán khi nhận hàng (COD)',
  vietqr: 'Chuyển khoản VietQR',
  debt: 'Công nợ gối đầu 7 ngày',
};

/**
 * Minimalist outlined chip styling per category color_token (Section 8: never solid loud fills).
 */
export function getCategoryChipStyle(colorToken: string, active: boolean): string {
  const map: Record<string, { idle: string; active: string; dot: string }> = {
    green: {
      idle: 'border-emerald-300 text-emerald-800 bg-white hover:bg-emerald-50/70',
      active: 'border-emerald-600 text-emerald-900 bg-emerald-50 ring-1 ring-emerald-500/40',
      dot: 'bg-success',
    },
    orange: {
      idle: 'border-orange-300 text-orange-800 bg-white hover:bg-orange-50/70',
      active: 'border-orange-500 text-orange-900 bg-orange-50 ring-1 ring-orange-400/50',
      dot: 'bg-fresh-carrot',
    },
    amber: {
      idle: 'border-amber-400/70 text-amber-900 bg-white hover:bg-amber-50/70',
      active: 'border-amber-600 text-amber-950 bg-amber-50 ring-1 ring-amber-500/40',
      dot: 'bg-amber-700',
    },
    lime: {
      idle: 'border-lime-400 text-lime-900 bg-white hover:bg-lime-50/70',
      active: 'border-lime-600 text-lime-950 bg-lime-50 ring-1 ring-lime-500/40',
      dot: 'bg-fresh-green',
    },
    rose: {
      idle: 'border-rose-300 text-rose-800 bg-white hover:bg-rose-50/70',
      active: 'border-rose-500 text-rose-900 bg-rose-50 ring-1 ring-rose-400/50',
      dot: 'bg-danger',
    },
  };

  const token = map[colorToken] ?? map.green!;
  return active ? token.active : token.idle;
}

export function getCategoryDotColor(colorToken: string): string {
  const dots: Record<string, string> = {
    green: 'bg-success',
    orange: 'bg-fresh-carrot',
    amber: 'bg-amber-700',
    lime: 'bg-fresh-green',
    rose: 'bg-danger',
  };
  return dots[colorToken] ?? 'bg-success';
}

export function getDefaultTomorrowIsoDate(): string {
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  vnNow.setUTCDate(vnNow.getUTCDate() + 1);
  return vnNow.toISOString().slice(0, 10);
}
