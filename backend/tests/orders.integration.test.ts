import 'dotenv/config';
import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { resetEnvCache } from '../src/config/env';
import { withUserTx } from '../src/db/tx';

const SEEDED_ADMIN_USER_ID = '11111111-1111-4111-8111-000000000001';
const SEEDED_ORDER_FO1002_ID = '55555555-5555-4555-8555-000000001002';
const SEEDED_ORDER_FO1003_ID = '55555555-5555-4555-8555-000000001003';
const SEEDED_PRODUCT_TOMATO_ID = '44444444-4444-4444-8444-000000000006';
const SEEDED_CATEGORY_RAU_ID = '33333333-3333-4333-8333-000000000001';

function getTomorrowIsoDate(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000 + 7 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function canConnectToDatabase(connectionString: string): Promise<boolean> {
  const probe = new Pool({
    connectionString,
    ssl:
      process.env.DATABASE_SSL === 'true' || connectionString.includes('supabase.com')
        ? { rejectUnauthorized: false }
        : undefined,
    connectionTimeoutMillis: 3_000,
    max: 1,
  });
  try {
    await probe.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await probe.end();
  }
}

const rawDbUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? '';
const dbReachable = rawDbUrl ? await canConnectToDatabase(rawDbUrl) : false;

describe.skipIf(!dbReachable)(
  'FreshOrder API Integration Tests (AT-01..AT-07 & FR-09 50-request Concurrency)',
  () => {
    let app: FastifyInstance;
    let pool: Pool;
    let restAToken = '';
    let adminToken = '';
    const createdOrderIds: string[] = [];
    const createdProductIds: string[] = [];
    const sepayApiKey = process.env.SEPAY_API_KEY ?? 'test_sepay_webhook_key';

    beforeAll(async () => {
      process.env.NODE_ENV = 'test';
      process.env.DATABASE_URL = rawDbUrl;
      process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test_jwt_secret_must_be_at_least_32_chars';
      process.env.REFRESH_SECRET =
        process.env.REFRESH_SECRET ?? 'test_refresh_secret_must_be_at_least_32_chars';
      process.env.SEPAY_API_KEY = sepayApiKey;
      resetEnvCache();

      pool = new Pool({
        connectionString: rawDbUrl,
        ssl:
          process.env.DATABASE_SSL === 'true' || rawDbUrl.includes('supabase.com')
            ? { rejectUnauthorized: false }
            : undefined,
        max: 10,
        connectionTimeoutMillis: 30_000,
      });

      app = await buildApp({ pool, logger: false });
      await app.ready();

      const loginRestA = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { identifier: 'nhahang_dalat', password: process.env.RESTAURANT_A_DEMO_PASSWORD ?? 'Fresh@2026' },
      });
      expect(loginRestA.statusCode).toBe(200);
      const restABody = loginRestA.json();
      expect(restABody.user.password_hash).toBeUndefined();
      expect(restABody.user.refresh_token_hash).toBeUndefined();
      restAToken = restABody.access_token;

      const loginAdmin = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { identifier: 'admin_ncc', password: process.env.ADMIN_DEMO_PASSWORD ?? 'Admin@2026' },
      });
      expect(loginAdmin.statusCode).toBe(200);
      adminToken = loginAdmin.json().access_token;
    });

    afterAll(async () => {
      if (pool && (createdOrderIds.length > 0 || createdProductIds.length > 0)) {
        try {
          await withUserTx(
            { id: SEEDED_ADMIN_USER_ID, role: 'supplier_admin' },
            async (client) => {
              if (createdOrderIds.length > 0) {
                await client.query('DELETE FROM inventory_logs WHERE order_id = ANY($1::uuid[])', [
                  createdOrderIds,
                ]);
                await client.query('DELETE FROM payments WHERE order_id = ANY($1::uuid[])', [
                  createdOrderIds,
                ]);
                await client.query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [
                  createdOrderIds,
                ]);
              }
              if (createdProductIds.length > 0) {
                await client.query(
                  'DELETE FROM inventory_logs WHERE product_id = ANY($1::uuid[])',
                  [createdProductIds],
                );
                await client.query('DELETE FROM products WHERE id = ANY($1::uuid[])', [
                  createdProductIds,
                ]);
              }
              await client.query('SAVEPOINT sp_reset_seq');
              try {
                await client.query(`
                  SELECT setval(
                    'order_code_seq',
                    GREATEST(
                      (SELECT COALESCE(MAX(NULLIF(regexp_replace(order_code, '[^0-9]', '', 'g'), '')::INTEGER), 1004) + 1 FROM orders),
                      1005
                    ),
                    FALSE
                  )
                `);
                await client.query('RELEASE SAVEPOINT sp_reset_seq');
              } catch {
                await client.query('ROLLBACK TO SAVEPOINT sp_reset_seq');
              }
            },
            pool,
          );
        } catch (err) {
          console.error('Integration test cleanup error:', err);
        }
      }
      if (app) await app.close();
      if (pool) await pool.end();
    });

    it('AT-01: enforces RBAC and PostgreSQL RLS isolation between restaurants and admin', async () => {
      // Restaurant A cannot access Admin endpoints
      const forbiddenRes = await app.inject({
        method: 'GET',
        url: '/admin/orders',
        headers: { authorization: `Bearer ${restAToken}` },
      });
      expect(forbiddenRes.statusCode).toBe(403);

      // Restaurant A cannot view Restaurant B order FO-1003 (RLS returns 0 rows -> 404)
      const crossTenantRes = await app.inject({
        method: 'GET',
        url: `/orders/${SEEDED_ORDER_FO1003_ID}`,
        headers: { authorization: `Bearer ${restAToken}` },
      });
      expect(crossTenantRes.statusCode).toBe(404);
    });

    it('AT-03: 1-Click Re-order on FO-1002 loads 5 items with latest wholesale prices', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/orders/${SEEDED_ORDER_FO1002_ID}/reorder`,
        headers: { authorization: `Bearer ${restAToken}` },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json().data;
      expect(body.source_order_code).toBe('FO-1002');
      expect(body.items).toHaveLength(5);
      expect(body.summary.estimated_total_weight_kg).toBe(45);
      expect(body.items.some((i: { price_changed: boolean }) => i.price_changed)).toBe(true);
    });

    it('AT-06 + FR-08 + FR-09: deducts stock on order creation and restores stock idempotently on cancel', async () => {
      const beforeRes = await app.inject({
        method: 'GET',
        url: `/products/${SEEDED_PRODUCT_TOMATO_ID}`,
      });
      expect(beforeRes.statusCode).toBe(200);
      const initialStock = beforeRes.json().data.stock_qty as number;

      // Order 20 kg Tomato Beef
      const createRes = await app.inject({
        method: 'POST',
        url: '/orders',
        headers: { authorization: `Bearer ${restAToken}` },
        payload: {
          delivery_date: getTomorrowIsoDate(),
          delivery_slot: '05:00-06:00',
          payment_method: 'vietqr',
          note: 'Integration test AT-06',
          items: [{ product_id: SEEDED_PRODUCT_TOMATO_ID, quantity: 20 }],
        },
      });
      expect(createRes.statusCode).toBe(201);
      const createdOrder = createRes.json().data;
      createdOrderIds.push(createdOrder.id);
      expect(createdOrder.status).toBe('pending');
      expect(createdOrder.vietqr.qr_url).toContain('img.vietqr.io');

      const afterOrderRes = await app.inject({
        method: 'GET',
        url: `/products/${SEEDED_PRODUCT_TOMATO_ID}`,
      });
      expect(afterOrderRes.json().data.stock_qty).toBe(initialStock - 20);

      // Reject cancel without reason
      const badCancel = await app.inject({
        method: 'POST',
        url: `/admin/orders/${createdOrder.id}/cancel`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { reason: '' },
      });
      expect(badCancel.statusCode).toBe(400);

      // Cancel with reason -> restores stock back to initialStock
      const cancelRes = await app.inject({
        method: 'POST',
        url: `/admin/orders/${createdOrder.id}/cancel`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { reason: 'Hoàn kho kiểm thử tự động AT-06' },
      });
      expect(cancelRes.statusCode).toBe(200);
      expect(cancelRes.json().data.already_cancelled).toBe(false);

      const afterCancelRes = await app.inject({
        method: 'GET',
        url: `/products/${SEEDED_PRODUCT_TOMATO_ID}`,
      });
      expect(afterCancelRes.json().data.stock_qty).toBe(initialStock);

      // Repeat cancel -> idempotent, stock MUST NOT increase again
      const repeatCancel = await app.inject({
        method: 'POST',
        url: `/admin/orders/${createdOrder.id}/cancel`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { reason: 'Gọi hủy lặp lại để test idempotent' },
      });
      expect(repeatCancel.statusCode).toBe(200);
      expect(repeatCancel.json().data.already_cancelled).toBe(true);

      const afterRepeatRes = await app.inject({
        method: 'GET',
        url: `/products/${SEEDED_PRODUCT_TOMATO_ID}`,
      });
      expect(afterRepeatRes.json().data.stock_qty).toBe(initialStock);
    });

    it('FR-06: validates SePay webhook API key and processes payment idempotently', async () => {
      const createRes = await app.inject({
        method: 'POST',
        url: '/orders',
        headers: { authorization: `Bearer ${restAToken}` },
        payload: {
          delivery_date: getTomorrowIsoDate(),
          delivery_slot: '06:00-07:00',
          payment_method: 'vietqr',
          items: [{ product_id: SEEDED_PRODUCT_TOMATO_ID, quantity: 2 }],
        },
      });
      expect(createRes.statusCode).toBe(201);
      const order = createRes.json().data;
      createdOrderIds.push(order.id);
      const addInfo = order.order_code.replace('-', '');

      // Invalid API key -> 401
      const unauth = await app.inject({
        method: 'POST',
        url: '/webhooks/sepay',
        headers: { authorization: 'Apikey wrong_key' },
        payload: {
          id: `TEST-UNAUTH-${Date.now()}`,
          transferType: 'in',
          transferAmount: order.total_amount,
          content: addInfo,
        },
      });
      expect(unauth.statusCode).toBe(401);

      const txId = `TEST-SEPAY-${Date.now()}`;
      const firstHit = await app.inject({
        method: 'POST',
        url: '/webhooks/sepay',
        headers: { authorization: `Apikey ${sepayApiKey}` },
        payload: {
          id: txId,
          gateway: 'MBBank',
          transferType: 'in',
          transferAmount: order.total_amount,
          content: `CHUYEN KHOAN ${addInfo}`,
        },
      });
      expect(firstHit.statusCode).toBe(200);
      expect(firstHit.json()).toMatchObject({ success: true, payment_status: 'paid' });

      // Duplicate delivery with same transaction id -> 200 duplicate: true
      const dupHit = await app.inject({
        method: 'POST',
        url: '/webhooks/sepay',
        headers: { authorization: `Apikey ${sepayApiKey}` },
        payload: {
          id: txId,
          gateway: 'MBBank',
          transferType: 'in',
          transferAmount: order.total_amount,
          content: `CHUYEN KHOAN ${addInfo}`,
        },
      });
      expect(dupHit.statusCode).toBe(200);
      expect(dupHit.json()).toMatchObject({ success: true, duplicate: true });

      // Clean up stock by cancelling the test order
      await app.inject({
        method: 'POST',
        url: `/admin/orders/${order.id}/cancel`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { reason: 'Dọn dẹp đơn kiểm thử SePay' },
      });
    });

    it('FR-09 CONCURRENCY: 50 parallel POST /orders on stock=10 product NEVER oversells', async () => {
      const sku = `TEST-CONC-${Date.now()}`;
      const createProd = await app.inject({
        method: 'POST',
        url: '/admin/products',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          category_id: SEEDED_CATEGORY_RAU_ID,
          name: 'Sản phẩm test đồng thời 50 req',
          sku,
          unit: 'kg',
          weight_kg_per_unit: 1,
          price: 20_000,
          stock_qty: 10,
          low_stock_threshold: 2,
          min_order_qty: 1,
          certification: 'VietGAP',
          origin: 'Đà Lạt, Lâm Đồng',
          is_active: true,
        },
      });
      expect(createProd.statusCode).toBe(201);
      const testProductId = createProd.json().data.id as string;
      createdProductIds.push(testProductId);

      // Fire 50 concurrent requests each buying 1 kg of stock=10 product
      const deliveryDate = getTomorrowIsoDate();
      const responses = await Promise.all(
        Array.from({ length: 50 }, (_, idx) =>
          app.inject({
            method: 'POST',
            url: '/orders',
            headers: { authorization: `Bearer ${restAToken}` },
            payload: {
              delivery_date: deliveryDate,
              delivery_slot: '05:00-06:00',
              payment_method: 'cod',
              note: `Concurrent request #${idx + 1}`,
              items: [{ product_id: testProductId, quantity: 1 }],
            },
          }),
        ),
      );

      const succeeded = responses.filter((r) => r.statusCode === 201);
      for (const s of succeeded) {
        const id = s.json()?.data?.id;
        if (id) createdOrderIds.push(id);
      }
      const insufficient = responses.filter(
        (r) => r.statusCode === 409 && r.json()?.error?.code === 'INSUFFICIENT_STOCK',
      );
      const serverErrors = responses.filter((r) => r.statusCode >= 500);
      if (serverErrors.length > 0) {
        console.error('Sample 500 response:', serverErrors[0]?.body);
      }

      expect(serverErrors).toHaveLength(0);
      expect(succeeded).toHaveLength(10);
      expect(insufficient).toHaveLength(40);

      // Final stock MUST be exactly 0 (never negative)
      const finalProduct = await app.inject({
        method: 'GET',
        url: `/products/${testProductId}`,
      });
      expect(finalProduct.statusCode).toBe(200);
      expect(finalProduct.json().data.stock_qty).toBe(0);

      // Hide test product afterwards so catalog stays clean
      await app.inject({
        method: 'DELETE',
        url: `/admin/products/${testProductId}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
    });
  },
);
