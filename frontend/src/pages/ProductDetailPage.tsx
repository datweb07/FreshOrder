import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Package,
  Scale,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import { catalogApi } from '../api/catalog.api';
import { MainLayout } from '../components/layout/MainLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { useCartStore } from '../stores/cart-store';
import { useToastStore } from '../stores/toast-store';
import { calculateLineTotal, calculateLineWeightKg } from '../utils/cart-math';
import {
  formatDateTimeVN,
  formatDecimalVN,
  formatKg,
  formatVnd,
  getCategoryDotColor,
} from '../utils/format';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState<number>(1);

  const addItem = useCartStore((s) => s.addItem);
  const cartItems = useCartStore((s) => s.items);
  const pushToast = useToastStore((s) => s.push);

  const {
    data: product,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['product', id],
    queryFn: () => catalogApi.getProductById(id!),
    enabled: Boolean(id),
    refetchInterval: 8_000,
  });

  useEffect(() => {
    if (product) {
      setQuantity((prev) => (prev < product.min_order_qty ? product.min_order_qty : prev));
    }
  }, [product]);

  if (isLoading) {
    return (
      <MainLayout>
        <div className="mx-auto max-w-5xl animate-pulse px-4 py-10 sm:px-6">
          <div className="h-5 w-32 rounded bg-gray-100" />
          <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2">
            <div className="aspect-[4/3] rounded-3xl bg-gray-100" />
            <div className="space-y-4">
              <div className="h-8 w-3/4 rounded bg-gray-100" />
              <div className="h-6 w-1/3 rounded bg-gray-100" />
              <div className="h-24 rounded-2xl bg-gray-100" />
              <div className="h-12 w-full rounded-full bg-gray-100" />
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (isError || !product) {
    return (
      <MainLayout>
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <EmptyState
            title="Không tìm thấy sản phẩm"
            description="Sản phẩm này không tồn tại hoặc đã ngừng kinh doanh."
            action={
              <Link
                to="/products"
                className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-6 text-sm font-medium text-white hover:bg-blue-700"
              >
                Quay về danh mục sỉ
              </Link>
            }
          />
        </div>
      </MainLayout>
    );
  }

  const inCart = cartItems.find((i) => i.product_id === product.id);
  const lineTotal = calculateLineTotal(quantity, product.price);
  const lineWeightKg = calculateLineWeightKg(quantity, product.weight_kg_per_unit);
  const isOut = product.stock_qty <= 0;
  const exceedsStock = (inCart?.quantity ?? 0) + quantity > product.stock_qty;

  const handleAdd = (goToCart: boolean) => {
    if (isOut) {
      pushToast({ variant: 'error', title: 'Sản phẩm hiện đã hết hàng' });
      return;
    }
    if (exceedsStock) {
      pushToast({
        variant: 'warning',
        title: 'Số lượng vượt tồn kho khả dụng',
        description: `Kho chỉ còn ${formatDecimalVN(product.stock_qty)} ${product.unit}.`,
      });
      return;
    }
    addItem(product, quantity);
    pushToast({
      variant: 'success',
      title: `Đã thêm ${formatDecimalVN(quantity)} ${product.unit} ${product.name}`,
      description: `Thành tiền: ${formatVnd(lineTotal)} (${formatKg(lineWeightKg)})`,
    });
    if (goToCart) {
      navigate('/cart');
    }
  };

  return (
    <MainLayout>
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link
          to="/products"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Quay lại danh mục sỉ
        </Link>

        <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2">
          {/* Product Image */}
          <div className="overflow-hidden rounded-3xl border border-line bg-gray-50">
            <img
              src={
                product.image_url ?? 'https://placehold.co/600x450/F8F9FA/5F6368?text=FreshOrder'
              }
              alt={product.name}
              width={600}
              height={450}
              className="aspect-[4/3] w-full object-cover"
            />
          </div>

          {/* Product Details */}
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink-secondary">
                <span
                  className={`h-2 w-2 rounded-full ${getCategoryDotColor(product.category_color)}`}
                  aria-hidden="true"
                />
                {product.category_name}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-lime-400 bg-lime-50 px-3 py-1 text-xs font-semibold text-lime-900">
                <ShieldCheck className="h-3.5 w-3.5 text-fresh-green" aria-hidden="true" />
                {product.certification}
              </span>
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-mono text-ink-secondary">
                SKU: {product.sku}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {product.name}
            </h1>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-primary">{formatVnd(product.price)}</span>
              <span className="text-sm text-ink-secondary">/ {product.unit}</span>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              Cập nhật giá sỉ lúc: {formatDateTimeVN(product.price_updated_at)}
            </p>

            {/* Key Specs */}
            <div className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-line/80 bg-gray-50/60 p-4 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <Package className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <div>
                  <p className="text-xs text-ink-secondary">Tồn kho khả dụng</p>
                  <p className={`font-semibold ${isOut ? 'text-danger' : 'text-success'}`}>
                    {isOut ? 'Hết hàng' : `${formatDecimalVN(product.stock_qty)} ${product.unit}`}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Scale className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-xs text-ink-secondary">Quy đổi trọng lượng xe tải</p>
                  <p className="font-semibold text-ink">
                    1 {product.unit} = {formatKg(product.weight_kg_per_unit)}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 sm:col-span-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-fresh-carrot" aria-hidden="true" />
                <div>
                  <p className="text-xs text-ink-secondary">Xuất xứ</p>
                  <p className="font-medium text-ink">{product.origin}</p>
                </div>
              </div>
            </div>

            {product.description && (
              <p className="mt-4 text-sm leading-relaxed text-ink-secondary">
                {product.description}
              </p>
            )}

            {/* Quantity & Live Preview */}
            <div className="mt-6 rounded-2xl border border-line bg-white p-4 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Chọn số lượng ({product.unit})
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Hỗ trợ nhập số thập phân bằng dấu phẩy (VD: 3,5). Tối thiểu{' '}
                    {formatDecimalVN(product.min_order_qty)} {product.unit}.
                  </p>
                </div>
                <QuantityStepper
                  value={quantity}
                  min={product.min_order_qty}
                  max={product.stock_qty > 0 ? product.stock_qty : undefined}
                  step={product.unit === 'kg' ? 0.5 : 1}
                  unit={product.unit}
                  productName={product.name}
                  onChange={setQuantity}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-3 text-sm">
                <span className="text-ink-secondary">
                  Khối lượng: <strong className="text-ink">{formatKg(lineWeightKg)}</strong>
                </span>
                <span className="text-ink-secondary">
                  Thành tiền:{' '}
                  <strong className="text-lg font-bold text-primary">{formatVnd(lineTotal)}</strong>
                </span>
              </div>

              {inCart && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  Trong giỏ hàng hiện đã có {formatDecimalVN(inCart.quantity)} {product.unit}.
                </p>
              )}

              {exceedsStock && !isOut && (
                <p role="alert" className="mt-2 text-xs font-medium text-danger">
                  Tổng số lượng đặt ({formatDecimalVN((inCart?.quantity ?? 0) + quantity)}{' '}
                  {product.unit}) đang vượt tồn kho còn lại ({formatDecimalVN(product.stock_qty)}{' '}
                  {product.unit}).
                </p>
              )}

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={isOut}
                  onClick={() => handleAdd(false)}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-ink-secondary"
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  Thêm vào giỏ
                </button>
                <button
                  type="button"
                  disabled={isOut}
                  onClick={() => handleAdd(true)}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-blue-50 disabled:cursor-not-allowed disabled:border-line disabled:text-ink-secondary"
                >
                  Thêm &amp; xem giỏ hàng
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
