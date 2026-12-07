import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../stores/auth-store';

export function ForbiddenPage() {
  const user = useAuthStore((s) => s.user);
  const homePath = user?.role === 'supplier_admin' ? '/admin' : '/products';

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-danger">
        <ShieldAlert className="h-8 w-8" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-2xl font-bold text-ink">403 — Không có quyền truy cập</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
        Tài khoản hiện tại không được phân quyền mở khu vực này. Tài khoản nhà hàng chỉ có thể sử
        dụng B2B Portal, còn trang Quản trị dành riêng cho nhân viên nhà cung cấp (FreshOrder
        Depot).
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          to={homePath}
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
        >
          Quay về trang chính
        </Link>
        <Link
          to="/login"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-line bg-white px-6 text-sm font-medium text-ink hover:bg-gray-50"
        >
          Chuyển tài khoản
        </Link>
      </div>
    </div>
  );
}
