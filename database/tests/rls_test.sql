-- ============================================================================
-- RLS Proof & Security Verification Test (FR-01, NFR-02, AT-01, AT-07)
-- FreshOrder B2B Platform
--
-- MUST be executed as a non-BYPASSRLS role (e.g. app_backend) after running
-- migrations 001..004 and seed.sql:
--   psql "$DATABASE_APP_URL" -v ON_ERROR_STOP=1 -f database/tests/rls_test.sql
--   OR: npm run db:test:rls
-- ============================================================================

BEGIN;

DO $$
DECLARE
  -- Deterministic seeded UUIDs (matching database/seed.sql)
  v_admin_user_id  CONSTANT UUID := '11111111-1111-4111-8111-000000000001';
  v_rest_a_user_id CONSTANT UUID := '11111111-1111-4111-8111-000000000002';
  v_rest_b_user_id CONSTANT UUID := '11111111-1111-4111-8111-000000000003';

  v_rest_a_id      CONSTANT UUID := '22222222-2222-4222-8222-000000000001';
  v_rest_b_id      CONSTANT UUID := '22222222-2222-4222-8222-000000000002';

  v_is_super       BOOLEAN;
  v_bypass_rls     BOOLEAN;
  v_count          INTEGER;
  v_rowcount       INTEGER;
  v_total_debt     NUMERIC;
  v_week_debt      NUMERIC;
  v_overdue_debt   NUMERIC;
  v_blocked        BOOLEAN;
