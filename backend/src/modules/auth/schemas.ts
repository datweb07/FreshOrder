import { z } from 'zod';

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .max(50, 'Tên đăng nhập tối đa 50 ký tự')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Tên đăng nhập chỉ gồm chữ, số và ký tự _ . -'),
  email: z.string().trim().email('Email không đúng định dạng').max(255),
  password: z
    .string()
    .min(8, 'Mật khẩu tối thiểu 8 ký tự')
    .max(100, 'Mật khẩu tối đa 100 ký tự'),
  full_name: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự').max(150),
  phone: z
    .string()
    .trim()
    .min(9, 'Số điện thoại tối thiểu 9 chữ số')
    .max(20, 'Số điện thoại tối đa 20 ký tự'),
  restaurant_name: z.string().trim().min(2, 'Tên nhà hàng tối thiểu 2 ký tự').max(200),
  address: z.string().trim().min(5, 'Địa chỉ giao hàng tối thiểu 5 ký tự').max(500),
  tax_code: z.string().trim().max(30).optional().nullable(),
  contact_name: z.string().trim().min(2).max(150).optional(),
});

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    username: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  })
  .transform((val) => ({
    identifier: (val.identifier ?? val.username ?? val.email ?? '').trim(),
    password: val.password,
  }))
  .refine((val) => val.identifier.length > 0, {
    message: 'Vui lòng nhập tên đăng nhập hoặc email',
    path: ['identifier'],
  });

export const refreshSchema = z.object({
  refresh_token: z.string().min(10, 'Thiếu refresh token'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
