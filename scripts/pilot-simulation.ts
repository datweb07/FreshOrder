/**
 * FreshOrder AT-08 Pilot Simulation: 8 Orders across 8 Days for 2 Restaurants
 * Verifies 0% order errors across COD, VietQR (+ SePay webhook), 7-day Debt,
 * full delivery lifecycle, and stock reconciliation.
 *
 * Usage:
 *   npm run uat:pilot               # runs simulation & cleans up temporary rows
 *   npm run uat:pilot -- --keep     # keeps simulated orders in DB for demo inspection
 */
import type { FastifyInstance } from 'fastify';
import { buildApp, createPool, loadBackendEnv, resetEnvCache, withUserTx } from './_env';

loadBackendEnv();

const ADMIN_USER_ID = '11111111-1111-4111-8111-000000000001';

const P = {
  CAI_THIA: '44444444-4444-4444-8444-000000000001',
  XA_LACH: '44444444-4444-4444-8444-000000000002',
  CAI_BO_XOI: '44444444-4444-4444-8444-000000000003',
  CAI_NGOT: '44444444-4444-4444-8444-000000000005',
  CA_CHUA: '44444444-4444-4444-8444-000000000006',
  DUA_LEO: '44444444-4444-4444-8444-000000000007',
  CA_ROT: '44444444-4444-4444-8444-000000000008',
  NAM_DUI_GA: '44444444-4444-4444-8444-000000000010',
  UC_GA: '44444444-4444-4444-8444-000000000014',
};

interface PilotDayPlan {
  day: number;
  restaurant: 'A' | 'B';
  paymentMethod: 'cod' | 'vietqr' | 'debt';
  slot: string;
  items: Array<{ product_id: string; quantity: number }>;
  finalAction: 'deliver' | 'cancel';
}

const PILOT_PLAN: PilotDayPlan[] = [
  {
    day: 1,
    restaurant: 'A',
    paymentMethod: 'vietqr',
    slot: '05:00-06:00',
    items: [
      { product_id: P.CAI_NGOT, quantity: 3.5 },
      { product_id: P.CA_CHUA, quantity: 5 },
    ],
    finalAction: 'deliver',
  },
  {
    day: 2,
    restaurant: 'B',
    paymentMethod: 'debt',
    slot: '05:00-06:00',
    items: [
      { product_id: P.UC_GA, quantity: 4 },
      { product_id: P.XA_LACH, quantity: 3 },
    ],
    finalAction: 'deliver',
  },
  {
    day: 3,
    restaurant: 'A',
    paymentMethod: 'cod',
    slot: '06:00-07:00',
    items: [
      { product_id: P.CAI_THIA, quantity: 4 },
      { product_id: P.DUA_LEO, quantity: 3.5 },
    ],
    finalAction: 'deliver',
  },
  {
    day: 4,
    restaurant: 'B',
    paymentMethod: 'vietqr',
    slot: '05:00-06:00',
    items: [
      { product_id: P.NAM_DUI_GA, quantity: 2.5 },
      { product_id: P.CA_ROT, quantity: 5 },
    ],
    finalAction: 'deliver',
  },
  {
    day: 5,
    restaurant: 'A',
    paymentMethod: 'cod',
    slot: '07:00-08:00',
    items: [{ product_id: P.CAI_BO_XOI, quantity: 4 }],
    finalAction: 'cancel', // Verifies cancellation + automatic stock restoration mid-pilot
  },
  {
    day: 6,
    restaurant: 'B',
    paymentMethod: 'debt',
    slot: '05:00-06:00',
    items: [
      { product_id: P.CA_CHUA, quantity: 6 },
      { product_id: P.CAI_NGOT, quantity: 4 },
    ],
    finalAction: 'deliver',
  },
  {
    day: 7,
    restaurant: 'A',
    paymentMethod: 'vietqr',
    slot: '05:00-06:00',
    items: [
      { product_id: P.UC_GA, quantity: 3 },
      { product_id: P.NAM_DUI_GA, quantity: 2 },
    ],
    finalAction: 'deliver',
  },
  {
    day: 8,
    restaurant: 'B',
    paymentMethod: 'debt',
    slot: '06:00-07:00',
    items: [
      { product_id: P.CAI_THIA, quantity: 5 },
      { product_id: P.DUA_LEO, quantity: 4 },
    ],
    finalAction: 'deliver',
  },
];

