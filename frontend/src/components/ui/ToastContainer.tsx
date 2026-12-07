import { AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw, X, XCircle } from 'lucide-react';
import { useToastStore, type ToastVariant } from '../../stores/toast-store';

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

const VARIANT_STYLES: Record<
  ToastVariant,
  { box: string; icon: typeof CheckCircle2; iconClass: string }
> = {
  success: {
    box: 'border-emerald-200 bg-white text-ink',
    icon: CheckCircle2,
    iconClass: 'text-success',
  },
  error: {
    box: 'border-red-200 bg-white text-ink',
    icon: XCircle,
    iconClass: 'text-danger',
  },
  warning: {
    box: 'border-amber-300 bg-white text-ink',
    icon: AlertTriangle,
    iconClass: 'text-amber-600',
  },
  info: {
    box: 'border-blue-200 bg-white text-ink',
    icon: Info,
    iconClass: 'text-primary',
  },
};

export function ToastContainer() {
  const { toasts, dismiss, serverWaking, setServerWaking, push } = useToastStore();

  const handleManualWake = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/health`);
      if (res.ok) {
        setServerWaking(false);
        push({ variant: 'success', title: 'Máy chủ FreshOrder đã sẵn sàng!' });
      }
    } catch {
      push({
        variant: 'warning',
        title: 'Máy chủ đang khởi động lại (Render Free Tier)',
        description: 'Vui lòng chờ thêm 15-30 giây rồi thử lại.',
      });
    }
  };

  return (
    <>
      {serverWaking && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-ink shadow-search"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
          <span>Đang đánh thức máy chủ FreshOrder (có thể mất 15-30 giây)...</span>
          <button
            type="button"
            onClick={() => void handleManualWake()}
            className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-primary hover:bg-blue-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Kiểm tra ngay
          </button>
        </div>
      )}

      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const style = VARIANT_STYLES[toast.variant];
          const Icon = style.icon;
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-search ${style.box}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Đóng thông báo"
                className="rounded-full p-1 text-ink-secondary hover:bg-gray-100 hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
