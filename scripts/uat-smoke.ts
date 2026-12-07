/**
 * FreshOrder Automated UAT Smoke Suite (AT-01 .. AT-07)
 * Usage:
 *   npm run uat:smoke                      # auto-boots backend on ephemeral local port if API_URL not set
 *   API_URL=http://localhost:4000 npm run uat:smoke
 */
import type { FastifyInstance } from 'fastify';
import { buildApp, createPool, loadBackendEnv, resetEnvCache, withUserTx } from './_env';

loadBackendEnv();

const ADMIN_USER_ID = '11111111-1111-4111-8111-000000000001';
const ORDER_FO1002_ID = '55555555-5555-4555-8555-000000001002';
const ORDER_FO1003_ID = '55555555-5555-4555-8555-000000001003';
const PRODUCT_CAINGOT_ID = '44444444-4444-4444-8444-000000000005';
const PRODUCT_TOMATO_ID = '44444444-4444-4444-8444-000000000006';
const RESTAURANT_B_ID = '22222222-2222-4222-8222-000000000002';

interface TestRecord {
  id: string;
  name: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

function getTomorrowIso(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000 + 7 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function httpJson<T>(
  baseUrl: string,
  route: string,
  options: { method?: string; token?: string; headers?: Record<string, string>; body?: unknown } = {},
): Promise<{ status: number; data: T; elapsedMs: number; headers: Headers }> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const t0 = performance.now();
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const elapsedMs = Math.round(performance.now() - t0);
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data: data as T, elapsedMs, headers: res.headers };
}