BEGIN
  -- --------------------------------------------------------------------------
  -- 0. Guard: verify caller does NOT bypass RLS
  -- --------------------------------------------------------------------------
  SELECT rolsuper, rolbypassrls
  INTO v_is_super, v_bypass_rls
  FROM pg_roles
  WHERE rolname = current_user;

  IF v_is_super OR v_bypass_rls THEN
    RAISE EXCEPTION 'INVALID TEST ROLE: "%" has superuser=% bypassrls=%. Connect as app_backend!',
      current_user, v_is_super, v_bypass_rls;
  END IF;
  RAISE NOTICE '[PASS 0] Role "%" is non-superuser and NOBYPASSRLS.', current_user;

  -- --------------------------------------------------------------------------
  -- 1. Anonymous context (no app.user_id / app.role set) -> fail-closed
  -- --------------------------------------------------------------------------
  PERFORM set_config('app.user_id', '', true);
  PERFORM set_config('app.role', '', true);

  SELECT COUNT(*) INTO v_count FROM orders;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL 1a: Anonymous user saw % orders (expected 0)', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM restaurants;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL 1b: Anonymous user saw % restaurants (expected 0)', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM users;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL 1c: Anonymous user saw % users (expected 0)', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM v_debt_summary;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL 1d: Anonymous user saw % v_debt_summary rows (expected 0)', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM products;
  IF v_count < 15 THEN
    RAISE EXCEPTION 'FAIL 1e: Public catalog returned % active products (expected >= 15)', v_count;
  END IF;
  RAISE NOTICE '[PASS 1] Anonymous context is fail-closed on private tables & sees % active products.', v_count;

  -- --------------------------------------------------------------------------
  -- 2. Restaurant A (nhahang_dalat) isolation checks
  -- --------------------------------------------------------------------------
  PERFORM set_config('app.user_id', v_rest_a_user_id::TEXT, true);
  PERFORM set_config('app.role', 'restaurant', true);

  -- 2a. Can only read Restaurant A profile
  SELECT COUNT(*) INTO v_count FROM restaurants;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL 2a: Restaurant A saw % restaurants (expected 1)', v_count;
  END IF;

  -- 2b. Cannot read Restaurant B orders (FO-1001, FO-1003, FO-1004)
  SELECT COUNT(*) INTO v_count FROM orders WHERE restaurant_id = v_rest_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL 2b: Restaurant A leaked % orders belonging to Restaurant B!', v_count;
  END IF;

  -- 2c. Sees only its own order FO-1002 and its 5 order_items + 1 payment
  SELECT COUNT(*) INTO v_count FROM orders WHERE order_code = 'FO-1002';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL 2c: Restaurant A did not see its own order FO-1002 (count=%)', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM order_items;
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'FAIL 2c-items: Restaurant A expected 5 own order_items (FO-1002), saw %', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM payments;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL 2c-payments: Restaurant A expected 1 own payment (FO-1002), saw %', v_count;
  END IF;

  -- 2d. Cannot see Restaurant B debt summary via view (tests security_invoker = true)
  SELECT COUNT(*) INTO v_count FROM v_debt_summary WHERE restaurant_id = v_rest_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL 2d: Restaurant A leaked Restaurant B debt via v_debt_summary!';
  END IF;

  -- 2e. Cannot INSERT an order impersonating Restaurant B
  v_blocked := FALSE;
  BEGIN
    INSERT INTO orders (
      order_code, restaurant_id, status, delivery_date, delivery_slot,
      total_amount, total_weight_kg, payment_method, payment_status
    ) VALUES (
      'FO-9999', v_rest_b_id, 'pending', CURRENT_DATE + 1, '05:00-06:00',
      100000, 4.000, 'cod', 'unpaid'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL 2e: Restaurant A was able to INSERT an order for Restaurant B!';
  END IF;

  -- 2f. Cannot UPDATE Restaurant B order
  UPDATE orders SET note = 'tampered' WHERE order_code = 'FO-1003';
  GET DIAGNOSTICS v_rowcount = ROW_COUNT;
  IF v_rowcount <> 0 THEN
    RAISE EXCEPTION 'FAIL 2f: Restaurant A updated % rows of Restaurant B order!', v_rowcount;
  END IF;

  -- 2g. Cannot tamper with product wholesale prices
  v_blocked := FALSE;
  BEGIN
    UPDATE products SET price = 1 WHERE sku = 'RAU-005';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL 2g: Restaurant A was able to tamper with product price!';
  END IF;

  -- 2h. Cannot self-raise credit_limit
  v_blocked := FALSE;
  BEGIN
    UPDATE restaurants SET credit_limit = 999999999 WHERE id = v_rest_a_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL 2h: Restaurant A was able to raise its own credit_limit!';
  END IF;

  -- 2i. Cannot forge a payment record
  v_blocked := FALSE;
  BEGIN
    INSERT INTO payments (order_id, method, amount, status)
    VALUES ('55555555-5555-4555-8555-000000001002', 'vietqr', 1430000, 'paid');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL 2i: Restaurant A was able to INSERT a forged payment record!';
  END IF;

  RAISE NOTICE '[PASS 2] Restaurant A (nhahang_dalat) cannot read/write Restaurant B data or tamper with price/credit/payments.';

  -- --------------------------------------------------------------------------
  -- 3. Restaurant B (nhahang_b) isolation & AT-07 debt view accuracy
  -- --------------------------------------------------------------------------
  PERFORM set_config('app.user_id', v_rest_b_user_id::TEXT, true);
  PERFORM set_config('app.role', 'restaurant', true);

  SELECT COUNT(*) INTO v_count FROM orders WHERE order_code = 'FO-1002';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL 3a: Restaurant B leaked Restaurant A order FO-1002!';
  END IF;

  SELECT COUNT(*) INTO v_count FROM orders;
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'FAIL 3b: Restaurant B expected 3 own orders (FO-1001, FO-1003, FO-1004), saw %', v_count;
  END IF;

  SELECT total_debt, current_week_debt, overdue_debt
  INTO v_total_debt, v_week_debt, v_overdue_debt
  FROM v_debt_summary
  WHERE restaurant_id = v_rest_b_id;

  IF v_week_debt <> 4445000 OR v_overdue_debt <> 1300000 OR v_total_debt <> 5745000 THEN
    RAISE EXCEPTION 'FAIL 3c: Restaurant B v_debt_summary mismatch (total=%, week=%, overdue=%)',
      v_total_debt, v_week_debt, v_overdue_debt;
  END IF;

  RAISE NOTICE '[PASS 3] Restaurant B sees only own orders & accurate debt (week=% VND, overdue=% VND, total=% VND).',
    v_week_debt, v_overdue_debt, v_total_debt;

  -- --------------------------------------------------------------------------
  -- 4. Supplier Admin (admin_ncc) full visibility
  -- --------------------------------------------------------------------------
  PERFORM set_config('app.user_id', v_admin_user_id::TEXT, true);
  PERFORM set_config('app.role', 'supplier_admin', true);

  SELECT COUNT(*) INTO v_count FROM restaurants;
  IF v_count < 2 THEN
    RAISE EXCEPTION 'FAIL 4a: supplier_admin expected >= 2 restaurants, saw %', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM orders;
  IF v_count < 4 THEN
    RAISE EXCEPTION 'FAIL 4b: supplier_admin expected >= 4 orders, saw %', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM v_debt_summary;
  IF v_count < 2 THEN
    RAISE EXCEPTION 'FAIL 4c: supplier_admin expected >= 2 debt summary rows, saw %', v_count;
  END IF;

  RAISE NOTICE '[PASS 4] supplier_admin has full access across all restaurants, orders, and debt summaries.';
END $$;

ROLLBACK;
