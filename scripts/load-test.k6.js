/**
 * FreshOrder k6 Load Test Script (NFR-01: 50 Concurrent Virtual Users)
 *
 * Install k6: https://grafana.com/docs/k6/latest/set-up/install-k6/
 * Run:
 *   k6 run -e API_URL=http://localhost:4000 scripts/load-test.k6.js
 *   k6 run -e API_URL=https://<render-domain> -e ENABLE_ORDER_WRITE=true scripts/load-test.k6.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const API_URL = (__ENV.API_URL || 'http://localhost:4000').replace(/\/+$/, '');
const ENABLE_ORDER_WRITE = __ENV.ENABLE_ORDER_WRITE === 'true';
const PRODUCT_CAINGOT_ID = '44444444-4444-4444-8444-000000000005';

const productsLatency = new Trend('freshorder_products_ms');
const orderLatency = new Trend('freshorder_order_ms');

export const options = {
  scenarios: {
    catalog_browsing_50vu: {
      executor: 'constant-vus',
      vus: 50,
      duration: '20s',
      exec: 'browseCatalog',
    },
    ...(ENABLE_ORDER_WRITE
      ? {
          order_burst_50vu: {
            executor: 'per-vu-iterations',
            vus: 50,
            iterations: 1,
            startTime: '5s',
            exec: 'placeOrder',
          },
        }
      : {}),
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    freshorder_products_ms: ['p(95)<2000'], // NFR-01: < 2.0s
    ...(ENABLE_ORDER_WRITE ? { freshorder_order_ms: ['p(95)<500'] } : {}), // NFR-01: < 500ms
  },
};

export function setup() {
  const loginRes = http.post(
    `${API_URL}/auth/login`,
    JSON.stringify({
      identifier: __ENV.DEMO_USER || 'nhahang_dalat',
      password: __ENV.DEMO_PASSWORD || 'Fresh@2026',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  const body = loginRes.json();
  return { token: body && body.access_token ? body.access_token : '' };
}

export function browseCatalog() {
  const res = http.get(`${API_URL}/products?limit=24`);
  productsLatency.add(res.timings.duration);
  check(res, {
    'GET /products status 200': (r) => r.status === 200,
  });
  sleep(0.5);
}

export function placeOrder(data) {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000 + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const res = http.post(
    `${API_URL}/orders`,
    JSON.stringify({
      delivery_date: tomorrow,
      delivery_slot: '05:00-06:00',
      payment_method: 'cod',
      note: 'k6 50-VU load test',
      items: [{ product_id: PRODUCT_CAINGOT_ID, quantity: 0.5 }],
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.token}`,
      },
    },
  );
  orderLatency.add(res.timings.duration);
  check(res, {
    'POST /orders returns 201 or 409 (no 5xx)': (r) => r.status === 201 || r.status === 409,
  });
}
