import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { adminApi } from '../../api/admin.api';
import type { OrderStatus } from '../../types/api';
import { formatDateVN, formatDecimalVN, formatVnd, ORDER_STATUS_META } from '../../utils/format';

const STATUS_CHART_COLORS: Record<OrderStatus, string> = {
  pending: '#FBBC04',
  confirmed: '#1A73E8',
  delivering: '#FB8C00',
  delivered: '#34A853',
  cancelled: '#EA4335',
};

export function AdminDashboardPage() {
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => adminApi.getDashboard(),
    refetchInterval: 10_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl border border-line bg-white p-5" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="h-80 rounded-2xl border border-line bg-white lg:col-span-2" />
          <div className="h-80 rounded-2xl border border-line bg-white" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-white p-8 text-center">
        <p className="font-semibold text-ink">Không thể tải dữ liệu Dashboard</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-4 min-h-[40px] rounded-full bg-primary px-5 text-sm font-medium text-white"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const revenueChartData = data.revenue_by_day.map((d) => ({
    ...d,
    shortDate: formatDateVN(d.date).slice(0, 5),
  }));

  const statusChartData = data.orders_by_status
    .filter((s) => s.count > 0)
    .map((s) => ({
      ...s,
      name: ORDER_STATUS_META[s.status].label,
      color: STATUS_CHART_COLORS[s.status],
    }));

  const totalOrdersAll = data.orders_by_status.reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Tổng quan vận hành kho</h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Theo dõi doanh thu 7 ngày, trạng thái đơn hàng và cảnh báo tồn kho FreshOrder Depot.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-gray-50"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin text-primary' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Doanh thu 7 ngày gần nhất</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-primary">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-ink">{formatVnd(data.kpis.revenue_7d)}</p>
          <p className="mt-1 text-xs text-ink-secondary">
            Hôm nay: <strong className="text-ink">{formatVnd(data.kpis.today_revenue)}</strong> (
            {data.kpis.today_orders} đơn)
          </p>
        </article>

        <Link
          to="/admin/orders?status=pending"
          className="block rounded-2xl border border-amber-200 bg-white p-5 shadow-card transition-shadow hover:shadow-search"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-900">Đơn mới chờ xác nhận</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-amber-900">{data.kpis.pending_orders} đơn</p>
          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-primary">
            Mở danh sách duyệt đơn <ArrowRight className="h-3.5 w-3.5" />
          </p>
        </Link>

        <Link
          to="/admin/debts"
          className="block rounded-2xl border border-line bg-white p-5 shadow-card transition-shadow hover:shadow-search"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Tổng công nợ phải thu</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-fresh-carrot">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-ink">
            {formatVnd(data.kpis.total_receivable_debt)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Quá hạn:{' '}
            <strong
              className={data.kpis.total_overdue_debt > 0 ? 'text-danger' : 'text-success'}
            >
              {formatVnd(data.kpis.total_overdue_debt)}
            </strong>
          </p>
        </Link>

        <Link
          to="/admin/products?low_stock=true"
          className="block rounded-2xl border border-red-200 bg-white p-5 shadow-card transition-shadow hover:shadow-search"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-danger">Cảnh báo sắp hết hàng</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-danger">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-danger">
            {data.kpis.low_stock_count} sản phẩm
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-primary">
            Nhập kho điều chỉnh ngay <ArrowRight className="h-3.5 w-3.5" />
          </p>
        </Link>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 7-Day Revenue BarChart */}
        <section className="rounded-2xl border border-line bg-white p-5 shadow-card lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-ink">Doanh thu 7 ngày gần nhất</h2>
              <p className="text-xs text-ink-secondary">
                Tổng {data.kpis.total_orders_7d} đơn hợp lệ (không tính đơn hủy)
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueChartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEFF1" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: '#5F6368', fontSize: 12 }}
                  axisLine={{ stroke: '#DADCE0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) =>
                    v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}tr` : `${Math.round(v / 1000)}k`
                  }
                  tick={{ fill: '#5F6368', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  formatter={(value: number) => [formatVnd(value), 'Doanh thu']}
                  labelFormatter={(label) => `Ngày ${label}`}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #DADCE0',
                    boxShadow: '0 2px 10px rgba(32,33,36,0.12)',
                    fontSize: 13,
                  }}
                />
                <Bar dataKey="revenue" fill="#1A73E8" radius={[8, 8, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Order Status Donut Chart */}
        <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <h2 className="text-base font-bold text-ink">Đơn hàng theo trạng thái</h2>
          <p className="text-xs text-ink-secondary">Tổng toàn hệ thống: {totalOrdersAll} đơn</p>

          <div className="mt-2 h-52 w-full">
            {statusChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-ink-secondary">
                Chưa có dữ liệu đơn hàng
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {statusChartData.map((entry) => (
                      <Cell key={entry.status} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [`${value} đơn`, name]}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #DADCE0',
                      fontSize: 13,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <ul className="mt-2 space-y-1.5 text-xs">
            {data.orders_by_status.map((item) => (
              <li key={item.status} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-secondary">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: STATUS_CHART_COLORS[item.status] }}
                  />
                  {ORDER_STATUS_META[item.status].label}
                </span>
                <strong className="font-semibold text-ink">{item.count}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Low Stock Alerts Table */}
      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink">Sản phẩm sắp hết hàng / cần nhập kho</h2>
          </div>
          <Link
            to="/admin/products?low_stock=true"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Quản lý tồn kho →
          </Link>
        </div>

        {data.low_stock_products.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-secondary">
            Tất cả sản phẩm đang ở mức tồn kho an toàn.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-ink-secondary">
                <tr>
                  <th className="px-5 py-3 font-medium">Sản phẩm</th>
                  <th className="px-4 py-3 font-medium">Nhóm</th>
                  <th className="px-4 py-3 text-right font-medium">Giá sỉ hiện tại</th>
                  <th className="px-4 py-3 text-right font-medium">Tồn hiện tại</th>
                  <th className="px-5 py-3 text-right font-medium">Ngưỡng cảnh báo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {data.low_stock_products.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{p.name}</p>
                      <p className="text-xs font-mono text-ink-secondary">{p.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">{p.category_name}</td>
                    <td className="px-4 py-3 text-right text-ink">
                      {formatVnd(p.price)}/{p.unit}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          p.stock_qty <= 0
                            ? 'bg-red-50 text-danger'
                            : 'bg-amber-50 text-amber-900'
                        }`}
                      >
                        {formatDecimalVN(p.stock_qty)} {p.unit}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right text-ink-secondary">
                      {formatDecimalVN(p.low_stock_threshold)} {p.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
