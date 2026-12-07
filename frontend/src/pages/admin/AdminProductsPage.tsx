import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownUp,
  Check,
  Edit3,
  Eye,
  EyeOff,
  History,
  Loader2,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { adminApi } from '../../api/admin.api';
import { catalogApi } from '../../api/catalog.api';
import { EmptyState } from '../../components/ui/EmptyState';
import { ApiClientError } from '../../lib/api-client';
import { useToastStore } from '../../stores/toast-store';
import type { AdminProductPayload } from '../../types/admin';
import type { ProductCertification, ProductDto, ProductUnit } from '../../types/api';
import {
  formatDateTimeVN,
  formatDecimalVN,
  formatKg,
  formatVnd,
} from '../../utils/format';

const LOG_REASON_LABELS: Record<
  'order' | 'cancel' | 'restock' | 'adjust',
  { label: string; className: string }
> = {
  order: { label: 'Xuất đơn hàng', className: 'bg-blue-50 text-primary border-blue-200' },
  cancel: { label: 'Hoàn kho hủy đơn', className: 'bg-amber-50 text-amber-900 border-amber-300' },
  restock: { label: 'Nhập kho mới', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  adjust: { label: 'Điều chỉnh tồn', className: 'bg-gray-100 text-ink border-line' },
};

const EMPTY_FORM: AdminProductPayload = {
  category_id: '',
  name: '',
  sku: '',
  description: '',
  image_url: '',
  unit: 'kg',
  weight_kg_per_unit: 1,
  price: 25_000,
  stock_qty: 0,
  low_stock_threshold: 10,
  min_order_qty: 0.5,
  certification: 'VietGAP',
  origin: 'Đà Lạt, Lâm Đồng',
  is_active: true,
};

export function AdminProductsPage() {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const lowStockOnly = searchParams.get('low_stock') === 'true';

  const [tab, setTab] = useState<'products' | 'logs'>('products');
  const [searchQ, setSearchQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Inline wholesale price draft map
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  // Stock adjust modal state
  const [stockTarget, setStockTarget] = useState<ProductDto | null>(null);
  const [stockDeltaText, setStockDeltaText] = useState('20');
  const [stockReason, setStockReason] = useState<'restock' | 'adjust'>('restock');
  const [stockNote, setStockNote] = useState('');

  // Create / Edit product modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDto | null>(null);
  const [formState, setFormState] = useState<AdminProductPayload>(EMPTY_FORM);

  const pushToast = useToastStore((s) => s.push);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => catalogApi.getCategories(),
    staleTime: 60_000,
  });

  const { data: productsRes, isLoading } = useQuery({
    queryKey: ['admin-products', searchQ.trim(), categoryFilter, lowStockOnly],
    queryFn: () =>
      adminApi.listProducts({
        q: searchQ.trim() || undefined,
        category: categoryFilter || undefined,
        low_stock: lowStockOnly || undefined,
        limit: 100,
      }),
    refetchInterval: 15_000,
  });

  const { data: logsRes, isLoading: loadingLogs } = useQuery({
    queryKey: ['admin-inventory-logs'],
    queryFn: () => adminApi.listInventoryLogs({ limit: 50 }),
    enabled: tab === 'logs',
    refetchInterval: 10_000,
  });

  const inlinePriceMutation = useMutation({
    mutationFn: ({ id, price }: { id: string; price: number }) =>
      adminApi.updateProductPrice(id, price),
    onSuccess: (updated) => {
      setPriceDrafts((prev) => {
        const next = { ...prev };
        delete next[updated.id];
        return next;
      });
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      pushToast({
        variant: 'success',
        title: `Đã cập nhật giá sỉ ${updated.name}`,
        description: `Giá mới: ${formatVnd(updated.price)}/${updated.unit}`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Cập nhật giá thất bại',
        description: err instanceof ApiClientError ? err.message : 'Vui lòng thử lại.',
      });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      adminApi.updateProduct(id, { is_active }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      pushToast({
        variant: 'info',
        title: updated.is_active
          ? `Đã bật hiển thị ${updated.name}`
          : `Đã ẩn ${updated.name} khỏi B2B Portal`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Không thể cập nhật trạng thái hiển thị',
        description: err instanceof ApiClientError ? err.message : 'Vui lòng thử lại.',
      });
    },
  });

  const stockAdjustMutation = useMutation({
    mutationFn: ({
      id,
      delta_qty,
      reason,
      note,
    }: {
      id: string;
      delta_qty: number;
      reason: 'restock' | 'adjust';
      note?: string;
    }) => adminApi.adjustProductStock(id, { delta_qty, reason, note }),
    onSuccess: (res) => {
      setStockTarget(null);
      setStockNote('');
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void qc.invalidateQueries({ queryKey: ['admin-inventory-logs'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      pushToast({
        variant: 'success',
        title: `Đã cập nhật tồn kho ${res.product.name}`,
        description: `Tồn trước: ${formatDecimalVN(res.adjustment.stock_before)} → Tồn mới: ${formatDecimalVN(res.adjustment.stock_after)} ${res.product.unit}`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Điều chỉnh tồn kho thất bại',
        description: err instanceof ApiClientError ? err.message : 'Vui lòng thử lại.',
      });
    },
  });

  const saveProductMutation = useMutation({
    mutationFn: async () => {
      const cleaned: AdminProductPayload = {
        ...formState,
        image_url: formState.image_url?.trim() || null,
        description: formState.description?.trim() || null,
      };
      if (editingProduct) {
        const { stock_qty: _unused, ...updatePayload } = cleaned;
        void _unused;
        return adminApi.updateProduct(editingProduct.id, updatePayload);
      }
      return adminApi.createProduct(cleaned);
    },
    onSuccess: (saved) => {
      setFormOpen(false);
      setEditingProduct(null);
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['categories'] });
      pushToast({
        variant: 'success',
        title: editingProduct
          ? `Đã lưu thay đổi sản phẩm ${saved.name}`
          : `Đã thêm mới sản phẩm ${saved.name}`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Lưu sản phẩm thất bại',
        description: err instanceof ApiClientError ? err.message : 'Vui lòng kiểm tra lại dữ liệu.',
      });
    },
  });

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormState({
      ...EMPTY_FORM,
      category_id: categories[0]?.id ?? '',
    });
    setFormOpen(true);
  };

  const openEditModal = (product: ProductDto) => {
    setEditingProduct(product);
    setFormState({
      category_id: product.category_id,
      name: product.name,
      sku: product.sku,
      description: product.description ?? '',
      image_url: product.image_url ?? '',
      unit: product.unit,
      weight_kg_per_unit: product.weight_kg_per_unit,
      price: product.price,
      stock_qty: product.stock_qty,
      low_stock_threshold: product.low_stock_threshold,
      min_order_qty: product.min_order_qty,
      certification: product.certification,
      origin: product.origin,
      is_active: product.is_active,
    });
    setFormOpen(true);
  };

  const parsedDelta = Number(stockDeltaText.trim().replace(',', '.'));
  const deltaValid = Number.isFinite(parsedDelta) && parsedDelta !== 0;
  const previewStockAfter =
    stockTarget && deltaValid
      ? Math.round((stockTarget.stock_qty + parsedDelta) * 100) / 100
      : null;

  const products = productsRes?.data ?? [];
  const logs = logsRes?.data ?? [];

  const inputClass =
    'mt-1 block w-full min-h-[42px] rounded-xl border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Sản phẩm, Giá sỉ theo ngày &amp; Tồn kho
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Sửa giá sỉ trực tiếp trên bảng, nhập/điều chỉnh tồn kho và kiểm tra nhật ký xuất nhập.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-line bg-white p-1">
            <button
              type="button"
              onClick={() => setTab('products')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${tab === 'products' ? 'bg-blue-50 text-primary' : 'text-ink-secondary hover:text-ink'
                }`}
            >
              <Package className="h-3.5 w-3.5" />
              Danh mục ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${tab === 'logs' ? 'bg-blue-50 text-primary' : 'text-ink-secondary hover:text-ink'
                }`}
            >
              <History className="h-3.5 w-3.5" />
              Nhật ký kho
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Thêm sản phẩm
          </button>
        </div>
      </div>

      {tab === 'products' ? (
        <>
          {/* Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card sm:flex-row sm:items-center">
            <div className="flex min-h-[42px] flex-1 items-center rounded-full border border-line bg-white px-3.5 focus-within:border-primary">
              <Search className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              <label htmlFor="admin-prod-search" className="sr-only">
                Tìm kiếm sản phẩm
              </label>
              <input
                id="admin-prod-search"
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Tìm tên sản phẩm, mã SKU hoặc vùng trồng..."
                className="mx-2 flex-1 bg-transparent text-sm text-ink focus:outline-none"
              />
            </div>

            <select
              aria-label="Lọc theo nhóm hàng"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[42px] rounded-full border border-line bg-white px-4 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">Tất cả nhóm hàng</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (lowStockOnly) next.delete('low_stock');
                else next.set('low_stock', 'true');
                setSearchParams(next, { replace: true });
              }}
              aria-pressed={lowStockOnly}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${lowStockOnly
                  ? 'border-amber-400 bg-amber-50 text-amber-950'
                  : 'border-line bg-white text-ink-secondary hover:bg-gray-50'
                }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              Sắp hết hàng
            </button>
          </div>

          {/* Products Table with Inline Price Editing */}
          <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
            {isLoading ? (
              <div className="space-y-3 p-5 animate-pulse">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-14 rounded-xl bg-gray-100" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Chưa có sản phẩm phù hợp"
                  description="Thử xóa bộ lọc hoặc nhấn Thêm sản phẩm mới."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="border-b border-line bg-gray-50 text-xs uppercase text-ink-secondary">
                    <tr>
                      <th className="px-5 py-3 font-medium">Sản phẩm</th>
                      <th className="px-4 py-3 font-medium">Quy cách</th>
                      <th className="px-4 py-3 font-medium">Giá sỉ hôm nay (VND)</th>
                      <th className="px-4 py-3 text-right font-medium">Tồn kho thực</th>
                      <th className="px-4 py-3 text-center font-medium">Hiển thị</th>
                      <th className="px-5 py-3 text-right font-medium">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {products.map((p) => {
                      const draftVal = priceDrafts[p.id];
                      const displayPriceStr = draftVal !== undefined ? draftVal : String(p.price);
                      const numericDraft = Number(displayPriceStr);
                      const isPriceDirty =
                        draftVal !== undefined &&
                        Number.isInteger(numericDraft) &&
                        numericDraft >= 0 &&
                        numericDraft !== p.price;
                      const isLow = p.stock_qty <= p.low_stock_threshold;

                      return (
                        <tr
                          key={p.id}
                          className={`hover:bg-gray-50/60 ${!p.is_active ? 'bg-gray-50/50 opacity-70' : ''}`}
                        >
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={
                                  p.image_url ??
                                  'https://placehold.co/96x72/F8F9FA/5F6368?text=FO'
                                }
                                alt={p.name}
                                width={48}
                                height={36}
                                className="h-9 w-12 shrink-0 rounded-lg border border-line/60 object-cover"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-ink">{p.name}</p>
                                <p className="text-xs text-ink-secondary">
                                  <span className="font-mono">{p.sku}</span> · {p.category_name} ·{' '}
                                  {p.certification}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3 text-xs text-ink-secondary">
                            <p className="font-medium text-ink">Đơn vị: {p.unit}</p>
                            <p>1 {p.unit} = {formatKg(p.weight_kg_per_unit)}</p>
                          </td>

                          {/* Inline Price Editor (FR-07) */}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                step={500}
                                aria-label={`Giá sỉ của ${p.name}`}
                                value={displayPriceStr}
                                onChange={(e) =>
                                  setPriceDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && isPriceDirty) {
                                    inlinePriceMutation.mutate({ id: p.id, price: numericDraft });
                                  }
                                }}
                                className="h-9 w-28 rounded-xl border border-line bg-white px-2.5 text-right text-sm font-semibold text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                              />
                              <span className="text-xs text-ink-secondary">₫</span>
                              {isPriceDirty && (
                                <button
                                  type="button"
                                  disabled={inlinePriceMutation.isPending}
                                  onClick={() =>
                                    inlinePriceMutation.mutate({ id: p.id, price: numericDraft })
                                  }
                                  aria-label={`Lưu giá mới cho ${p.name}`}
                                  className="inline-flex h-9 items-center gap-1 rounded-full bg-success px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Lưu
                                </button>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-ink-secondary">
                              Cập nhật: {formatDateTimeVN(p.price_updated_at)}
                            </p>
                          </td>

                          {/* Live Stock */}
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${p.stock_qty <= 0
                                  ? 'bg-red-50 text-danger'
                                  : isLow
                                    ? 'bg-amber-50 text-amber-900'
                                    : 'bg-emerald-50 text-emerald-800'
                                }`}
                            >
                              {formatDecimalVN(p.stock_qty)} {p.unit}
                            </span>
                            <p className="mt-0.5 text-[11px] text-ink-secondary">
                              Ngưỡng: {formatDecimalVN(p.low_stock_threshold)}
                            </p>
                          </td>

                          {/* Active Switch */}
                          <td className="px-4 py-3 text-center">
                            <button
                              type="button"
                              disabled={toggleActiveMutation.isPending}
                              onClick={() =>
                                toggleActiveMutation.mutate({
                                  id: p.id,
                                  is_active: !p.is_active,
                                })
                              }
                              className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors ${p.is_active
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-line bg-gray-100 text-ink-secondary hover:bg-gray-200'
                                }`}
                            >
                              {p.is_active ? (
                                <>
                                  <Eye className="h-3.5 w-3.5" /> Đang bán
                                </>
                              ) : (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" /> Đang ẩn
                                </>
                              )}
                            </button>
                          </td>

                          {/* Row Actions */}
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setStockTarget(p);
                                  setStockDeltaText('20');
                                  setStockReason('restock');
                                  setStockNote('');
                                }}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-blue-200 bg-blue-50/70 px-3 text-xs font-semibold text-primary hover:bg-blue-100"
                              >
                                <ArrowDownUp className="h-3.5 w-3.5" />
                                Nhập/Sửa tồn
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                aria-label={`Chỉnh sửa ${p.name}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink-secondary hover:bg-gray-50 hover:text-ink"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Inventory Audit Logs Tab (FR-09) */
        <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
          {loadingLogs ? (
            <div className="p-8 text-center text-sm text-ink-secondary">
              Đang tải sổ cái tồn kho...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Chưa có biến động tồn kho"
                description="Mọi thao tác đặt đơn, hủy hoàn kho và nhập hàng đều được ghi nhận tại đây."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-line bg-gray-50 text-xs uppercase text-ink-secondary">
                  <tr>
                    <th className="px-5 py-3 font-medium">Thời gian</th>
                    <th className="px-4 py-3 font-medium">Sản phẩm</th>
                    <th className="px-4 py-3 font-medium">Loại biến động</th>
                    <th className="px-4 py-3 text-right font-medium">Thay đổi</th>
                    <th className="px-4 py-3 text-right font-medium">Trước → Sau</th>
                    <th className="px-5 py-3 font-medium">Ghi chú / Người thực hiện</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {logs.map((log) => {
                    const meta = LOG_REASON_LABELS[log.reason];
                    return (
                      <tr key={log.id} className="hover:bg-gray-50/60">
                        <td className="px-5 py-3 text-xs text-ink-secondary">
                          {formatDateTimeVN(log.created_at)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink">{log.product_name}</p>
                          <p className="text-xs font-mono text-ink-secondary">{log.product_sku}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                          {log.order_code && (
                            <span className="ml-1.5 font-mono text-xs font-semibold text-ink">
                              {log.order_code}
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold ${log.change_qty > 0 ? 'text-success' : 'text-danger'
                            }`}
                        >
                          {log.change_qty > 0 ? '+' : ''}
                          {formatDecimalVN(log.change_qty)} {log.product_unit}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-ink-secondary">
                          {formatDecimalVN(log.stock_before)} →{' '}
                          <strong className="text-ink">{formatDecimalVN(log.stock_after)}</strong>
                        </td>
                        <td className="px-5 py-3 text-xs text-ink-secondary">
                          <p className="text-ink">{log.note ?? '-'}</p>
                          <p className="text-[11px]">Bởi: {log.created_by_name}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Stock Adjustment Modal (FR-07, FR-09) */}
      {stockTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Điều chỉnh tồn kho"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-search-hover">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-ink">Nhập kho / Điều chỉnh tồn</h2>
                <p className="text-xs text-ink-secondary">
                  {stockTarget.name} ({stockTarget.sku}) · Tồn hiện tại:{' '}
                  <strong className="text-ink">
                    {formatDecimalVN(stockTarget.stock_qty)} {stockTarget.unit}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                aria-label="Đóng"
                className="rounded-full p-1.5 text-ink-secondary hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!deltaValid) return;
                stockAdjustMutation.mutate({
                  id: stockTarget.id,
                  delta_qty: parsedDelta,
                  reason: stockReason,
                  note: stockNote.trim() || undefined,
                });
              }}
              className="mt-5 space-y-4"
            >
              <div>
                <label htmlFor="stock-reason" className="block text-xs font-semibold text-ink">
                  Loại thao tác
                </label>
                <select
                  id="stock-reason"
                  value={stockReason}
                  onChange={(e) => setStockReason(e.target.value as 'restock' | 'adjust')}
                  className={inputClass}
                >
                  <option value="restock">Nhập hàng mới vào kho (Restock)</option>
                  <option value="adjust">Điều chỉnh kiểm kê / hao hụt (Adjust)</option>
                </select>
              </div>

              <div>
                <label htmlFor="stock-delta" className="block text-xs font-semibold text-ink">
                  Số lượng thay đổi ({stockTarget.unit}) - nhập dương để tăng, âm để giảm (VD: 25
                  hoặc -5,5)
                </label>
                <input
                  id="stock-delta"
                  type="text"
                  inputMode="decimal"
                  value={stockDeltaText}
                  onChange={(e) => setStockDeltaText(e.target.value)}
                  className={inputClass}
                />
                {previewStockAfter !== null && (
                  <p
                    className={`mt-1.5 text-xs font-medium ${previewStockAfter < 0 ? 'text-danger' : 'text-emerald-800'
                      }`}
                  >
                    Tồn sau điều chỉnh:{' '}
                    <strong>
                      {formatDecimalVN(previewStockAfter)} {stockTarget.unit}
                    </strong>
                    {previewStockAfter < 0 && ' (Không được phép âm!)'}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="stock-note" className="block text-xs font-semibold text-ink">
                  Ghi chú phiếu kho
                </label>
                <input
                  id="stock-note"
                  type="text"
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  placeholder="VD: Nhập lô Đà Lạt sáng 04:30 / Kiểm kê loại hàng dập"
                  className={inputClass}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStockTarget(null)}
                  className="min-h-[42px] rounded-full border border-line px-5 text-sm font-medium text-ink"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={
                    !deltaValid ||
                    (previewStockAfter !== null && previewStockAfter < 0) ||
                    stockAdjustMutation.isPending
                  }
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {stockAdjustMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Xác nhận cập nhật
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-line bg-white p-6 shadow-search-hover">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-bold text-ink">
                {editingProduct ? `Chỉnh sửa: ${editingProduct.name}` : 'Thêm sản phẩm sạch mới'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Đóng"
                className="rounded-full p-1.5 text-ink-secondary hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveProductMutation.mutate();
              }}
              className="mt-4 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="prod-name" className="block text-xs font-semibold text-ink">
                    Tên sản phẩm *
                  </label>
                  <input
                    id="prod-name"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="prod-sku" className="block text-xs font-semibold text-ink">
                    Mã SKU *
                  </label>
                  <input
                    id="prod-sku"
                    required
                    value={formState.sku}
                    onChange={(e) => setFormState((s) => ({ ...s, sku: e.target.value }))}
                    placeholder="RAU-006"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-semibold text-ink">
                    Nhóm hàng *
                  </label>
                  <select
                    id="prod-cat"
                    required
                    value={formState.category_id}
                    onChange={(e) => setFormState((s) => ({ ...s, category_id: e.target.value }))}
                    className={inputClass}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-cert" className="block text-xs font-semibold text-ink">
                    Chứng nhận *
                  </label>
                  <select
                    id="prod-cert"
                    value={formState.certification}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        certification: e.target.value as ProductCertification,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="VietGAP">VietGAP</option>
                    <option value="GlobalGAP">GlobalGAP</option>
                    <option value="HACCP">HACCP</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-unit" className="block text-xs font-semibold text-ink">
                    Đơn vị bán *
                  </label>
                  <select
                    id="prod-unit"
                    value={formState.unit}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, unit: e.target.value as ProductUnit }))
                    }
                    className={inputClass}
                  >
                    <option value="kg">kg</option>
                    <option value="bó">bó</option>
                    <option value="khay">khay</option>
                    <option value="thùng">thùng</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-weight" className="block text-xs font-semibold text-ink">
                    Quy đổi kg / đơn vị *
                  </label>
                  <input
                    id="prod-weight"
                    type="number"
                    step="0.05"
                    min="0.05"
                    required
                    value={formState.weight_kg_per_unit}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        weight_kg_per_unit: Number(e.target.value),
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="prod-price" className="block text-xs font-semibold text-ink">
                    Giá sỉ (VND) *
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={formState.price}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, price: Number(e.target.value) }))
                    }
                    className={inputClass}
                  />
                </div>

                {!editingProduct && (
                  <div>
                    <label htmlFor="prod-stock" className="block text-xs font-semibold text-ink">
                      Tồn kho khởi tạo
                    </label>
                    <input
                      id="prod-stock"
                      type="number"
                      min={0}
                      step="0.5"
                      value={formState.stock_qty ?? 0}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, stock_qty: Number(e.target.value) }))
                      }
                      className={inputClass}
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="prod-threshold" className="block text-xs font-semibold text-ink">
                    Ngưỡng cảnh báo sắp hết
                  </label>
                  <input
                    id="prod-threshold"
                    type="number"
                    min={0}
                    step="1"
                    value={formState.low_stock_threshold}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        low_stock_threshold: Number(e.target.value),
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="prod-min" className="block text-xs font-semibold text-ink">
                    Số lượng đặt tối thiểu
                  </label>
                  <input
                    id="prod-min"
                    type="number"
                    min="0.1"
                    step="0.5"
                    value={formState.min_order_qty}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, min_order_qty: Number(e.target.value) }))
                    }
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prod-origin" className="block text-xs font-semibold text-ink">
                    Xuất xứ / vùng trồng *
                  </label>
                  <input
                    id="prod-origin"
                    required
                    value={formState.origin}
                    onChange={(e) => setFormState((s) => ({ ...s, origin: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prod-img" className="block text-xs font-semibold text-ink">
                    Đường dẫn ảnh sản phẩm (URL)
                  </label>
                  <input
                    id="prod-img"
                    type="url"
                    value={formState.image_url ?? ''}
                    onChange={(e) => setFormState((s) => ({ ...s, image_url: e.target.value }))}
                    placeholder="https://..."
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prod-desc" className="block text-xs font-semibold text-ink">
                    Mô tả ngắn
                  </label>
                  <textarea
                    id="prod-desc"
                    rows={2}
                    value={formState.description ?? ''}
                    onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                    className="mt-1 block w-full rounded-xl border border-line bg-white p-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[42px] rounded-full border border-line px-5 text-sm font-medium text-ink"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saveProductMutation.isPending}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saveProductMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingProduct ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
