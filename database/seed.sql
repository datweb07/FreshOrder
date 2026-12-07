-- ============================================================================
-- FreshOrder Seed Data (Idempotent)
-- Matches Master Prompt Section 6 & UAT Scenarios AT-01..AT-08
--
-- Password hashes generated via: npm run db:hash-passwords (bcryptjs, cost=10)
--   - admin_ncc     : Admin@2026
--   - nhahang_dalat : Fresh@2026
--   - nhahang_b     : Fresh@2026
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Users (3 demo accounts)
-- ----------------------------------------------------------------------------
INSERT INTO users (id, username, email, password_hash, full_name, phone, role, is_active)
VALUES
  (
    '11111111-1111-4111-8111-000000000001',
    'admin_ncc',
    'admin@freshorder.vn',
    '$2a$10$Qu5VIgacHaEfETZ3nlRnVu1SHUXew9xgJ1yFMAY117FLSKZqRiX.6',
    'Nguyễn Văn Quản Lý',
    '0901000001',
    'supplier_admin',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-000000000002',
    'nhahang_dalat',
    'dalat@freshorder.vn',
    '$2a$10$8rs4o3fqjOAVNhQ3eh7C3.RNClnycu0xi/MpXBve9UZ3rrq4Lz4vS',
    'Trần Minh Bếp Trưởng',
    '0902000002',
    'restaurant',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-000000000003',
    'nhahang_b',
    'saigonb@freshorder.vn',
    '$2a$10$9gkXpXlPvI9JqWBx4HIsseJUz7Zc5icKmYOqeukpkNe8FeEYDA0ES',
    'Lê Thị Thu Hà',
    '0903000003',
    'restaurant',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Restaurants (Nhà hàng A & Nhà hàng B có công nợ gối đầu 7 ngày)
-- ----------------------------------------------------------------------------
INSERT INTO restaurants (id, user_id, name, address, tax_code, contact_name, credit_limit, debt_term_days)
VALUES
  (
    '22222222-2222-4222-8222-000000000001',
    '11111111-1111-4111-8111-000000000002',
    'Nhà hàng Đà Lạt Phố',
    '128 Nguyễn Thị Minh Khai, Phường Võ Thị Sáu, Quận 3, TP.HCM',
    '0316001122',
    'Trần Minh Bếp Trưởng',
    0,
    7
  ),
  (
    '22222222-2222-4222-8222-000000000002',
    '11111111-1111-4111-8111-000000000003',
    'Nhà hàng Bếp Sài Gòn (Nhà hàng B)',
    '45 Lê Thánh Tôn, Phường Bến Nghé, Quận 1, TP.HCM',
    '0316003344',
    'Lê Thị Thu Hà',
    50000000,
    7
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. Categories (5 nhóm hàng với màu chip chuẩn design system mục 8)
-- ----------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, color_token, sort_order)
VALUES
  ('33333333-3333-4333-8333-000000000001', 'Rau ăn lá',         'rau-an-la',        'green',  1),
  ('33333333-3333-4333-8333-000000000002', 'Củ quả',            'cu-qua',           'orange', 2),
  ('33333333-3333-4333-8333-000000000003', 'Nấm tươi',          'nam-tuoi',         'amber',  3),
  ('33333333-3333-4333-8333-000000000004', 'Rau thơm & Gia vị', 'rau-thom-gia-vi',  'lime',   4),
  ('33333333-3333-4333-8333-000000000005', 'Thịt sạch',         'thit-sach',        'rose',   5)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. Products (15 sản phẩm VietGAP / GlobalGAP / HACCP - mục 6, AT-02, AT-06)
-- ----------------------------------------------------------------------------
INSERT INTO products (
  id, category_id, name, sku, description, image_url,
  unit, weight_kg_per_unit, price, stock_qty, low_stock_threshold,
  min_order_qty, certification, origin, is_active
)
VALUES
  (
    '44444444-4444-4444-8444-000000000001',
    '33333333-3333-4333-8333-000000000001',
    'Cải thìa VietGAP',
    'RAU-001',
    'Cải thìa tươi thu hoạch sáng sớm tại Đà Lạt, sơ chế sạch đất, đóng sọt thoáng khí.',
    'https://placehold.co/600x450/E8F5E9/2E7D32?text=Cai+Thia+VietGAP',
    'kg', 1.000, 24000, 85.00, 10.00, 0.50, 'VietGAP', 'Đà Lạt, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000002',
    '33333333-3333-4333-8333-000000000001',
    'Xà lách Lolo xanh',
    'RAU-002',
    'Xà lách Lolo thủy canh chuẩn GlobalGAP, lá giòn ngọt, phù hợp salad bếp Âu - Á.',
    'https://placehold.co/600x450/E8F5E9/2E7D32?text=Xa+Lach+Lolo',
    'kg', 1.000, 38000, 60.00, 10.00, 0.50, 'GlobalGAP', 'Đà Lạt, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000003',
    '33333333-3333-4333-8333-000000000001',
    'Cải bó xôi hữu cơ',
    'RAU-003',
    'Cải bó xôi (rau chân vịt) bó chuẩn 500g, lá dày màu xanh đậm, giàu sắt.',
    'https://placehold.co/600x450/E8F5E9/2E7D32?text=Cai+Bo+Xoi',
    'bó', 0.500, 22000, 70.00, 10.00, 1.00, 'VietGAP', 'Đơn Dương, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000004',
    '33333333-3333-4333-8333-000000000001',
    'Mồng tơi sạch',
    'RAU-004',
    'Mồng tơi ngọn non, bó chuẩn 400g, thu hoạch trong ngày tại nông trại Củ Chi.',
    'https://placehold.co/600x450/E8F5E9/2E7D32?text=Mong+Toi+Sach',
    'bó', 0.400, 14000, 90.00, 10.00, 1.00, 'VietGAP', 'Củ Chi, TP.HCM', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000005',
    '33333333-3333-4333-8333-000000000001',
    'Cải ngọt VietGAP',
    'RAU-005',
    'Cải ngọt thân giòn, không dư lượng thuốc BVTV; đơn giá sỉ 25.000đ/kg (AT-02).',
    'https://placehold.co/600x450/E8F5E9/2E7D32?text=Cai+Ngot+VietGAP',
    'kg', 1.000, 25000, 120.00, 15.00, 0.50, 'VietGAP', 'Củ Chi, TP.HCM', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000006',
    '33333333-3333-4333-8333-000000000002',
    'Cà chua Beef Đà Lạt',
    'CUQ-001',
    'Cà chua Beef quả to đều, thịt dày ít hạt, tồn kho khởi tạo 100 kg (AT-06).',
    'https://placehold.co/600x450/FFF3E0/E65100?text=Ca+Chua+Beef',
    'kg', 1.000, 35000, 100.00, 15.00, 0.50, 'GlobalGAP', 'Đà Lạt, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000007',
    '33333333-3333-4333-8333-000000000002',
    'Dưa leo Baby',
    'CUQ-002',
    'Dưa leo Baby trồng nhà màng, giòn ngọt, kích cỡ đồng đều cho nhà hàng.',
    'https://placehold.co/600x450/FFF3E0/E65100?text=Dua+Leo+Baby',
    'kg', 1.000, 28000, 95.00, 10.00, 0.50, 'VietGAP', 'Đức Trọng, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000008',
    '33333333-3333-4333-8333-000000000002',
    'Cà rốt Đà Lạt',
    'CUQ-003',
    'Cà rốt Đà Lạt rửa sạch cát, củ thẳng lõi nhỏ, ngọt đậm tự nhiên.',
    'https://placehold.co/600x450/FFF3E0/E65100?text=Ca+Rot+Da+Lat',
    'kg', 1.000, 26000, 150.00, 15.00, 0.50, 'VietGAP', 'Đà Lạt, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000009',
    '33333333-3333-4333-8333-000000000002',
    'Khoai tây Đà Lạt',
    'CUQ-004',
    'Khoai tây vàng Đà Lạt đóng thùng carton chuẩn 10 kg/thùng cho bếp công nghiệp.',
    'https://placehold.co/600x450/FFF3E0/E65100?text=Khoai+Tay+Thung+10kg',
    'thùng', 10.000, 320000, 25.00, 5.00, 1.00, 'VietGAP', 'Đà Lạt, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000010',
    '33333333-3333-4333-8333-000000000003',
    'Nấm đùi gà',
    'NAM-001',
    'Nấm đùi gà thân trắng chắc, giòn ngọt, bảo quản lạnh 4°C từ trang trại.',
    'https://placehold.co/600x450/EFEBE9/5D4037?text=Nam+Dui+Ga',
    'kg', 1.000, 75000, 45.00, 10.00, 0.50, 'VietGAP', 'Củ Chi, TP.HCM', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000011',
    '33333333-3333-4333-8333-000000000003',
    'Nấm kim châm',
    'NAM-002',
    'Nấm kim châm trắng đóng khay hút ẩm chuẩn 200g/khay, chứng nhận HACCP.',
    'https://placehold.co/600x450/EFEBE9/5D4037?text=Nam+Kim+Cham',
    'khay', 0.200, 18000, 110.00, 15.00, 1.00, 'HACCP', 'Long Thành, Đồng Nai', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000012',
    '33333333-3333-4333-8333-000000000003',
    'Nấm rơm tươi',
    'NAM-003',
    'Nấm rơm búp tròn chọn lọc, thu hái sáng sớm (tồn thấp 8 kg để hiển thị cảnh báo).',
    'https://placehold.co/600x450/EFEBE9/5D4037?text=Nam+Rom+Tuoi',
    'kg', 1.000, 95000, 8.00, 10.00, 0.50, 'VietGAP', 'Đức Hòa, Long An', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000013',
    '33333333-3333-4333-8333-000000000004',
    'Húng tây (Basil)',
    'GVI-001',
    'Húng tây tươi Đà Lạt thơm nồng, bó chuẩn 250g dùng cho sốt pesto & món Âu.',
    'https://placehold.co/600x450/F1F8E9/558B2F?text=Hung+Tay+Basil',
    'bó', 0.250, 16000, 50.00, 10.00, 1.00, 'VietGAP', 'Đà Lạt, Lâm Đồng', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000014',
    '33333333-3333-4333-8333-000000000005',
    'Ức gà phi lê tươi',
    'THT-001',
    'Ức gà không da rút xương mát 0-4°C, đóng gói hút chân không đạt chuẩn HACCP.',
    'https://placehold.co/600x450/FFEBEE/C62828?text=Uc+Ga+Phi+Le',
    'kg', 1.000, 85000, 65.00, 10.00, 0.50, 'HACCP', 'Biên Hòa, Đồng Nai', TRUE
  ),
  (
    '44444444-4444-4444-8444-000000000015',
    '33333333-3333-4333-8333-000000000005',
    'Thịt heo hữu cơ (nạc vai)',
    'THT-002',
    'Thịt heo nạc vai nuôi thảo mộc chuẩn GlobalGAP, truy xuất nguồn gốc đầy đủ.',
    'https://placehold.co/600x450/FFEBEE/C62828?text=Thit+Heo+Huu+Co',
    'kg', 1.000, 155000, 40.00, 10.00, 0.50, 'GlobalGAP', 'Bến Cát, Bình Dương', TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. Historical Seed Orders (FO-1001..FO-1004)
--    Next generated order via order_code_seq will be FO-1005 (AT-04, AT-05).
-- ----------------------------------------------------------------------------
INSERT INTO orders (
  id, order_code, restaurant_id, status, delivery_date, delivery_slot,
  total_amount, total_weight_kg, payment_method, payment_status,
  note, created_at, confirmed_at, delivered_at
)
VALUES
  -- FO-1001: Nhà hàng B - đơn công nợ đã giao cách đây 10 ngày (QUÁ HẠN chu kỳ 7 ngày)
  (
    '55555555-5555-4555-8555-000000001001',
    'FO-1001',
    '22222222-2222-4222-8222-000000000002',
    'delivered',
    CURRENT_DATE - 10,
    '05:00-06:00',
    1300000,
    44.000,
    'debt',
    'unpaid',
    'Giao cửa bếp sau đường Lê Thánh Tôn.',
    NOW() - INTERVAL '11 days',
    NOW() - INTERVAL '10 days 20 hours',
    NOW() - INTERVAL '10 days'
  ),
  -- FO-1002: Nhà hàng A - đơn cũ 5 món, tổng 45 kg (AT-03 Re-order demo!)
  -- Lưu ý: giá snapshot cũ thấp hơn giá hiện hành để kiểm chứng Re-order nạp giá mới nhất.
  (
    '55555555-5555-4555-8555-000000001002',
    'FO-1002',
    '22222222-2222-4222-8222-000000000001',
    'delivered',
    CURRENT_DATE - 3,
    '05:00-06:00',
    1430000,
    45.000,
    'vietqr',
    'paid',
    'Đơn định kỳ bếp chính - vui lòng gọi bảo vệ mở cổng lúc 5h15.',
    NOW() - INTERVAL '4 days',
    NOW() - INTERVAL '3 days 21 hours',
    NOW() - INTERVAL '3 days'
  ),
  -- FO-1003: Nhà hàng B - đơn công nợ đã giao cách đây 4 ngày (trong chu kỳ tuần hiện tại)
  (
    '55555555-5555-4555-8555-000000001003',
    'FO-1003',
    '22222222-2222-4222-8222-000000000002',
    'delivered',
    CURRENT_DATE - 4,
    '06:00-07:00',
    2530000,
    28.000,
    'debt',
    'unpaid',
    'Đơn thịt & nấm cho thực đơn cuối tuần.',
    NOW() - INTERVAL '5 days',
    NOW() - INTERVAL '4 days 20 hours',
    NOW() - INTERVAL '4 days'
  ),
  -- FO-1004: Nhà hàng B - đơn công nợ đã giao cách đây 2 ngày (trong chu kỳ tuần hiện tại)
  (
    '55555555-5555-4555-8555-000000001004',
    'FO-1004',
    '22222222-2222-4222-8222-000000000002',
    'delivered',
    CURRENT_DATE - 2,
    '05:00-06:00',
    1915000,
    35.000,
    'debt',
    'unpaid',
    'Đóng riêng túi rau bó xôi giữ lạnh.',
    NOW() - INTERVAL '3 days',
    NOW() - INTERVAL '2 days 20 hours',
    NOW() - INTERVAL '2 days'
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. Order Items for FO-1001..FO-1004
-- ----------------------------------------------------------------------------
INSERT INTO order_items (id, order_id, product_id, quantity, unit_price, weight_kg_per_unit, line_total)
VALUES
  -- FO-1001 (3 món, 44 kg, 1.300.000đ)
  ('66666666-6666-4666-8666-000000000101', '55555555-5555-4555-8555-000000001001', '44444444-4444-4444-8444-000000000008', 20.00, 26000,   1.000, 520000),
  ('66666666-6666-4666-8666-000000000102', '55555555-5555-4555-8555-000000001001', '44444444-4444-4444-8444-000000000009',  2.00, 320000, 10.000, 640000),
  ('66666666-6666-4666-8666-000000000103', '55555555-5555-4555-8555-000000001001', '44444444-4444-4444-8444-000000000004', 10.00, 14000,   0.400, 140000),

  -- FO-1002 (5 món, tổng 45 kg, 1.430.000đ - AT-03 Re-order demo!)
  ('66666666-6666-4666-8666-000000000201', '55555555-5555-4555-8555-000000001002', '44444444-4444-4444-8444-000000000001', 10.00, 22000,   1.000, 220000),
  ('66666666-6666-4666-8666-000000000202', '55555555-5555-4555-8555-000000001002', '44444444-4444-4444-8444-000000000005', 10.00, 24000,   1.000, 240000),
  ('66666666-6666-4666-8666-000000000203', '55555555-5555-4555-8555-000000001002', '44444444-4444-4444-8444-000000000008', 10.00, 25000,   1.000, 250000),
  ('66666666-6666-4666-8666-000000000204', '55555555-5555-4555-8555-000000001002', '44444444-4444-4444-8444-000000000009',  1.00, 310000, 10.000, 310000),
  ('66666666-6666-4666-8666-000000000205', '55555555-5555-4555-8555-000000001002', '44444444-4444-4444-8444-000000000014',  5.00, 82000,   1.000, 410000),

  -- FO-1003 (3 món, 28 kg, 2.530.000đ)
  ('66666666-6666-4666-8666-000000000301', '55555555-5555-4555-8555-000000001003', '44444444-4444-4444-8444-000000000015', 10.00, 155000,  1.000, 1550000),
  ('66666666-6666-4666-8666-000000000302', '55555555-5555-4555-8555-000000001003', '44444444-4444-4444-8444-000000000010',  8.00, 75000,   1.000,  600000),
  ('66666666-6666-4666-8666-000000000303', '55555555-5555-4555-8555-000000001003', '44444444-4444-4444-8444-000000000002', 10.00, 38000,   1.000,  380000),

  -- FO-1004 (3 món, 35 kg, 1.915.000đ)
  ('66666666-6666-4666-8666-000000000401', '55555555-5555-4555-8555-000000001004', '44444444-4444-4444-8444-000000000014', 15.00, 85000,   1.000, 1275000),
  ('66666666-6666-4666-8666-000000000402', '55555555-5555-4555-8555-000000001004', '44444444-4444-4444-8444-000000000007', 15.00, 28000,   1.000,  420000),
  ('66666666-6666-4666-8666-000000000403', '55555555-5555-4555-8555-000000001004', '44444444-4444-4444-8444-000000000003', 10.00, 22000,   0.500,  220000)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. Payments (giao dịch đã thanh toán VietQR cho FO-1002)
-- ----------------------------------------------------------------------------
INSERT INTO payments (
  id, order_id, method, amount, status, sepay_transaction_id, note, raw_payload, paid_at
)
VALUES (
  '77777777-7777-4777-8777-000000001002',
  '55555555-5555-4555-8555-000000001002',
  'vietqr',
  1430000,
  'paid',
  'SEED-SEPAY-1002',
  'Thanh toán tự động VietQR FO1002 (dữ liệu mẫu)',
  '{"source":"seed","content":"FO1002","transferAmount":1430000}'::jsonb,
  NOW() - INTERVAL '3 days 22 hours'
)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 8. Initial Inventory Logs (nhập tồn đầu kỳ cho 15 sản phẩm)
-- ----------------------------------------------------------------------------
INSERT INTO inventory_logs (id, product_id, change_qty, stock_before, stock_after, reason, note, created_by)
VALUES
  ('88888888-8888-4888-8888-000000000001', '44444444-4444-4444-8444-000000000001',  85.00, 0,  85.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000002', '44444444-4444-4444-8444-000000000002',  60.00, 0,  60.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000003', '44444444-4444-4444-8444-000000000003',  70.00, 0,  70.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000004', '44444444-4444-4444-8444-000000000004',  90.00, 0,  90.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000005', '44444444-4444-4444-8444-000000000005', 120.00, 0, 120.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000006', '44444444-4444-4444-8444-000000000006', 100.00, 0, 100.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000007', '44444444-4444-4444-8444-000000000007',  95.00, 0,  95.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000008', '44444444-4444-4444-8444-000000000008', 150.00, 0, 150.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000009', '44444444-4444-4444-8444-000000000009',  25.00, 0,  25.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000010', '44444444-4444-4444-8444-000000000010',  45.00, 0,  45.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000011', '44444444-4444-4444-8444-000000000011', 110.00, 0, 110.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000012', '44444444-4444-4444-8444-000000000012',   8.00, 0,   8.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000013', '44444444-4444-4444-8444-000000000013',  50.00, 0,  50.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000014', '44444444-4444-4444-8444-000000000014',  65.00, 0,  65.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001'),
  ('88888888-8888-4888-8888-000000000015', '44444444-4444-4444-8444-000000000015',  40.00, 0,  40.00, 'restock', 'Nhập kho đầu kỳ (seed)', '11111111-1111-4111-8111-000000000001')
ON CONFLICT (id) DO NOTHING;

-- Synchronize order_code_seq so the next newly created order starts at FO-1005
SELECT setval(
  'order_code_seq',
  GREATEST(
    (
      SELECT COALESCE(
        MAX(NULLIF(regexp_replace(order_code, '[^0-9]', '', 'g'), '')::INTEGER),
        1004
      ) + 1
      FROM orders
    ),
    1005
  ),
  FALSE
);

COMMIT;
