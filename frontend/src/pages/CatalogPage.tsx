import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Check, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { catalogApi, type ProductsQueryParams } from '../api/catalog.api';
import { MainLayout } from '../components/layout/MainLayout';
import { CategoryChip } from '../components/ui/CategoryChip';
import { EmptyState } from '../components/ui/EmptyState';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { ProductCardSkeleton } from '../components/ui/Skeleton';
import { useCartStore } from '../stores/cart-store';
import { useToastStore } from '../stores/toast-store';
import type { ProductCertification, ProductDto } from '../types/api';
import { formatDecimalVN, formatKg, formatVnd, getCategoryDotColor } from '../utils/format';

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get('q') ?? '';
  const urlCategory = searchParams.get('category') ?? '';
  const urlCert = (searchParams.get('certification') ?? '') as ProductCertification | '';
  const urlSort = (searchParams.get('sort') ?? 'name_asc') as NonNullable<
    ProductsQueryParams['sort']
  >;

  const [searchInput, setSearchInput] = useState(urlQ);
  const [draftQtyById, setDraftQtyById] = useState<Record<string, number>>({});

  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const syncStockAndPrices = useCartStore((s) => s.syncStockAndPrices);
  const pushToast = useToastStore((s) => s.push);

  // Keep search input synced when URL changes externally
  useEffect(() => {
    setSearchInput(urlQ);
  }, [urlQ]);

  // Debounce search query updates to URL
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed !== urlQ) {
        const next = new URLSearchParams(searchParams);
        if (trimmed) next.set('q', trimmed);
        else next.delete('q');
        setSearchParams(next, { replace: true });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, urlQ, searchParams, setSearchParams]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => catalogApi.getCategories(),
    staleTime: 60_000,
  });

  // Live stock polling every 8 seconds (NFR / AT-06)
  const {
    data: productsRes,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['products', { q: urlQ, category: urlCategory, cert: urlCert, sort: urlSort }],
    queryFn: () =>
      catalogApi.getProducts({
        q: urlQ || undefined,
        category: urlCategory || undefined,
        certification: urlCert || undefined,
        sort: urlSort,
        limit: 50,
      }),
    refetchInterval: 8_000,
  });

  const products = productsRes?.data ?? [];

  useEffect(() => {
    const liveList = productsRes?.data;
    if (liveList && liveList.length > 0) {
      syncStockAndPrices(liveList);
    }
  }, [productsRes?.data, syncStockAndPrices]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const getDraftQty = (product: ProductDto): number => {
    return draftQtyById[product.id] ?? Math.max(product.min_order_qty, 1);
  };

  const handleQuickAdd = (product: ProductDto) => {
    const qty = getDraftQty(product);
    if (product.stock_qty <= 0) {
      pushToast({ variant: 'error', title: `${product.name} hiện đã hết hàng` });
      return;
    }
    const inCartQty = cartItems.find((i) => i.product_id === product.id)?.quantity ?? 0;
    if (inCartQty + qty > product.stock_qty) {
      pushToast({
        variant: 'warning',
        title: 'Số lượng vượt tồn kho khả dụng',
        description: `Kho chỉ còn ${formatDecimalVN(product.stock_qty)} ${product.unit}. Bạn đã có ${formatDecimalVN(inCartQty)} ${product.unit} trong giỏ.`,
      });
      return;
    }

    addItem(product, qty);
    pushToast({
      variant: 'success',
      title: `Đã thêm ${formatDecimalVN(qty)} ${product.unit} ${product.name}`,
      description: `Thành tiền tạm tính: ${formatVnd(Math.round((Math.round(qty * 100) * product.price) / 100))}`,
    });
  };

  return (
    <MainLayout>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* Top Title + Search Bar */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Danh mục thực phẩm sạch giá sỉ
            </h1>
            <p className="mt-1 flex items-center gap-2 text-sm text-ink-secondary">
              <span>Tồn kho cập nhật tức thời từ kho FreshOrder Depot TP.HCM</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                <RefreshCw
                  className={`h-3 w-3 ${isFetching ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Trực tuyến
              </span>
            </p>
          </div>

          <div className="relative w-full md:max-w-md">
            <div className="flex min-h-[46px] items-center rounded-full border border-line bg-white px-4 shadow-card focus-within:border-primary/60 focus-within:shadow-search">
              <Search className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
              <label htmlFor="catalog-search" className="sr-only">
                Tìm kiếm sản phẩm
              </label>
              <input
                id="catalog-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm tên rau củ, nấm, thịt hoặc mã SKU..."
                className="mx-2.5 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-secondary/80 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Xóa tìm kiếm"
                  className="rounded-full p-1 text-ink-secondary hover:bg-gray-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Category Chips + Filters */}
        <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo nhóm hàng">
            <button
              type="button"
              onClick={() => updateParam('category', '')}
              aria-pressed={!urlCategory}
              className={`min-h-[38px] rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                !urlCategory
                  ? 'border-primary bg-blue-50 text-primary'
                  : 'border-line bg-white text-ink-secondary hover:bg-gray-50 hover:text-ink'
              }`}
            >
              Tất cả
            </button>
            {categories.map((cat) => (
              <CategoryChip
                key={cat.id}
                label={cat.name}
                colorToken={cat.color_token}
                count={cat.product_count}
                active={urlCategory === cat.slug}
                onClick={() =>
                  updateParam('category', urlCategory === cat.slug ? '' : cat.slug)
                }
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="cert-filter" className="sr-only">
              Lọc theo chứng nhận
            </label>
            <select
              id="cert-filter"
              value={urlCert}
              onChange={(e) => updateParam('certification', e.target.value)}
              className="min-h-[40px] rounded-full border border-line bg-white px-4 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">Mọi chứng nhận</option>
              <option value="VietGAP">VietGAP</option>
              <option value="GlobalGAP">GlobalGAP</option>
              <option value="HACCP">HACCP</option>
            </select>

            <label htmlFor="sort-select" className="sr-only">
              Sắp xếp sản phẩm
            </label>
            <select
              id="sort-select"
              value={urlSort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="min-h-[40px] rounded-full border border-line bg-white px-4 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="name_asc">Mặc định (Nhóm hàng)</option>
              <option value="price_asc">Giá tăng dần</option>
              <option value="price_desc">Giá giảm dần</option>
              <option value="stock_desc">Tồn kho nhiều nhất</option>
            </select>
          </div>
        </div>

        {/* Product Grid */}
        <div className="mt-8">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="flex flex-col items-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-10 text-center"
            >
              <AlertCircle className="h-8 w-8 text-danger" aria-hidden="true" />
              <p className="mt-2 font-semibold text-ink">Không thể tải danh mục sản phẩm</p>
              <p className="mt-1 text-sm text-ink-secondary">
                Vui lòng kiểm tra kết nối backend hoặc thử tải lại.
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="mt-4 min-h-[40px] rounded-full bg-primary px-5 text-sm font-medium text-white hover:bg-blue-700"
              >
                Thử lại
              </button>
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="Không tìm thấy sản phẩm phù hợp"
              description="Thử xóa bộ lọc hoặc tìm bằng tên khác (ví dụ: cải ngọt, cà chua, nấm)."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSearchParams({}, { replace: true });
                  }}
                  className="min-h-[44px] rounded-full border border-line bg-white px-5 text-sm font-medium text-primary hover:bg-blue-50"
                >
                  Xem toàn bộ sản phẩm
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => {
                const inCart = cartItems.find((i) => i.product_id === product.id);
                const isOut = product.stock_qty <= 0;
                const isLow = !isOut && product.stock_qty <= product.low_stock_threshold;
                const draftQty = getDraftQty(product);

                return (
                  <article
                    key={product.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-line/90 bg-white transition-shadow hover:shadow-search"
                  >
                    <Link to={`/products/${product.id}`} className="group relative block overflow-hidden bg-gray-50">
                      <img
                        src={
                          product.image_url ??
                          'https://placehold.co/600x450/F8F9FA/5F6368?text=FreshOrder'
                        }
                        alt={product.name}
                        width={600}
                        height={450}
                        loading="lazy"
                        decoding="async"
                        className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-lime-400/70 bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-lime-900 shadow-sm">
                        <ShieldCheck className="h-3.5 w-3.5 text-fresh-green" aria-hidden="true" />
                        {product.certification}
                      </span>
                    </Link>

                    <div className="flex flex-1 flex-col p-4">
                      {/* Category dot + Stock status */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                          <span
                            className={`h-2 w-2 rounded-full ${getCategoryDotColor(product.category_color)}`}
                            aria-hidden="true"
                          />
                          {product.category_name}
                        </span>

                        {isOut ? (
                          <span className="font-semibold text-danger">Hết hàng</span>
                        ) : isLow ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-900">
                            Sắp hết: {formatDecimalVN(product.stock_qty)} {product.unit}
                          </span>
                        ) : (
                          <span className="font-medium text-success">
                            Còn {formatDecimalVN(product.stock_qty)} {product.unit}
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/products/${product.id}`}
                        className="mt-2 line-clamp-2 text-base font-semibold text-ink hover:text-primary"
                      >
                        {product.name}
                      </Link>

                      <p className="mt-1 text-xs text-ink-secondary">
                        {product.origin}
                        {product.unit !== 'kg' && (
                          <span> · 1 {product.unit} = {formatKg(product.weight_kg_per_unit)}</span>
                        )}
                      </p>

                      {/* Price */}
                      <div className="mt-3 flex items-baseline justify-between">
                        <div>
                          <span className="text-lg font-bold text-ink">
                            {formatVnd(product.price)}
                          </span>
                          <span className="text-xs text-ink-secondary"> / {product.unit}</span>
                        </div>
                        {inCart && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-primary">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Trong giỏ: {formatDecimalVN(inCart.quantity)}
                          </span>
                        )}
                      </div>

                      {/* Quick Decimal Qty + Add button */}
                      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                        <QuantityStepper
                          compact
                          value={draftQty}
                          min={product.min_order_qty}
                          max={product.stock_qty > 0 ? product.stock_qty : undefined}
                          step={product.unit === 'kg' ? 0.5 : 1}
                          unit={product.unit}
                          productName={product.name}
                          onChange={(next) =>
                            setDraftQtyById((prev) => ({ ...prev, [product.id]: next }))
                          }
                        />
                        <button
                          type="button"
                          disabled={isOut}
                          onClick={() => handleQuickAdd(product)}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-full bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-ink-secondary"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          Thêm
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
