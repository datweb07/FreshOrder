import type { Pool, PoolClient } from 'pg';
import type { ProductListQuery } from './schemas';

type Queryable = Pool | PoolClient;

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  color_token: string;
  sort_order: number;
  product_count: number;
}

export interface ProductDto {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  category_color: string;
  name: string;
  sku: string;
  description: string | null;
  image_url: string | null;
  unit: 'kg' | 'bó' | 'khay' | 'thùng';
  weight_kg_per_unit: number;
  price: number;
  stock_qty: number;
  low_stock_threshold: number;
  min_order_qty: number;
  certification: 'VietGAP' | 'GlobalGAP' | 'HACCP';
  origin: string;
  is_active: boolean;
  price_updated_at: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SORT_SQL_MAP: Record<ProductListQuery['sort'], string> = {
  name_asc: 'c.sort_order ASC, p.name ASC',
  price_asc: 'p.price ASC, p.name ASC',
  price_desc: 'p.price DESC, p.name ASC',
  stock_desc: 'p.stock_qty DESC, p.name ASC',
  newest: 'p.created_at DESC, p.name ASC',
};

export function mapProductRow(row: Record<string, unknown>): ProductDto {
  return {
    id: String(row.id),
    category_id: String(row.category_id),
    category_name: String(row.category_name),
    category_slug: String(row.category_slug),
    category_color: String(row.category_color),
    name: String(row.name),
    sku: String(row.sku),
    description: row.description ? String(row.description) : null,
    image_url: row.image_url ? String(row.image_url) : null,
    unit: row.unit as ProductDto['unit'],
    weight_kg_per_unit: Number(row.weight_kg_per_unit),
    price: Number(row.price),
    stock_qty: Number(row.stock_qty),
    low_stock_threshold: Number(row.low_stock_threshold),
    min_order_qty: Number(row.min_order_qty),
    certification: row.certification as ProductDto['certification'],
    origin: String(row.origin),
    is_active: Boolean(row.is_active),
    price_updated_at: String(row.price_updated_at),
  };
}

export async function listCategories(client: Queryable): Promise<CategoryDto[]> {
  const res = await client.query(
    `SELECT
       c.id,
       c.name,
       c.slug,
       c.color_token,
       c.sort_order,
       COUNT(p.id) FILTER (WHERE p.is_active = TRUE)::INTEGER AS product_count
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.name ASC`,
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    color_token: String(row.color_token),
    sort_order: Number(row.sort_order),
    product_count: Number(row.product_count),
  }));
}

export async function listActiveProducts(
  client: Queryable,
  query: ProductListQuery,
): Promise<{ items: ProductDto[]; total: number }> {
  const conditions: string[] = ['p.is_active = TRUE'];
  const params: unknown[] = [];

  if (query.q && query.q.length > 0) {
    params.push(`%${query.q}%`);
    const idx = params.length;
    conditions.push(
      `(p.name ILIKE $${idx} OR p.sku ILIKE $${idx} OR p.origin ILIKE $${idx} OR COALESCE(p.description, '') ILIKE $${idx})`,
    );
  }

  if (query.category && query.category.length > 0) {
    params.push(query.category);
    const idx = params.length;
    if (UUID_REGEX.test(query.category)) {
      conditions.push(`p.category_id = $${idx}::uuid`);
    } else {
      conditions.push(`c.slug = $${idx}`);
    }
  }

  if (query.certification) {
    params.push(query.certification);
    conditions.push(`p.certification = $${params.length}`);
  }

  if (query.in_stock === true) {
    conditions.push('p.stock_qty > 0');
  } else if (query.in_stock === false) {
    conditions.push('p.stock_qty = 0');
  }

  const whereClause = conditions.join(' AND ');
  const orderBy = SORT_SQL_MAP[query.sort];
  const offset = (query.page - 1) * query.limit;
  params.push(query.limit, offset);

  // Single-query pagination with COUNT(*) OVER() (NFR-01: eliminates 4 extra WAN round-trips)
  const dataRes = await client.query(
    `SELECT
       COUNT(*) OVER()::INTEGER AS total_count,
       p.id,
       p.category_id,
       c.name AS category_name,
       c.slug AS category_slug,
       c.color_token AS category_color,
       p.name,
       p.sku,
       p.description,
       p.image_url,
       p.unit,
       p.weight_kg_per_unit,
       p.price,
       p.stock_qty,
       p.low_stock_threshold,
       p.min_order_qty,
       p.certification,
       p.origin,
       p.is_active,
       p.price_updated_at
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE ${whereClause}
     ORDER BY ${orderBy}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  let total = dataRes.rows[0] ? Number(dataRes.rows[0].total_count) : 0;
  if (dataRes.rows.length === 0 && query.page > 1) {
    const countRes = await client.query<{ total: string }>(
      `SELECT COUNT(*)::TEXT AS total
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${whereClause}`,
      params.slice(0, params.length - 2),
    );
    total = Number(countRes.rows[0]?.total ?? 0);
  }

  return {
    items: dataRes.rows.map(mapProductRow),
    total,
  };
}

export async function findActiveProductById(
  client: Queryable,
  productId: string,
): Promise<ProductDto | null> {
  const res = await client.query(
    `SELECT
       p.id,
       p.category_id,
       c.name AS category_name,
       c.slug AS category_slug,
       c.color_token AS category_color,
       p.name,
       p.sku,
       p.description,
       p.image_url,
       p.unit,
       p.weight_kg_per_unit,
       p.price,
       p.stock_qty,
       p.low_stock_threshold,
       p.min_order_qty,
       p.certification,
       p.origin,
       p.is_active,
       p.price_updated_at
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1 AND p.is_active = TRUE
     LIMIT 1`,
    [productId],
  );
  const row = res.rows[0];
  return row ? mapProductRow(row) : null;
}
