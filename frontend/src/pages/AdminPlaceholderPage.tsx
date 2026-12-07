import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { MainLayout } from '../components/layout/MainLayout';

export function AdminPlaceholderPage() {
  return (
    <MainLayout>
      <div className="mx-auto flex min-h-[65vh] max-w-2xl flex-col items-center justify-center px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-primary">
          <ShieldCheck className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-ink">
          Admin Panel Nhà cung cấp (FreshOrder Depot)
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Phân quyền <code>supplier_admin</code> đã hoạt động. Giao diện quản trị đầy đủ (Dashboard
          doanh thu, Duyệt/Hủy đơn, Cập nhật giá sỉ &amp; tồn kho, Đối soát công nợ) sẽ được triển
          khai hoàn chỉnh trong <strong>Giai đoạn 4</strong>.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/products"
            className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-6 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Xem danh mục B2B Portal
          </Link>
        </div>
      </div>
    </MainLayout>
  );
}
