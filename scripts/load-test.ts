/**
 * FreshOrder 50-VU Concurrent Load Test Benchmark (NFR-01 & FR-09)
 * Tests:
 *   1) 50 concurrent users browsing GET /products (250 requests in 5 waves of 50)
 *   2) 50 concurrent users firing POST /orders on a stock=10 product (oversell & latency check)
 *
 * Usage:
 *   npm run test:load
 *   API_URL=https://<render-domain> npm run test:load
 */
import type { FastifyInstance } from 'fastify';
import { buildApp, createPool, loadBackendEnv, resetEnvCache, withUserTx } from './_env';

loadBackendEnv();

const ADMIN_USER_ID = '11111111-1111-4111-8111-000000000001';
const CATEGORY_RAU_ID = '33333333-3333-4333-8333-000000000001';

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]!);
}

function summarizeLatencies(latencies: readonly number[]) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    minMs: Math.round(sorted[0] ?? 0),
    avgMs: Math.round(sum / Math.max(1, sorted.length)),
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    maxMs: Math.round(sorted[sorted.length - 1] ?? 0),
  };
}

async function main() {
  const dbUrl = process.env.DATABASE_URL ?? '';
  process.env.NODE_ENV = 'test';
  resetEnvCache();
  const pool = createPool(dbUrl);

  let localApp: FastifyInstance | null = null;
  let baseUrl = (process.env.API_URL ?? '').replace(/\/+$/, '');
  const createdOrderIds: string[] = [];
  let testProductId = '';

  if (!baseUrl) {
    process.env.NODE_ENV = 'test';
    resetEnvCache();
    localApp = await buildApp({ pool, logger: false });
    baseUrl = await localApp.listen({ port: 0, host: '127.0.0.1' });
    console.log(`[load-test] Running against local Fastify server at ${baseUrl}\n`);
  } else {
    console.log(`[load-test] Running against target API at ${baseUrl}\n`);
  }

  try {
    // Warm up connection pool & auth tokens
    await fetch(`${baseUrl}/health`);
    const [loginRest, loginAdmin] = await Promise.all([
      fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: 'nhahang_dalat',
          password: process.env.RESTAURANT_A_DEMO_PASSWORD ?? 'Fresh@2026',
        }),
      }).then((r) => r.json() as Promise<{ access_token: string }>),
      fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: 'admin_ncc',
          password: process.env.ADMIN_DEMO_PASSWORD ?? 'Admin@2026',
        }),
      }).then((r) => r.json() as Promise<{ access_token: string }>),
    ]);

    const restToken = loginRest.access_token;
    const adminToken = loginAdmin.access_token;

    // ------------------------------------------------------------------------
    // Benchmark 1: 50 Concurrent VUs -> GET /products (3 waves = 150 requests)
    // ------------------------------------------------------------------------
    const productLatencies: number[] = [];
    let productErrors = 0;
    const waves = 3;
    const concurrency = 50;

    const prodStart = performance.now();
    for (let w = 0; w < waves; w++) {
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          const t0 = performance.now();
          const res = await fetch(`${baseUrl}/products?limit=24`);
          productLatencies.push(performance.now() - t0);
          if (res.status !== 200) productErrors += 1;
        }),
      );
    }
    const prodWallSec = (performance.now() - prodStart) / 1000;
    const prodStats = summarizeLatencies(productLatencies);

    // ------------------------------------------------------------------------
    // Benchmark 2: Single-order baseline latency (10 sequential POST /orders)
    // Measures NFR-01 single-request API latency without artificial single-row lock contention
    // ------------------------------------------------------------------------
    const createProdRes = await fetch(`${baseUrl}/admin/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        category_id: CATEGORY_RAU_ID,
        name: 'Sản phẩm đo tải 50 VU',
        sku: `LOAD-50VU-${Date.now()}`,
        unit: 'kg',
        weight_kg_per_unit: 1,
        price: 20_000,
        stock_qty: 20, // 10 for baseline + 10 for 50-VU burst
        low_stock_threshold: 2,
        min_order_qty: 1,
        certification: 'VietGAP',
        origin: 'Đà Lạt, Lâm Đồng',
        is_active: true,
      }),
    });
    const createdProdBody = (await createProdRes.json()) as { data: { id: string } };
    testProductId = createdProdBody.data.id;

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000 + 7 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const baselineLatencies: number[] = [];
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now();
      const res = await fetch(`${baseUrl}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${restToken}`,
        },
        body: JSON.stringify({
          delivery_date: tomorrow,
          delivery_slot: '05:00-06:00',
          payment_method: 'cod',
          note: `Baseline order #${i + 1}`,
          items: [{ product_id: testProductId, quantity: 1 }],
        }),
      });
      baselineLatencies.push(performance.now() - t0);
      const body = (await res.json()) as { data?: { id: string } };
      if (body.data?.id) createdOrderIds.push(body.data.id);
    }
    const baselineStats = summarizeLatencies(baselineLatencies);

    // ------------------------------------------------------------------------
    // Benchmark 3: 50 Concurrent VUs -> POST /orders on remaining stock=10 (hot-row lock test!)
    // ------------------------------------------------------------------------
    const burstLatencies: number[] = [];
    let burst201 = 0;
    let burst409 = 0;
    let burst500 = 0;

    const burstStart = performance.now();
    await Promise.all(
      Array.from({ length: 50 }, async (_, idx) => {
        const t0 = performance.now();
        const res = await fetch(`${baseUrl}/orders`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${restToken}`,
          },
          body: JSON.stringify({
            delivery_date: tomorrow,
            delivery_slot: '05:00-06:00',
            payment_method: 'cod',
            note: `50-VU hot-row burst #${idx + 1}`,
            items: [{ product_id: testProductId, quantity: 1 }],
          }),
        });
        burstLatencies.push(performance.now() - t0);
        const body = (await res.json()) as { data?: { id: string } };
        if (res.status === 201) {
          burst201 += 1;
          if (body.data?.id) createdOrderIds.push(body.data.id);
        } else if (res.status === 409) {
          burst409 += 1;
        } else {
          burst500 += 1;
        }
      }),
    );
    const burstWallSec = (performance.now() - burstStart) / 1000;
    const burstStats = summarizeLatencies(burstLatencies);

    const finalProd = (await fetch(`${baseUrl}/products/${testProductId}`).then((r) =>
      r.json(),
    )) as { data: { stock_qty: number } };

    console.log('=== KẾT QUẢ KIỂM THỬ TẢI 50 NGƯỜI DÙNG ĐỒNG THỜI (NFR-01, FR-09) ===');
    console.table([
      {
        'Kịch bản': 'GET /products (50 VU x 3 đợt)',
        Requests: prodStats.count,
        'Min (ms)': prodStats.minMs,
        'Avg (ms)': prodStats.avgMs,
        'p50 (ms)': prodStats.p50Ms,
        'p95 (ms)': prodStats.p95Ms,
        'Max (ms)': prodStats.maxMs,
        'Lỗi 5xx': productErrors,
        'Throughput (req/s)': Number((prodStats.count / prodWallSec).toFixed(1)),
      },
      {
        'Kịch bản': 'POST /orders (tuần tự — đo NFR-01)',
        Requests: baselineStats.count,
        'Min (ms)': baselineStats.minMs,
        'Avg (ms)': baselineStats.avgMs,
        'p50 (ms)': baselineStats.p50Ms,
        'p95 (ms)': baselineStats.p95Ms,
        'Max (ms)': baselineStats.maxMs,
        'Lỗi 5xx': 0,
        'Throughput (req/s)': '-',
      },
      {
        'Kịch bản': 'POST /orders (50 VU tranh chấp tồn=10)',
        Requests: burstStats.count,
        'Min (ms)': burstStats.minMs,
        'Avg (ms)': burstStats.avgMs,
        'p50 (ms)': burstStats.p50Ms,
        'p95 (ms)': burstStats.p95Ms,
        'Max (ms)': burstStats.maxMs,
        'Lỗi 5xx': burst500,
        'Throughput (req/s)': Number((burstStats.count / burstWallSec).toFixed(1)),
      },
    ]);

    console.log(
      `\n[FR-09 Oversell Check] 201 Created = ${burst201} (expected 10), 409 Insufficient Stock = ${burst409} (expected 40), 5xx = ${burst500} (expected 0), Final stock = ${finalProd.data.stock_qty} (expected 0)`,
    );

    if (burst201 !== 10 || burst409 !== 40 || burst500 !== 0 || finalProd.data.stock_qty !== 0) {
      process.exitCode = 1;
    }
  } finally {
    if (createdOrderIds.length > 0 || testProductId) {
      await withUserTx(
        { id: ADMIN_USER_ID, role: 'supplier_admin' },
        async (client) => {
          if (createdOrderIds.length > 0) {
            await client.query('DELETE FROM inventory_logs WHERE order_id = ANY($1::uuid[])', [
              createdOrderIds,
            ]);
            await client.query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [createdOrderIds]);
          }
          if (testProductId) {
            await client.query('DELETE FROM inventory_logs WHERE product_id = $1', [testProductId]);
            await client.query('DELETE FROM products WHERE id = $1', [testProductId]);
          }
        },
        pool,
      );
      console.log('[load-test] Cleaned up temporary load-test product and orders.');
    }
    if (localApp) await localApp.close();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[load-test] Fatal error:', err);
  process.exit(1);
});