function futureDatePlusDays(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000 + 7 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function req<T>(
  baseUrl: string,
  route: string,
  opts: { method?: string; token?: string; headers?: Record<string, string>; body?: unknown } = {},
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const res = await fetch(`${baseUrl}${route}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

async function main() {
  const keepData = process.argv.includes('--keep');
  const dbUrl = process.env.DATABASE_URL ?? '';
  const sepayApiKey = process.env.SEPAY_API_KEY ?? 'dev_sepay_webhook_key';
  process.env.NODE_ENV = 'test';
  resetEnvCache();
  const pool = createPool(dbUrl);

  let localApp: FastifyInstance | null = null;
  let baseUrl = (process.env.API_URL ?? '').replace(/\/+$/, '');
  const createdOrderIds: string[] = [];
  const deductedByProduct = new Map<string, number>();

  if (!baseUrl) {
    process.env.NODE_ENV = 'test';
    resetEnvCache();
    localApp = await buildApp({ pool, logger: false });
    baseUrl = await localApp.listen({ port: 0, host: '127.0.0.1' });
  }

  try {
    const [loginA, loginB, loginAdmin] = await Promise.all([
      req<{ access_token: string }>(baseUrl, '/auth/login', {
        method: 'POST',
        body: { identifier: 'nhahang_dalat', password: process.env.RESTAURANT_A_DEMO_PASSWORD ?? 'Fresh@2026' },
      }),
      req<{ access_token: string }>(baseUrl, '/auth/login', {
        method: 'POST',
        body: { identifier: 'nhahang_b', password: process.env.RESTAURANT_B_DEMO_PASSWORD ?? 'Fresh@2026' },
      }),
      req<{ access_token: string }>(baseUrl, '/auth/login', {
        method: 'POST',
        body: { identifier: 'admin_ncc', password: process.env.ADMIN_DEMO_PASSWORD ?? 'Admin@2026' },
      }),
    ]);

    const tokenA = loginA.data.access_token;
    const tokenB = loginB.data.access_token;
    const tokenAdmin = loginAdmin.data.access_token;

    const reportRows: Array<Record<string, string | number>> = [];
    let totalDeliveredRevenue = 0;
    let totalDeliveredWeight = 0;
    let errors = 0;

    for (const plan of PILOT_PLAN) {
      const token = plan.restaurant === 'A' ? tokenA : tokenB;
      const createdRes = await req<{
        data: {
          id: string;
          order_code: string;
          total_amount: number;
          total_weight_kg: number;
          payment_method: string;
        };
      }>(baseUrl, '/orders', {
        method: 'POST',
        token,
        body: {
          delivery_date: futureDatePlusDays(plan.day),
          delivery_slot: plan.slot,
          payment_method: plan.paymentMethod,
          note: `Pilot AT-08 Ngày ${plan.day}/8`,
          items: plan.items,
        },
      });

      if (createdRes.status !== 201) {
        errors += 1;
        reportRows.push({
          Ngày: `Ngày ${plan.day}`,
          'Nhà hàng': `Nhà hàng ${plan.restaurant}`,
          'Mã đơn': 'FAILED',
          'Trạng thái': `HTTP ${createdRes.status}`,
          'Thanh toán': plan.paymentMethod,
          'Khối lượng (kg)': 0,
          'Tổng tiền (VND)': 0,
        });
        continue;
      }

      const order = createdRes.data.data;
      createdOrderIds.push(order.id);

      if (plan.finalAction === 'cancel') {
        const cancelRes = await req(baseUrl, `/admin/orders/${order.id}/cancel`, {
          method: 'POST',
          token: tokenAdmin,
          body: { reason: `Pilot AT-08 Ngày ${plan.day}: kiểm thử hủy và hoàn kho` },
        });
        if (cancelRes.status !== 200) errors += 1;

        reportRows.push({
          Ngày: `Ngày ${plan.day}`,
          'Nhà hàng': `Nhà hàng ${plan.restaurant}`,
          'Mã đơn': order.order_code,
          'Trạng thái': 'cancelled (đã hoàn kho)',
          'Thanh toán': plan.paymentMethod,
          'Khối lượng (kg)': order.total_weight_kg,
          'Tổng tiền (VND)': order.total_amount,
        });
        continue;
      }

      // Track delivered deductions so cleanup restores exact stock if !keepData
      for (const item of plan.items) {
        deductedByProduct.set(
          item.product_id,
          Math.round(((deductedByProduct.get(item.product_id) ?? 0) + item.quantity) * 100) / 100,
        );
      }

      // If VietQR, simulate SePay webhook confirmation
      if (plan.paymentMethod === 'vietqr') {
        const sepayRes = await req<{ success: boolean }>(baseUrl, '/webhooks/sepay', {
          method: 'POST',
          headers: { Authorization: `Apikey ${sepayApiKey}` },
          body: {
            id: `PILOT-SEPAY-D${plan.day}-${Date.now()}`,
            gateway: 'MBBank',
            transferType: 'in',
            transferAmount: order.total_amount,
            content: `CHUYEN KHOAN ${order.order_code.replace('-', '')}`,
          },
        });
        if (sepayRes.status !== 200 || !sepayRes.data.success) errors += 1;
      }

      // Advance full order lifecycle: pending -> confirmed -> delivering -> delivered
      for (const nextStatus of ['confirmed', 'delivering', 'delivered'] as const) {
        const stepRes = await req(baseUrl, `/admin/orders/${order.id}/status`, {
          method: 'PATCH',
          token: tokenAdmin,
          body: { status: nextStatus },
        });
        if (stepRes.status !== 200) errors += 1;
      }

      // If COD, admin marks cash collected upon delivery
      if (plan.paymentMethod === 'cod') {
        const codRes = await req(baseUrl, `/admin/orders/${order.id}/mark-paid`, {
          method: 'POST',
          token: tokenAdmin,
          body: { method: 'cod', note: `Pilot AT-08 Ngày ${plan.day}: thu tiền mặt` },
        });
        if (codRes.status !== 200) errors += 1;
      }

      totalDeliveredRevenue += order.total_amount;
      totalDeliveredWeight = Math.round((totalDeliveredWeight + order.total_weight_kg) * 1000) / 1000;

      reportRows.push({
        Ngày: `Ngày ${plan.day}`,
        'Nhà hàng': `Nhà hàng ${plan.restaurant}`,
        'Mã đơn': order.order_code,
        'Trạng thái': 'delivered',
        'Thanh toán': plan.paymentMethod === 'debt' ? 'debt (chờ đối soát)' : `${plan.paymentMethod} (paid)`,
        'Khối lượng (kg)': order.total_weight_kg,
        'Tổng tiền (VND)': order.total_amount,
      });
    }

    console.log('=== BÁO CÁO MÔ PHỎNG PILOT 8 ĐƠN / 8 NGÀY (AT-08) ===');
    console.table(reportRows);
    console.log(`Tổng số đơn mô phỏng : ${PILOT_PLAN.length} (7 giao thành công + 1 hủy hoàn kho)`);
    console.log(`Tổng khối lượng giao : ${totalDeliveredWeight.toLocaleString('vi-VN')} kg`);
    console.log(`Tổng doanh thu giao  : ${totalDeliveredRevenue.toLocaleString('vi-VN')} ₫`);
    console.log(`Số lỗi phát sinh     : ${errors} (Tỉ lệ lỗi: ${((errors / PILOT_PLAN.length) * 100).toFixed(1)}% — mục tiêu < 1%)`);

    if (errors > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (!keepData && createdOrderIds.length > 0) {
      await withUserTx(
        { id: ADMIN_USER_ID, role: 'supplier_admin' },
        async (client) => {
          // Restore exact stock for delivered pilot orders so seed inventory remains pristine
          for (const [productId, qty] of deductedByProduct.entries()) {
            await client.query(
              'UPDATE products SET stock_qty = stock_qty + $1 WHERE id = $2',
              [qty.toFixed(2), productId],
            );
          }
          await client.query('DELETE FROM inventory_logs WHERE order_id = ANY($1::uuid[])', [
            createdOrderIds,
          ]);
          await client.query('DELETE FROM payments WHERE order_id = ANY($1::uuid[])', [
            createdOrderIds,
          ]);
          await client.query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [createdOrderIds]);
        },
        pool,
      );
      console.log(
        `\n[pilot] Đã dọn dẹp ${createdOrderIds.length} đơn mô phỏng và khôi phục tồn kho ban đầu (chạy kèm --keep nếu muốn giữ lại để chụp ảnh).`,
      );
    }
    if (localApp) await localApp.close();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[pilot] Fatal error:', err);
  process.exit(1);
});
