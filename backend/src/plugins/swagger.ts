import type { FastifyInstance } from 'fastify';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

export async function registerSwaggerPlugin(app: FastifyInstance): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'FreshOrder B2B API',
        description:
          'REST API nền tảng đặt hàng thực phẩm sạch B2B FreshOrder (Nhóm 02 – QLDA CNTT). Hỗ trợ JWT + PostgreSQL RLS, trừ/hoàn kho ACID (FR-09), VietQR/SePay Webhook (FR-06) và đối soát công nợ 7 ngày (FR-10).',
        version: '1.0.0',
      },
      tags: [
        { name: 'Health', description: 'Kiểm tra trạng thái hệ thống (NFR-03)' },
        { name: 'Auth', description: 'Đăng ký, đăng nhập, refresh token, phân quyền (FR-01)' },
        { name: 'Catalog', description: 'Danh mục & sản phẩm sạch VietGAP/GlobalGAP (FR-02)' },
        { name: 'Orders', description: 'Đặt hàng B2B, lịch sử đơn, 1-Click Re-order (FR-03..FR-05, FR-09)' },
        { name: 'Payments', description: 'VietQR động, Webhook SePay, xác nhận thu tiền COD (FR-06)' },
        { name: 'Debt', description: 'Công nợ gối đầu 7 ngày, ghi nhận thanh toán & xuất CSV (FR-10)' },
        { name: 'Admin', description: 'Quản trị nhà cung cấp: Dashboard, duyệt/hủy đơn, giá sỉ & kho (FR-07..FR-09)' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
          sepayApikey: {
            type: 'apiKey',
            in: 'header',
            name: 'Authorization',
            description: 'Format: Apikey <SEPAY_API_KEY>',
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
    },
  });
}
