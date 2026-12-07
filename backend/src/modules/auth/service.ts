import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { withSystemTx, withUserTx, type TxUserContext } from '../../db/tx';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../../utils/errors';
import {
  hashPassword,
  hashRefreshToken,
  timingSafeEqualString,
  verifyPassword,
} from '../../utils/password';
import * as authRepo from './repository';
import type { LoginInput, RefreshInput, RegisterInput } from './schemas';

export interface AuthResponsePayload {
  access_token: string;
  refresh_token: string;
  user: authRepo.SafeUser;
  restaurant: authRepo.RestaurantProfile | null;
}

export async function registerRestaurant(
  app: FastifyInstance,
  input: RegisterInput,
  pool?: Pool,
): Promise<AuthResponsePayload> {
  const passwordHash = await hashPassword(input.password);

  return withSystemTx(
    'system_auth',
    async (client) => {
      const existingUsername = await authRepo.findUserByIdentifier(client, input.username);
      if (existingUsername) {
        throw new ConflictError('USERNAME_TAKEN', 'Tên đăng nhập đã tồn tại trong hệ thống');
      }
      const existingEmail = await authRepo.findUserByIdentifier(client, input.email);
      if (existingEmail) {
        throw new ConflictError('EMAIL_TAKEN', 'Email đã được đăng ký trước đó');
      }

      const { user, restaurant } = await authRepo.createRestaurantAccount(client, {
        username: input.username,
        email: input.email.toLowerCase(),
        passwordHash,
        fullName: input.full_name,
        phone: input.phone,
        restaurantName: input.restaurant_name,
        address: input.address,
        taxCode: input.tax_code ?? null,
        contactName: input.contact_name ?? input.full_name,
      });

      const accessToken = app.signAccessToken({
        sub: user.id,
        role: user.role,
        username: user.username,
        restaurantId: restaurant.id,
      });
      const refreshToken = app.signRefreshToken({
        sub: user.id,
        role: user.role,
      });

      await authRepo.updateRefreshTokenHash(client, user.id, hashRefreshToken(refreshToken));

      return {
        access_token: accessToken,
        refresh_token: refreshToken,
        user: authRepo.toSafeUser(user),
        restaurant,
      };
    },
    pool,
  );
}

export async function login(
  app: FastifyInstance,
  input: LoginInput,
  pool?: Pool,
): Promise<AuthResponsePayload> {
  return withSystemTx(
    'system_auth',
    async (client) => {
      const user = await authRepo.findUserByIdentifier(client, input.identifier);
      if (!user) {
        throw new UnauthorizedError('Tên đăng nhập hoặc mật khẩu không đúng', 'INVALID_CREDENTIALS');
      }

      const validPassword = await verifyPassword(input.password, user.password_hash);
      if (!validPassword) {
        throw new UnauthorizedError('Tên đăng nhập hoặc mật khẩu không đúng', 'INVALID_CREDENTIALS');
      }

      if (!user.is_active) {
        throw new ForbiddenError('Tài khoản của bạn đã bị tạm khóa', 'ACCOUNT_DISABLED');
      }

      let restaurant: authRepo.RestaurantProfile | null = null;
      if (user.role === 'restaurant') {
        // Switch transaction-local RLS context to the authenticated user to read own restaurant row
        await client.query(
          "SELECT set_config('app.user_id', $1, true), set_config('app.role', $2, true)",
          [user.id, user.role],
        );
        restaurant = await authRepo.findRestaurantByUserId(client, user.id);
      }

      const accessToken = app.signAccessToken({
        sub: user.id,
        role: user.role,
        username: user.username,
        restaurantId: restaurant?.id ?? null,
      });
      const refreshToken = app.signRefreshToken({
        sub: user.id,
        role: user.role,
      });

      await authRepo.updateRefreshTokenHash(client, user.id, hashRefreshToken(refreshToken));

      return {
        access_token: accessToken,
        refresh_token: refreshToken,
        user: authRepo.toSafeUser(user),
        restaurant,
      };
    },
    pool,
  );
}

export async function refreshTokens(
  app: FastifyInstance,
  input: RefreshInput,
  pool?: Pool,
): Promise<AuthResponsePayload> {
  const decoded = app.verifyRefreshToken(input.refresh_token);
  const incomingHash = hashRefreshToken(input.refresh_token);

  return withSystemTx(
    'system_auth',
    async (client) => {
      const user = await authRepo.findUserById(client, decoded.sub);
      if (!user || !user.refresh_token_hash) {
        throw new UnauthorizedError('Refresh token không hợp lệ hoặc đã đăng xuất', 'INVALID_REFRESH_TOKEN');
      }

      if (!timingSafeEqualString(incomingHash, user.refresh_token_hash)) {
        throw new UnauthorizedError('Refresh token không khớp hoặc đã bị thu hồi', 'INVALID_REFRESH_TOKEN');
      }

      if (!user.is_active) {
        throw new ForbiddenError('Tài khoản của bạn đã bị tạm khóa', 'ACCOUNT_DISABLED');
      }

      let restaurant: authRepo.RestaurantProfile | null = null;
      if (user.role === 'restaurant') {
        await client.query(
          "SELECT set_config('app.user_id', $1, true), set_config('app.role', $2, true)",
          [user.id, user.role],
        );
        restaurant = await authRepo.findRestaurantByUserId(client, user.id);
      }

      const accessToken = app.signAccessToken({
        sub: user.id,
        role: user.role,
        username: user.username,
        restaurantId: restaurant?.id ?? null,
      });
      const refreshToken = app.signRefreshToken({
        sub: user.id,
        role: user.role,
      });

      await authRepo.updateRefreshTokenHash(client, user.id, hashRefreshToken(refreshToken));

      return {
        access_token: accessToken,
        refresh_token: refreshToken,
        user: authRepo.toSafeUser(user),
        restaurant,
      };
    },
    pool,
  );
}

export async function logout(user: TxUserContext, pool?: Pool): Promise<void> {
  await withUserTx(
    user,
    async (client) => {
      await authRepo.updateRefreshTokenHash(client, user.id, null);
    },
    pool,
  );
}

export async function getMe(
  user: TxUserContext,
  pool?: Pool,
): Promise<{ user: authRepo.SafeUser; restaurant: authRepo.RestaurantProfile | null }> {
  return withUserTx(
    user,
    async (client) => {
      const dbUser = await authRepo.findUserById(client, user.id);
      if (!dbUser) {
        throw new UnauthorizedError('Tài khoản không tồn tại');
      }
      const restaurant =
        dbUser.role === 'restaurant' ? await authRepo.findRestaurantByUserId(client, dbUser.id) : null;

      return {
        user: authRepo.toSafeUser(dbUser),
        restaurant,
      };
    },
    pool,
  );
}
