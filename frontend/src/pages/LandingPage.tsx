import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Clock,
  PackageCheck,
  Search,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react';
import { catalogApi } from '../api/catalog.api';
import { CategoryChip } from '../components/ui/CategoryChip';
import { useAuthStore } from '../stores/auth-store';
import { useCartStore } from '../stores/cart-store';
import { calculateCartTotals } from '../utils/cart-math';
import { formatDecimalVN, formatVnd } from '../utils/format';

export function LandingPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const user = useAuthStore((s) => s.user);
  const restaurant = useAuthStore((s) => s.restaurant);
  const cartItems = useCartStore((s) => s.items);
  const cartTotals = calculateCartTotals(cartItems);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => catalogApi.getCategories(),
    staleTime: 60_000,
  });

  const { data: suggestionsData, isFetching: loadingSuggestions } = useQuery({
    queryKey: ['landing-suggestions', debouncedQ],
    queryFn: () => catalogApi.getProducts({ q: debouncedQ, limit: 6 }),
    enabled: debouncedQ.length >= 1,
  });

  const suggestions = suggestionsData?.data ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    const trimmed = searchInput.trim();
    navigate(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      {/* Google-style ultra-minimal top utility bar */}
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-end gap-3 px-4 sm:px-6">
        <Link
          to="/products"
          className="rounded-full px-3.5 py-2 text-sm font-medium text-ink-secondary hover:bg-gray-100 hover:text-ink"
        >
          Danh mục sỉ
        </Link>

        {user?.role === 'restaurant' && (
          <Link
            to="/orders"
            className="hidden rounded-full px-3.5 py-2 text-sm font-medium text-ink-secondary hover:bg-gray-100 hover:text-ink sm:inline-flex"
          >
            Lịch sử đơn
          </Link>
        )}

        {user?.role !== 'supplier_admin' && (
          <Link
            to="/cart"
            aria-label="Mở giỏ hàng"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-sm font-medium text-ink hover:shadow-card"
          >
            <ShoppingCart className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Giỏ hàng</span>
            {cartTotals.itemCount > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-white">
                {cartTotals.itemCount}
              </span>
            )}
          </Link>
        )}

        {user ? (
          <Link
            to={user.role === 'supplier_admin' ? '/admin' : '/products'}
            className="inline-flex min-h-[40px] items-center rounded-full bg-primary px-5 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            {user.role === 'supplier_admin'
              ? 'Vào Admin NCC'
              : restaurant?.name ?? user.full_name}
          </Link>
        ) : (
          <Link
            to="/login"
            className="inline-flex min-h-[40px] items-center rounded-full bg-primary px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            Đăng nhập
          </Link>
        )}
      </header>

      {/* Main Centered Google-inspired Hero */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-16 pt-8 sm:pt-14">
        <div className="text-center">
          <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
            <span className="text-primary">Fresh</span>
            <span className="text-fresh-green">Order</span>
          </h1>
          <p className="mt-3 text-base text-ink-secondary sm:text-lg">
            Đặt thực phẩm sạch VietGAP / GlobalGAP giá sỉ cho nhà hàng tại TP.HCM
          </p>
        </div>

        {/* Large Pill Search Bar with Live Debounced Suggestions */}
        <div ref={searchBoxRef} className="relative mt-8 w-full max-w-2xl">
          <form onSubmit={handleSubmit} role="search" aria-label="Tìm kiếm sản phẩm thực phẩm sạch">
            <div className="flex min-h-[54px] items-center rounded-full border border-line bg-white px-5 shadow-search transition-shadow focus-within:border-primary/60 focus-within:shadow-search-hover hover:shadow-search-hover">
              <Search className="h-5 w-5 shrink-0 text-ink-secondary" aria-hidden="true" />
              <label htmlFor="landing-search-input" className="sr-only">
                Tìm rau củ, nấm, thịt sạch theo tên hoặc mã sản phẩm
              </label>
              <input
                id="landing-search-input"
                type="search"
                value={searchInput}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setDropdownOpen(true);
                }}
                placeholder="Tìm cải ngọt, cà chua beef, nấm đùi gà, ức gà..."
                autoComplete="off"
                className="mx-3 flex-1 bg-transparent text-base text-ink placeholder:text-ink-secondary/80 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedQ('');
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="mr-1 rounded-full p-1.5 text-ink-secondary hover:bg-gray-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="submit"
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full bg-primary px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                Tìm kiếm
              </button>
            </div>
          </form>

          {/* Suggestions Dropdown */}
          {dropdownOpen && debouncedQ.length >= 1 && (
            <div
              role="listbox"
              aria-label="Gợi ý sản phẩm"
              className="absolute inset-x-0 top-[62px] z-30 overflow-hidden rounded-2xl border border-line bg-white shadow-search-hover"
            >
              {loadingSuggestions ? (
                <p className="px-5 py-4 text-sm text-ink-secondary">Đang tìm sản phẩm phù hợp...</p>
              ) : suggestions.length === 0 ? (
                <p className="px-5 py-4 text-sm text-ink-secondary">
                  Không tìm thấy sản phẩm khớp &ldquo;{debouncedQ}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-line/60">
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={`/products/${item.id}`}
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-gray-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{item.name}</p>
                          <p className="text-xs text-ink-secondary">
                            {item.category_name} · {item.certification} · Tồn:{' '}
                            <span
                              className={
                                item.stock_qty > 0 ? 'font-medium text-success' : 'font-medium text-danger'
                              }
                            >
                              {formatDecimalVN(item.stock_qty)} {item.unit}
                            </span>
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-primary">
                          {formatVnd(item.price)}/{item.unit}
                        </span>
                      </Link>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownOpen(false);
                        navigate(`/products?q=${encodeURIComponent(debouncedQ)}`);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 bg-gray-50/70 px-5 py-3 text-sm font-medium text-primary hover:bg-blue-50/70"
                    >
                      Xem tất cả kết quả cho &ldquo;{debouncedQ}&rdquo;
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Outlined Colorful Category Chips */}
        <div
          aria-label="Lọc nhanh theo nhóm hàng"
          className="mt-6 flex flex-wrap items-center justify-center gap-2.5"
        >
          {categories.map((cat) => (
            <CategoryChip
              key={cat.id}
              label={cat.name}
              colorToken={cat.color_token}
              count={cat.product_count}
              onClick={() => navigate(`/products?category=${encodeURIComponent(cat.slug)}`)}
            />
          ))}
          <Link
            to="/products"
            className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-line bg-white px-4 py-1.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-gray-50 hover:text-ink"
          >
            Xem tất cả
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* 3 Value Proposition Blocks */}
        <section
          aria-label="Ưu điểm nổi bật của FreshOrder"
          className="mt-16 grid w-full grid-cols-1 gap-5 sm:grid-cols-3"
        >
          <article className="rounded-2xl border border-line/90 bg-white p-6 transition-shadow hover:shadow-card">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-primary">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">Đặt dưới 3 phút</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              Tìm sản phẩm tức thời, nhập lẻ 0,5 kg và đặt lại đơn cũ chỉ với 1 chạm ngay trên điện
              thoại lúc cuối ca đêm.
            </p>
          </article>

          <article className="rounded-2xl border border-line/90 bg-white p-6 transition-shadow hover:shadow-card">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-success">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">Tồn kho thực tức thời</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              Hiển thị chính xác số kg còn trong kho FreshOrder Depot, khóa tồn tự động theo giao
              dịch ACID - không bao giờ bán vượt tồn.
            </p>
          </article>

          <article className="rounded-2xl border border-line/90 bg-white p-6 transition-shadow hover:shadow-card">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-fresh-carrot">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">Công nợ minh bạch</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              Linh hoạt thanh toán COD, VietQR tự xác nhận qua SePay hoặc công nợ gối đầu 7 ngày
              đối soát rõ từng đơn hàng.
            </p>
          </article>
        </section>
      </main>

      <footer className="border-t border-line/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-ink-secondary sm:flex-row sm:px-6">
          <p>FreshOrder Depot TP.HCM · Thực phẩm sạch VietGAP / GlobalGAP / HACCP</p>
          <p>Giao hàng sáng sớm 04:00-09:00 · Nhóm 02 - QLDA CNTT</p>
        </div>
      </footer>
    </div>
  );
}
