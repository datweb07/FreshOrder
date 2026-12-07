import type { FastifyInstance } from 'fastify';
import { getEnv } from '../../config/env';
import { loginSchema, refreshSchema, registerSchema } from './schemas';
import * as authService from './service';

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  const isTest = getEnv().NODE_ENV === 'test';

  // FR-01: Register new restaurant account
  app.post(
    '/auth/register',
    {
      config: {
        rateLimit: {
          max: isTest ? 500 : 10,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Đăng ký tài khoản nhà hàng B2B (FR-01)',
      },
    },
    async (request, reply) => {
      const body = registerSchema.parse(request.body);
      const result = await authService.registerRestaurant(app, body, app.dbPool);
      return reply.code(201).send(result);
    },
  );

  // FR-01 & NFR-02: Login with rate limit
  app.post(
    '/auth/login',
    {
      config: {
        rateLimit: {
          max: isTest ? 500 : 15,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Đăng nhập bằng username hoặc email (FR-01, AT-01)',
      },
    },
    async (request, reply) => {
      const body = loginSchema.parse(request.body);
      const result = await authService.login(app, body, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  // FR-01: Refresh access token
  app.post(
    '/auth/refresh',
    {
      config: {
        rateLimit: {
          max: isTest ? 500 : 30,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Làm mới cặp access/refresh token (FR-01)',
      },
    },
    async (request, reply) => {
      const body = refreshSchema.parse(request.body);
      const result = await authService.refreshTokens(app, body, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  // FR-01: Logout (revoke stored refresh token hash)
  app.post(
    '/auth/logout',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Auth'],
        summary: 'Đăng xuất và thu hồi refresh token (FR-01)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      await authService.logout(request.authUser!, app.dbPool);
      return reply.code(200).send({ success: true, message: 'Đăng xuất thành công' });
    },
  );

  // FR-01: Current profile
  app.get(
    '/auth/me',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Auth'],
        summary: 'Lấy thông tin người dùng hiện tại (FR-01)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const profile = await authService.getMe(request.authUser!, app.dbPool);
      return reply.code(200).send(profile);
    },
  );
}
