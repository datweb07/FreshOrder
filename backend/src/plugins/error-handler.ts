import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';

interface PgLikeError extends Error {
  code?: string;
  detail?: string;
  constraint?: string;
}

function isPgError(err: unknown): err is PgLikeError {
  return typeof err === 'object' && err !== null && 'code' in err && typeof (err as PgLikeError).code === 'string';
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err, request, reply) => {
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      });
    }

    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dữ liệu đầu vào không hợp lệ',
          details: err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      });
    }

    // Fastify rate-limit or built-in validation errors
    const fastifyErr = err as FastifyError;
    if (fastifyErr.statusCode === 429) {
      return reply.code(429).send({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau ít phút.',
        },
      });
    }

    if (fastifyErr.statusCode && fastifyErr.statusCode >= 400 && fastifyErr.statusCode < 500) {
      return reply.code(fastifyErr.statusCode).send({
        error: {
          code: fastifyErr.code || 'BAD_REQUEST',
          message: fastifyErr.message || 'Yêu cầu không hợp lệ',
        },
      });
    }

    // PostgreSQL error mapping
    if (isPgError(err)) {
      if (err.code === '23505') {
        return reply.code(409).send({
          error: {
            code: 'DUPLICATE_RESOURCE',
            message: 'Dữ liệu đã tồn tại trong hệ thống',
            details: err.constraint ? { constraint: err.constraint } : undefined,
          },
        });
      }
      if (err.code === '23503') {
        return reply.code(400).send({
          error: {
            code: 'INVALID_REFERENCE',
            message: 'Dữ liệu tham chiếu không tồn tại hoặc đang được sử dụng',
          },
        });
      }
      if (err.code === '23514') {
        return reply.code(400).send({
          error: {
            code: 'CONSTRAINT_VIOLATION',
            message: 'Dữ liệu vi phạm ràng buộc nghiệp vụ',
            details: err.constraint ? { constraint: err.constraint } : undefined,
          },
        });
      }
      if (err.code === '22P02') {
        return reply.code(400).send({
          error: {
            code: 'INVALID_IDENTIFIER',
            message: 'Định dạng mã định danh (UUID) không hợp lệ',
          },
        });
      }
      if (err.code === '42501') {
        return reply.code(403).send({
          error: {
            code: 'FORBIDDEN',
            message: 'Bạn không có quyền truy cập hoặc thay đổi dữ liệu này',
          },
        });
      }
    }

    request.log.error({ err }, 'Unhandled server error');
    return reply.code(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
      },
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Không tìm thấy endpoint yêu cầu',
      },
    });
  });
}
