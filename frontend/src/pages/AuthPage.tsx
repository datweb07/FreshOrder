import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Loader2, LogIn, UserPlus } from 'lucide-react';
import { authApi } from '../api/auth.api';
import { ApiClientError } from '../lib/api-client';
import { useAuthStore } from '../stores/auth-store';
import { useToastStore } from '../stores/toast-store';

const loginFormSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập hoặc email'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

const registerFormSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Chỉ gồm chữ, số và _ . -'),
  email: z.string().trim().email('Email không đúng định dạng'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
  full_name: z.string().trim().min(2, 'Vui lòng nhập họ tên người liên hệ'),
  phone: z.string().trim().min(9, 'Số điện thoại tối thiểu 9 chữ số'),
  restaurant_name: z.string().trim().min(2, 'Vui lòng nhập tên nhà hàng / bếp ăn'),
  address: z.string().trim().min(5, 'Vui lòng nhập địa chỉ giao hàng chi tiết'),
  tax_code: z.string().trim().optional(),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;
type RegisterFormValues = z.infer<typeof registerFormSchema>;

export function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [serverError, setServerError] = useState<string | null>(null);

  const setAuth = useAuthStore((s) => s.setAuth);
  const pushToast = useToastStore((s) => s.push);

  const fromState = (location.state as { from?: string } | null)?.from;

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      username: '',
      email: '',
      password: '',
      full_name: '',
      phone: '',
      restaurant_name: '',
      address: '',
      tax_code: '',
    },
  });

  const onLoginSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const res = await authApi.login(values);
      setAuth(res);
      pushToast({
        variant: 'success',
        title: `Chào mừng ${res.restaurant?.name ?? res.user.full_name}`,
        description:
          res.user.role === 'supplier_admin'
            ? 'Đã đăng nhập vào phân hệ Quản trị Nhà cung cấp.'
            : 'Bạn đã sẵn sàng đặt hàng thực phẩm sạch.',
      });

      if (res.user.role === 'supplier_admin') {
        navigate('/admin', { replace: true });
      } else {
        const target = fromState && !fromState.startsWith('/admin') ? fromState : '/products';
        navigate(target, { replace: true });
      }
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Đăng nhập thất bại, vui lòng thử lại.',
      );
    }
  };

  const onRegisterSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const res = await authApi.register({
        ...values,
        tax_code: values.tax_code || undefined,
      });
      setAuth(res);
      pushToast({
        variant: 'success',
        title: 'Đăng ký tài khoản nhà hàng thành công!',
        description: 'Bạn có thể duyệt danh mục giá sỉ và đặt hàng ngay.',
      });
      navigate('/products', { replace: true });
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Đăng ký thất bại, vui lòng kiểm tra lại.',
      );
    }
  };

  const fillDemo = (identifier: string, password: string) => {
    setTab('login');
    setServerError(null);
    loginForm.setValue('identifier', identifier);
    loginForm.setValue('password', password);
  };

  const inputClass =
    'mt-1.5 block w-full min-h-[44px] rounded-xl border border-line bg-white px-3.5 text-sm text-ink placeholder:text-ink-secondary/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <Link to="/" className="text-xl font-bold tracking-tight">
            <span className="text-primary">Fresh</span>
            <span className="text-fresh-green">Order</span>
          </Link>
        </div>

        <div className="rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8">
          <h1 className="text-center text-2xl font-bold text-ink">
            {tab === 'login' ? 'Đăng nhập B2B Portal' : 'Đăng ký tài khoản Nhà hàng'}
          </h1>
          <p className="mt-1.5 text-center text-sm text-ink-secondary">
            {tab === 'login'
              ? 'Dành cho nhà hàng đối tác và quản trị viên FreshOrder Depot'
              : 'Mở tài khoản miễn phí, xem tồn kho thực & đặt hàng giá sỉ'}
          </p>

          {/* Tabs */}
          <div className="mt-6 grid grid-cols-2 rounded-full border border-line bg-gray-50 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setServerError(null);
              }}
              className={`min-h-[40px] rounded-full text-sm font-medium transition-colors ${
                tab === 'login' ? 'bg-white text-primary shadow-sm' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setServerError(null);
              }}
              className={`min-h-[40px] rounded-full text-sm font-medium transition-colors ${
                tab === 'register'
                  ? 'bg-white text-primary shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Đăng ký mới
            </button>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {serverError}
            </div>
          )}

          {tab === 'login' ? (
            <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-identifier" className="block text-sm font-medium text-ink">
                  Tên đăng nhập hoặc Email
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="nhahang_dalat hoặc dalat@freshorder.vn"
                  className={inputClass}
                  {...loginForm.register('identifier')}
                />
                {loginForm.formState.errors.identifier && (
                  <p className="mt-1 text-xs text-danger">
                    {loginForm.formState.errors.identifier.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-ink">
                  Mật khẩu
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  className={inputClass}
                  {...loginForm.register('password')}
                />
                {loginForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-danger">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loginForm.formState.isSubmitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
              >
                {loginForm.formState.isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                )}
                Đăng nhập
              </button>

              {/* Demo Quick-fill Helper */}
              <div className="mt-5 rounded-2xl border border-line/80 bg-gray-50/70 p-3.5">
                <p className="text-xs font-medium text-ink-secondary">
                  Điền nhanh tài khoản demo (UAT):
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemo('nhahang_dalat', 'Fresh@2026')}
                    className="rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                  >
                    Nhà hàng A (nhahang_dalat)
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo('nhahang_b', 'Fresh@2026')}
                    className="rounded-full border border-orange-300 bg-white px-3 py-1 text-xs font-medium text-orange-800 hover:bg-orange-50"
                  >
                    Nhà hàng B (công nợ 7 ngày)
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo('admin_ncc', 'Admin@2026')}
                    className="rounded-full border border-blue-300 bg-white px-3 py-1 text-xs font-medium text-primary hover:bg-blue-50"
                  >
                    Admin NCC (admin_ncc)
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="mt-6 space-y-3.5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-username" className="block text-sm font-medium text-ink">
                    Tên đăng nhập *
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    placeholder="nhahang_xanh"
                    className={inputClass}
                    {...registerForm.register('username')}
                  />
                  {registerForm.formState.errors.username && (
                    <p className="mt-1 text-xs text-danger">
                      {registerForm.formState.errors.username.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-phone" className="block text-sm font-medium text-ink">
                    Số điện thoại *
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    placeholder="0909123456"
                    className={inputClass}
                    {...registerForm.register('phone')}
                  />
                  {registerForm.formState.errors.phone && (
                    <p className="mt-1 text-xs text-danger">
                      {registerForm.formState.errors.phone.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium text-ink">
                  Email *
                </label>
                <input
                  id="reg-email"
                  type="email"
                  placeholder="bep@nhahang.vn"
                  className={inputClass}
                  {...registerForm.register('email')}
                />
                {registerForm.formState.errors.email && (
                  <p className="mt-1 text-xs text-danger">
                    {registerForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium text-ink">
                  Mật khẩu * (tối thiểu 8 ký tự)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  placeholder="••••••••"
                  className={inputClass}
                  {...registerForm.register('password')}
                />
                {registerForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-danger">
                    {registerForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reg-fullname" className="block text-sm font-medium text-ink">
                  Người đại diện / Bếp trưởng *
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  placeholder="Nguyễn Văn An"
                  className={inputClass}
                  {...registerForm.register('full_name')}
                />
                {registerForm.formState.errors.full_name && (
                  <p className="mt-1 text-xs text-danger">
                    {registerForm.formState.errors.full_name.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reg-restaurant" className="block text-sm font-medium text-ink">
                  Tên Nhà hàng / Bếp ăn *
                </label>
                <input
                  id="reg-restaurant"
                  type="text"
                  placeholder="Nhà hàng Phố Xanh Quận 1"
                  className={inputClass}
                  {...registerForm.register('restaurant_name')}
                />
                {registerForm.formState.errors.restaurant_name && (
                  <p className="mt-1 text-xs text-danger">
                    {registerForm.formState.errors.restaurant_name.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reg-address" className="block text-sm font-medium text-ink">
                  Địa chỉ giao hàng *
                </label>
                <input
                  id="reg-address"
                  type="text"
                  placeholder="123 Hai Bà Trưng, Quận 1, TP.HCM"
                  className={inputClass}
                  {...registerForm.register('address')}
                />
                {registerForm.formState.errors.address && (
                  <p className="mt-1 text-xs text-danger">
                    {registerForm.formState.errors.address.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reg-tax" className="block text-sm font-medium text-ink">
                  Mã số thuế (không bắt buộc)
                </label>
                <input
                  id="reg-tax"
                  type="text"
                  placeholder="0316xxxxxx"
                  className={inputClass}
                  {...registerForm.register('tax_code')}
                />
              </div>

              <button
                type="submit"
                disabled={registerForm.formState.isSubmitting}
                className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
              >
                {registerForm.formState.isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                )}
                Tạo tài khoản nhà hàng
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