async function main() {
  let localApp: FastifyInstance | null = null;
  let cleanupPool: ReturnType<typeof createPool> | null = null;
  let baseUrl = (process.env.API_URL ?? '').replace(/\/+$/, '');
  const createdOrderIds: string[] = [];
  const results: TestRecord[] = [];
  let adminToken = '';

  const dbUrl = process.env.DATABASE_URL ?? '';
  if (dbUrl) {
    resetEnvCache();
    cleanupPool = createPool(dbUrl);
  }

  if (!baseUrl) {
    process.env.NODE_ENV = 'test';
    resetEnvCache();
    localApp = await buildApp({ pool: cleanupPool ?? undefined, logger: false });
    const addr = await localApp.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = addr;
    console.log(`[uat-smoke] Started in-process Fastify API at ${baseUrl}\n`);
  } else {
    console.log(`[uat-smoke] Targeting running API at ${baseUrl}\n`);
  }

  try {
    // Pre-warm DB connection pool (matches warmed production server startup)
    await httpJson(baseUrl, '/health');

    // ------------------------------------------------------------------------
    // AT-01: Auth, RBAC & RLS (< 1,500ms login; restaurant blocked from Admin & other tenant)
    // ------------------------------------------------------------------------
    let restAToken = '';
    let restBToken = '';
    {
      const t0 = performance.now();
      const loginA = await httpJson<{ access_token: string; user: Record<string, unknown> }>(
        baseUrl,
        '/auth/login',
        { method: 'POST', body: { identifier: 'nhahang_dalat', password: process.env.RESTAURANT_A_DEMO_PASSWORD ?? 'Fresh@2026' } },
      );
      const loginMs = loginA.elapsedMs;
      restAToken = loginA.data.access_token;

      const adminProbe = await httpJson(baseUrl, '/admin/orders', { token: restAToken });
      const crossTenant = await httpJson(baseUrl, `/orders/${ORDER_FO1003_ID}`, { token: restAToken });

      const loginAdmin = await httpJson<{ access_token: string }>(baseUrl, '/auth/login', {
        method: 'POST',
        body: { identifier: 'admin_ncc', password: process.env.ADMIN_DEMO_PASSWORD ?? 'Admin@2026' },
      });
      adminToken = loginAdmin.data.access_token;

      const loginB = await httpJson<{ access_token: string }>(baseUrl, '/auth/login', {
        method: 'POST',
        body: { identifier: 'nhahang_b', password: process.env.RESTAURANT_B_DEMO_PASSWORD ?? 'Fresh@2026' },
      });
      restBToken = loginB.data.access_token;

      const passed =
        loginA.status === 200 &&
        loginMs < 1500 &&
        loginA.data.user.password_hash === undefined &&
        adminProbe.status === 403 &&
        crossTenant.status === 404 &&
        loginAdmin.status === 200 &&
        loginB.status === 200;

      results.push({
        id: 'AT-01',
        name: 'Đăng nhập phân quyền (<1,5s) & chặn truy cập trái phép',
        passed,
        durationMs: Math.round(performance.now() - t0),
        detail: `login=${loginMs}ms, /admin=${adminProbe.status}, cross-tenant=${crossTenant.status}`,
      });
    }

    // ------------------------------------------------------------------------
    // AT-02: Decimal order calculation (3,5 kg Cải ngọt @ 25.000đ = 87.500đ)
    // ------------------------------------------------------------------------
    {
      const t0 = performance.now();
      const orderRes = await httpJson<{
        data: { id: string; order_code: string; total_amount: number; total_weight_kg: number };
      }>(baseUrl, '/orders', {
        method: 'POST',
        token: restAToken,
        body: {
          delivery_date: getTomorrowIso(),
          delivery_slot: '05:00-06:00',
          payment_method: 'cod',
          note: 'UAT AT-02 decimal check',
          items: [{ product_id: PRODUCT_CAINGOT_ID, quantity: 3.5 }],
        },
      });
      const created = orderRes.data?.data;
      if (created?.id) {
        createdOrderIds.push(created.id);
        await httpJson(baseUrl, `/admin/orders/${created.id}/cancel`, {
          method: 'POST',
          token: adminToken,
          body: { reason: 'Hoàn kho sau UAT AT-02' },
        });
      }
      const passed =
        orderRes.status === 201 &&
        created?.total_weight_kg === 3.5 &&
        created?.total_amount === 87_500;

      results.push({
        id: 'AT-02',
        name: 'Đặt 3,5 kg Cải ngọt @ 25.000đ/kg → 3,5 kg & 87.500đ',
        passed,
        durationMs: Math.round(performance.now() - t0),
        detail: `weight=${created?.total_weight_kg}kg, amount=${created?.total_amount} VND`,
      });
    }

    // ------------------------------------------------------------------------
    // AT-03: 1-Click Re-order FO-1002 (5 items, 45 kg, latest prices, < 30s)
    // ------------------------------------------------------------------------
    {
      const t0 = performance.now();
      const reorderRes = await httpJson<{
        data: {
          source_order_code: string;
          items: Array<{ price_changed: boolean }>;
          summary: { total_items: number; estimated_total_weight_kg: number; estimated_total_amount: number };
        };
      }>(baseUrl, `/orders/${ORDER_FO1002_ID}/reorder`, {
        method: 'POST',
        token: restAToken,
      });
      const d = reorderRes.data?.data;
      const elapsed = Math.round(performance.now() - t0);
      const passed =
        reorderRes.status === 200 &&
        d?.source_order_code === 'FO-1002' &&
        d?.items.length === 5 &&
        d?.summary.estimated_total_weight_kg === 45 &&
        d?.items.some((i) => i.price_changed) &&
        elapsed < 30_000;

      results.push({
        id: 'AT-03',
        name: '1-Click Re-order đơn FO-1002 (5 món, giá mới nhất, <30s)',
        passed,
        durationMs: elapsed,
        detail: `items=${d?.items.length}, weight=${d?.summary.estimated_total_weight_kg}kg, amount=${d?.summary.estimated_total_amount} VND`,
      });
    }

    // ------------------------------------------------------------------------
    // AT-04 & AT-05: Checkout VietQR 1.250.000đ → QR + FOxxxx + pending → Admin confirms
    // ------------------------------------------------------------------------
    let vietQrOrderId = '';
    let vietQrOrderCode = '';
    {
      const t0 = performance.now();
      // 50 kg Cải ngọt x 25.000đ = 1.250.000đ exact!
      const createRes = await httpJson<{
        data: {
          id: string;
          order_code: string;
          status: string;
          total_amount: number;
          vietqr: { qr_url: string; add_info: string; amount: number };
        };
      }>(baseUrl, '/orders', {
        method: 'POST',
        token: restAToken,
        body: {
          delivery_date: getTomorrowIso(),
          delivery_slot: '06:00-07:00',
          payment_method: 'vietqr',
          note: 'UAT AT-04 VietQR 1.250.000đ',
          items: [{ product_id: PRODUCT_CAINGOT_ID, quantity: 50 }],
        },
      });
      const created = createRes.data?.data;
      if (created?.id) {
        vietQrOrderId = created.id;
        vietQrOrderCode = created.order_code;
        createdOrderIds.push(created.id);
      }

      const expectedAddInfo = vietQrOrderCode.replace('-', '');
      const payRes = await httpJson<{
        data: { vietqr: { qr_url: string; add_info: string; amount: number } };
      }>(baseUrl, `/orders/${vietQrOrderId}/payment`, { token: restAToken });

      const passedAt04 =
        createRes.status === 201 &&
        created?.total_amount === 1_250_000 &&
        created?.status === 'pending' &&
        payRes.status === 200 &&
        payRes.data.data.vietqr.amount === 1_250_000 &&
        payRes.data.data.vietqr.add_info === expectedAddInfo &&
        payRes.data.data.vietqr.qr_url.includes('amount=1250000') &&
        payRes.data.data.vietqr.qr_url.includes(`addInfo=${expectedAddInfo}`);

      results.push({
        id: 'AT-04',
        name: 'Checkout VietQR 1.250.000đ sinh QR động đúng số tiền + nội dung FOxxxx',
        passed: passedAt04,
        durationMs: Math.round(performance.now() - t0),
        detail: `order=${vietQrOrderCode}, addInfo=${payRes.data?.data?.vietqr?.add_info}, status=${created?.status}`,
      });

      // AT-05: Admin approves order -> confirmed
      const t1 = performance.now();
      const approveRes = await httpJson<{ data: { status: string; confirmed_at: string | null } }>(
        baseUrl,
        `/admin/orders/${vietQrOrderId}/status`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { status: 'confirmed' },
        },
      );
      const passedAt05 =
        approveRes.status === 200 &&
        approveRes.data?.data?.status === 'confirmed' &&
        Boolean(approveRes.data?.data?.confirmed_at);

      results.push({
        id: 'AT-05',
        name: `Admin duyệt đơn ${vietQrOrderCode} → Đã xác nhận (confirmed)`,
        passed: passedAt05,
        durationMs: Math.round(performance.now() - t1),
        detail: `status=${approveRes.data?.data?.status}`,
      });

      // Restore Cải ngọt stock cleanly
      if (vietQrOrderId) {
        await httpJson(baseUrl, `/admin/orders/${vietQrOrderId}/cancel`, {
          method: 'POST',
          token: adminToken,
          body: { reason: 'Hoàn kho sau UAT AT-04/AT-05' },
        });
      }
    }

    // ------------------------------------------------------------------------
    // AT-06: Tomato Beef stock 100 kg -> order 20 kg -> immediately 80 kg for Restaurant B
    // ------------------------------------------------------------------------
    {
      const t0 = performance.now();
      const before = await httpJson<{ data: { stock_qty: number } }>(
        baseUrl,
        `/products/${PRODUCT_TOMATO_ID}`,
      );
      const initialStock = before.data.data.stock_qty;

      const orderRes = await httpJson<{ data: { id: string } }>(baseUrl, '/orders', {
        method: 'POST',
        token: restAToken,
        body: {
          delivery_date: getTomorrowIso(),
          delivery_slot: '05:00-06:00',
          payment_method: 'cod',
          note: 'UAT AT-06 stock deduction',
          items: [{ product_id: PRODUCT_TOMATO_ID, quantity: 20 }],
        },
      });
      const orderId = orderRes.data?.data?.id;
      if (orderId) createdOrderIds.push(orderId);

      // Restaurant B queries catalog immediately
      const seenByB = await httpJson<{ data: { stock_qty: number } }>(
        baseUrl,
        `/products/${PRODUCT_TOMATO_ID}`,
        { token: restBToken },
      );

      // Cancel to restore back to initialStock
      if (orderId) {
        await httpJson(baseUrl, `/admin/orders/${orderId}/cancel`, {
          method: 'POST',
          token: adminToken,
          body: { reason: 'Hoàn kho sau UAT AT-06' },
        });
      }
      const restored = await httpJson<{ data: { stock_qty: number } }>(
        baseUrl,
        `/products/${PRODUCT_TOMATO_ID}`,
      );

      const passed =
        orderRes.status === 201 &&
        seenByB.data.data.stock_qty === initialStock - 20 &&
        restored.data.data.stock_qty === initialStock;

      results.push({
        id: 'AT-06',
        name: 'Tồn Cà chua Beef 100 kg, đặt 20 kg → còn 80 kg tức thời, hủy hoàn 100 kg',
        passed,
        durationMs: Math.round(performance.now() - t0),
        detail: `before=${initialStock}kg -> after=${seenByB.data.data.stock_qty}kg -> restored=${restored.data.data.stock_qty}kg`,
      });
    }

    // ------------------------------------------------------------------------
    // AT-07: Restaurant B debt reconciliation matches 100% delivered debt orders
    // ------------------------------------------------------------------------
    {
      const t0 = performance.now();
      const debtRes = await httpJson<{
        data: {
          summary: { total_debt: number; current_week_debt: number; overdue_debt: number };
          orders: Array<{ status: string; remaining_debt: number; delivered_at: string | null }>;
        };
      }>(baseUrl, `/admin/debts/${RESTAURANT_B_ID}`, { token: adminToken });

      const myDebtRes = await httpJson<{
        data: { summary: { total_debt: number; current_week_debt: number } };
      }>(baseUrl, '/debts/me', { token: restBToken });

      const summary = debtRes.data?.data?.summary;
      const orders = debtRes.data?.data?.orders ?? [];
      const sumDeliveredRemaining = orders
        .filter((o) => o.status === 'delivered')
        .reduce((acc, o) => acc + o.remaining_debt, 0);

      const passed =
        debtRes.status === 200 &&
        myDebtRes.status === 200 &&
        summary?.total_debt === sumDeliveredRemaining &&
        summary?.current_week_debt === myDebtRes.data.data.summary.current_week_debt &&
        summary?.total_debt === myDebtRes.data.data.summary.total_debt;

      results.push({
        id: 'AT-07',
        name: 'Công nợ Nhà hàng B khớp 100% tổng các đơn đã giao',
        passed,
        durationMs: Math.round(performance.now() - t0),
        detail: `week=${summary?.current_week_debt} VND, overdue=${summary?.overdue_debt} VND, total=${summary?.total_debt} VND (sumOrders=${sumDeliveredRemaining} VND)`,
      });
    }

    // Print Summary Table
    console.log('=== KẾT QUẢ UAT SMOKE TEST (AT-01 .. AT-07) ===');
    console.table(
      results.map((r) => ({
        AT: r.id,
        'Kết quả': r.passed ? 'PASS' : 'FAIL',
        'Thời gian (ms)': r.durationMs,
        'Chi tiết': r.detail,
      })),
    );

    const failed = results.filter((r) => !r.passed);
    if (failed.length > 0) {
      console.error(`\n[uat-smoke] FAILED ${failed.length}/${results.length} scenarios.`);
      process.exitCode = 1;
    } else {
      console.log(`\n[uat-smoke] ALL ${results.length}/${results.length} scenarios PASSED!`);
    }
  } finally {
    if (cleanupPool && createdOrderIds.length > 0 && !process.argv.includes('--keep')) {
      try {
        await withUserTx(
          { id: ADMIN_USER_ID, role: 'supplier_admin' },
          async (client) => {
            await client.query('DELETE FROM inventory_logs WHERE order_id = ANY($1::uuid[])', [
              createdOrderIds,
            ]);
            await client.query('DELETE FROM payments WHERE order_id = ANY($1::uuid[])', [
              createdOrderIds,
            ]);
            await client.query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [createdOrderIds]);
          },
          cleanupPool,
        );
        console.log(`[uat-smoke] Cleaned up ${createdOrderIds.length} temporary smoke orders.`);
      } catch (err) {
        console.warn('[uat-smoke] Cleanup warning:', err);
      }
    }
    if (localApp) await localApp.close();
    if (cleanupPool) await cleanupPool.end();
  }
}

main().catch((err) => {
  console.error('[uat-smoke] Fatal error:', err);
  process.exit(1);
});
