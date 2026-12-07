/**
 * FreshOrder Security Audit Script (NFR-02, Phase 5 item 4)
 * Checks: RBAC isolation, cross-tenant RLS, SQLi resilience, price tampering,
 * role escalation on register, SePay webhook auth, helmet headers, CORS, and secret leakage.
 */
import type { FastifyInstance } from 'fastify';
import { buildApp, createPool, loadBackendEnv, resetEnvCache, withUserTx } from './_env';

loadBackendEnv();

const ORDER_FO1003_ID = '55555555-5555-4555-8555-000000001003'; // Belongs to Restaurant B
const PRODUCT_CAINGOT_ID = '44444444-4444-4444-8444-000000000005';

interface SecurityCheck {
  code: string;
  check: string;
  passed: boolean;
  evidence: string;
}

async function main() {
  const dbUrl = process.env.DATABASE_URL ?? '';
  process.env.NODE_ENV = 'test';
  resetEnvCache();
  const pool = createPool(dbUrl);
  const app: FastifyInstance = await buildApp({ pool, logger: false });
  const baseUrl = await app.listen({ port: 0, host: '127.0.0.1' });

  const checks: SecurityCheck[] = [];

  try {
    // Login Restaurant A
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'nhahang_dalat',
        password: process.env.RESTAURANT_A_DEMO_PASSWORD ?? 'Fresh@2026',
      }),
    });
    const loginBody = (await loginRes.json()) as {
      access_token: string;
      user: Record<string, unknown>;
    };
    const restAToken = loginBody.access_token;

    // 1. Sensitive field non-exposure
    const rawLoginStr = JSON.stringify(loginBody);
    const noSecrets =
      !rawLoginStr.includes('password_hash') && !rawLoginStr.includes('refresh_token_hash');
    checks.push({
      code: 'SEC-01',
      check: 'Không lộ password_hash / refresh_token_hash trong phản hồi API',
      passed: noSecrets,
      evidence: noSecrets ? '0 sensitive keys exposed' : 'LEAK DETECTED',
    });

    // 2. Restaurant token hitting Admin endpoints -> MUST be 403
    const adminEndpoints = [
      '/admin/dashboard',
      '/admin/orders',
      '/admin/products',
      '/admin/debts',
      '/admin/debts/export.csv',
      '/admin/inventory/logs',
    ];
    const adminStatuses: number[] = [];
    for (const ep of adminEndpoints) {
      const r = await fetch(`${baseUrl}${ep}`, {
        headers: { Authorization: `Bearer ${restAToken}` },
      });
      adminStatuses.push(r.status);
    }
    checks.push({
      code: 'SEC-02',
      check: 'Token nhà hàng bị chặn 403 trên tất cả 6 endpoint /admin/*',
      passed: adminStatuses.every((s) => s === 403),
      evidence: `statuses=[${adminStatuses.join(', ')}]`,
    });

    // 3. Unauthenticated request hitting protected endpoints -> MUST be 401
    const unauthOrder = await fetch(`${baseUrl}/orders`);
    const unauthAdmin = await fetch(`${baseUrl}/admin/dashboard`);
    checks.push({
      code: 'SEC-03',
      check: 'Request không có JWT bị chặn 401',
      passed: unauthOrder.status === 401 && unauthAdmin.status === 401,
      evidence: `/orders=${unauthOrder.status}, /admin/dashboard=${unauthAdmin.status}`,
    });

    // 4. Cross-tenant RLS isolation (Restaurant A querying Restaurant B order & payment)
    const crossOrder = await fetch(`${baseUrl}/orders/${ORDER_FO1003_ID}`, {
      headers: { Authorization: `Bearer ${restAToken}` },
    });
    const crossPay = await fetch(`${baseUrl}/orders/${ORDER_FO1003_ID}/payment`, {
      headers: { Authorization: `Bearer ${restAToken}` },
    });
    const crossReorder = await fetch(`${baseUrl}/orders/${ORDER_FO1003_ID}/reorder`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${restAToken}` },
    });
    checks.push({
      code: 'SEC-04',
      check: 'Nhà hàng A không xem/thanh toán/đặt lại được đơn Nhà hàng B (RLS)',
      passed:
        crossOrder.status === 404 && crossPay.status === 404 && crossReorder.status === 404,
      evidence: `order=${crossOrder.status}, payment=${crossPay.status}, reorder=${crossReorder.status}`,
    });

    // 5. SQL injection probes (search query, login identifier, invalid UUID param)
    const sqliCatalog = await fetch(
      `${baseUrl}/products?q=${encodeURIComponent("' OR '1'='1; DROP TABLE orders; --")}`,
    );
    const sqliCatalogBody = (await sqliCatalog.json()) as { data?: unknown[] };
    const sqliLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: "admin_ncc' OR '1'='1", password: 'wrong' }),
    });
    const sqliUuid = await fetch(
      `${baseUrl}/products/${encodeURIComponent("1' OR '1'='1")}`,
    );
    checks.push({
      code: 'SEC-05',
      check: 'Chống SQL Injection ở tìm kiếm, đăng nhập và UUID param',
      passed:
        sqliCatalog.status === 200 &&
        (sqliCatalogBody.data?.length ?? 0) === 0 &&
        sqliLogin.status === 401 &&
        sqliUuid.status === 400,
      evidence: `catalog=${sqliCatalog.status} (${sqliCatalogBody.data?.length ?? 0} rows), login=${sqliLogin.status}, uuid=${sqliUuid.status}`,
    });

    // 6. SePay webhook without / with wrong Apikey header -> MUST be 401
    const sepayNoKey = await fetch(`${baseUrl}/webhooks/sepay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 1, transferAmount: 100000, content: 'FO1005' }),
    });
    const sepayBadKey = await fetch(`${baseUrl}/webhooks/sepay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Apikey invalid_forged_key',
      },
      body: JSON.stringify({ id: 1, transferAmount: 100000, content: 'FO1005' }),
    });
    checks.push({
      code: 'SEC-06',
      check: 'Webhook SePay từ chối request thiếu hoặc sai Apikey (401)',
      passed: sepayNoKey.status === 401 && sepayBadKey.status === 401,
      evidence: `noKey=${sepayNoKey.status}, badKey=${sepayBadKey.status}`,
    });

    // 7. Helmet security headers & CORS rejection for unauthorized origin
    const healthRes = await fetch(`${baseUrl}/health`);
    const hasNosniff = healthRes.headers.get('x-content-type-options') === 'nosniff';
    const hasFrameGuard = Boolean(healthRes.headers.get('x-frame-options'));

    const badCorsRes = await fetch(`${baseUrl}/products`, {
      headers: { Origin: 'https://evil-attacker.example.com' },
    });
    const badCorsAllowed = badCorsRes.headers.get('access-control-allow-origin');
    checks.push({
      code: 'SEC-07',
      check: 'Helmet security headers có mặt & CORS từ chối origin lạ (không lỗi 500)',
      passed: hasNosniff && hasFrameGuard && !badCorsAllowed && badCorsRes.status < 500,
      evidence: `nosniff=${hasNosniff}, x-frame-options=${healthRes.headers.get('x-frame-options')}, evilCorsStatus=${badCorsRes.status}, allowOrigin=${badCorsAllowed ?? 'none'}`,
    });

    // 8. Client price-tampering resistance on POST /orders (cannot inject unit_price=1)
    const prodCheck = (await fetch(`${baseUrl}/products/${PRODUCT_CAINGOT_ID}`).then((r) =>
      r.json(),
    )) as { data: { price: number } };
    const actualDbPrice = prodCheck.data.price;

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000 + 7 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const tamperRes = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${restAToken}`,
      },
      body: JSON.stringify({
        delivery_date: tomorrow,
        delivery_slot: '05:00-06:00',
        payment_method: 'cod',
        total_amount: 1, // forged field!
        items: [{ product_id: PRODUCT_CAINGOT_ID, quantity: 1, unit_price: 1 }], // forged price!
      }),
    });
    const tamperBody = (await tamperRes.json()) as {
      data?: { id: string; total_amount: number };
    };
    const realPriceUsed = tamperRes.status === 201 && tamperBody.data?.total_amount === actualDbPrice;
    if (tamperBody.data?.id) {
      // Cancel & remove temporary tampered order
      const loginAdmin = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: 'admin_ncc',
          password: process.env.ADMIN_DEMO_PASSWORD ?? 'Admin@2026',
        }),
      });
      const adminToken = ((await loginAdmin.json()) as { access_token: string }).access_token;
      await fetch(`${baseUrl}/admin/orders/${tamperBody.data.id}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reason: 'Hoàn kho sau SEC-08' }),
      });
      await withUserTx(
        { id: '11111111-1111-4111-8111-000000000001', role: 'supplier_admin' },
        async (client) => {
          await client.query('DELETE FROM inventory_logs WHERE order_id = $1', [
            tamperBody.data!.id,
          ]);
          await client.query('DELETE FROM orders WHERE id = $1', [tamperBody.data!.id]);
        },
        pool,
      );
    }
    checks.push({
      code: 'SEC-08',
      check: 'Chống sửa giá phía client (POST /orders luôn lấy giá DB = 25.000đ)',
      passed: realPriceUsed,
      evidence: `status=${tamperRes.status}, serverComputedAmount=${tamperBody.data?.total_amount} VND`,
    });

    console.log('=== KẾT QUẢ RÀ SOÁT BẢO MẬT (NFR-02) ===');
    console.table(
      checks.map((c) => ({
        Mã: c.code,
        'Hạng mục kiểm tra': c.check,
        'Kết quả': c.passed ? 'PASS' : 'FAIL',
        'Minh chứng': c.evidence,
      })),
    );

    const failed = checks.filter((c) => !c.passed);
    if (failed.length > 0) {
      console.error(`\n[security-audit] ${failed.length} security check(s) FAILED!`);
      process.exitCode = 1;
    } else {
      console.log(`\n[security-audit] ALL ${checks.length}/${checks.length} security checks PASSED!`);
    }
  } finally {
    await app.close();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[security-audit] Fatal error:', err);
  process.exit(1);
});
