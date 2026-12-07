import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fastifyJwt, { type JWT } from '@fastify/jwt';
import { getEnv } from '../config/env';
import type { AppRole } from '../db/tx';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AccessTokenPayload {
  sub: string;
  role: AppRole;
  username: string;
  restaurantId: string | null;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  role: AppRole;
  type: 'refresh';
}

export interface AuthUser {
  id: string;
  role: AppRole;
  username: string;
  restaurantId: string | null;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AccessTokenPayload | RefreshTokenPayload;
    user: AccessTokenPayload;
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }

  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (
      ...roles: AppRole[]
    ) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    signAccessToken: (payload: Omit<AccessTokenPayload, 'type'>) => string;
    signRefreshToken: (payload: Omit<RefreshTokenPayload, 'type'>) => string;
    verifyRefreshToken: (token: string) => RefreshTokenPayload;
  }
}

interface NamespacedJwt extends JWT {
  refresh?: JWT;
}

export async function registerAuthPlugin(app: FastifyInstance): Promise<void> {
  const env = getEnv();

  await app.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    sign: {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    },
  });

  await app.register(fastifyJwt, {
    secret: env.REFRESH_SECRET,
    namespace: 'refresh',
    sign: {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN,
    },
  });

  app.decorate('signAccessToken', (payload: Omit<AccessTokenPayload, 'type'>): string => {
    return app.jwt.sign({ ...payload, type: 'access' }, { expiresIn: env.JWT_ACCESS_EXPIRES_IN });
  });

  app.decorate('signRefreshToken', (payload: Omit<RefreshTokenPayload, 'type'>): string => {
    const refreshJwt = (app.jwt as NamespacedJwt).refresh;
    if (!refreshJwt) {
      throw new Error('Refresh JWT namespace not initialized');
    }
    return refreshJwt.sign({ ...payload, type: 'refresh' }, { expiresIn: env.JWT_REFRESH_EXPIRES_IN });
  });

  app.decorate('verifyRefreshToken', (token: string): RefreshTokenPayload => {
    const refreshJwt = (app.jwt as NamespacedJwt).refresh;
    if (!refreshJwt) {
      throw new Error('Refresh JWT namespace not initialized');
    }
    try {
      const decoded = refreshJwt.verify<RefreshTokenPayload>(token);
      if (decoded.type !== 'refresh' || !decoded.sub) {
        throw new UnauthorizedError('Refresh token không hợp lệ', 'INVALID_REFRESH_TOKEN');
      }
      return decoded;
    } catch {
      throw new UnauthorizedError('Refresh token không hợp lệ hoặc đã hết hạn', 'INVALID_REFRESH_TOKEN');
    }
  });

  app.decorate('authenticate', async (request: FastifyRequest, _reply: FastifyReply) => {
    try {
      const decoded = await request.jwtVerify<AccessTokenPayload>();
      if (decoded.type !== 'access' || !decoded.sub || !decoded.role) {
        throw new UnauthorizedError('Access token không hợp lệ');
      }
      request.authUser = {
        id: decoded.sub,
        role: decoded.role,
        username: decoded.username,
        restaurantId: decoded.restaurantId ?? null,
      };
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        throw err;
      }
      throw new UnauthorizedError('Vui lòng đăng nhập để tiếp tục');
    }
  });

  app.decorate('requireRole', (...roles: AppRole[]) => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      if (!request.authUser) {
        await app.authenticate(request, reply);
      }
      if (!request.authUser || !roles.includes(request.authUser.role)) {
        throw new ForbiddenError('Bạn không có quyền truy cập chức năng này');
      }
    };
  });
}
