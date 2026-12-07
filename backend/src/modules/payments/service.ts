import type { Pool } from 'pg';
import { getEnv } from '../../config/env';
import { withSystemTx, withUserTx, type TxUserContext } from '../../db/tx';
import { buildVietQrUrl, extractOrderCodeFromTransferText } from '../../utils/calculations';
import { ConflictError, NotFoundError, UnauthorizedError } from '../../utils/errors';
import { timingSafeEqualString } from '../../utils/password';
import * as paymentsRepo from './repository';
import type { MarkPaidBody, SepayWebhookInput } from './schemas';

export function verifySepayAuthorizationHeader(authHeader: string | undefined): void {
  const env = getEnv();
  if (!authHeader) {
    throw new UnauthorizedError('Thiếu header Authorization: Apikey', 'INVALID_WEBHOOK_AUTH');
  }
  const match = authHeader.trim().match(/^Apikey\s+(.+)$/i);
  const incomingKey = match?.[1]?.trim();
  if (!incomingKey || !timingSafeEqualString(incomingKey, env.SEPAY_API_KEY)) {
    throw new UnauthorizedError('SePay API Key không hợp lệ', 'INVALID_WEBHOOK_AUTH');
  }
}

export async function getOrderPaymentInfo(
  user: TxUserContext,
  orderId: string,
  pool?: Pool,
) {
  const env = getEnv();

  return withUserTx(
    user,
    async (client) => {
      const order = await paymentsRepo.findOrderForPayment(client, orderId, false);
      if (!order) {
        throw new NotFoundError('Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }

      const payments = await paymentsRepo.listPaymentsByOrderId(client, order.id);
      const paidAmount = payments
        .filter((p) => p.status === 'paid')
        .reduce((acc, p) => acc + p.amount, 0);
      const remainingAmount = Math.max(0, order.total_amount - paidAmount);
      const qrAmount = remainingAmount > 0 ? remainingAmount : order.total_amount;

      const { qrUrl, addInfo } = buildVietQrUrl({
        bankId: env.BANK_ID,
        accountNo: env.ACCOUNT_NO,
        accountName: env.ACCOUNT_NAME,
        amount: qrAmount,
        orderCode: order.order_code,
      });

      return {
        order_id: order.id,
        order_code: order.order_code,
        order_status: order.status,
        payment_method: order.payment_method,
        payment_status: order.payment_status,
        total_amount: order.total_amount,
        paid_amount: paidAmount,
        remaining_amount: remainingAmount,
        vietqr: {
          bank_id: env.BANK_ID,
          account_no: env.ACCOUNT_NO,
          account_name: env.ACCOUNT_NAME,
          amount: qrAmount,
          add_info: addInfo,
          qr_url: qrUrl,
        },
        payments,
      };
    },
    pool,
  );
}

/**
 * FR-06: SePay Webhook handler (strictly idempotent via sepay_transaction_id UNIQUE).
 * Always returns { success: true, ... } with HTTP 200 for accepted/duplicate/ignored events.
 */
export async function handleSepayWebhook(
  payload: SepayWebhookInput,
  pool?: Pool,
): Promise<{
  success: true;
  duplicate?: boolean;
  ignored?: boolean;
  reason?: string;
  order_code?: string;
  payment_status?: 'paid' | 'unpaid';
}> {
  if (!payload.id) {
    return { success: true, ignored: true, reason: 'missing_transaction_id' };
  }

  if (payload.transferType.toLowerCase() !== 'in') {
    return { success: true, ignored: true, reason: 'not_incoming_transfer' };
  }

  if (payload.transferAmount <= 0) {
    return { success: true, ignored: true, reason: 'zero_transfer_amount' };
  }

  try {
    return await withSystemTx(
      'system_webhook',
      async (client) => {
        // 1. Idempotency check
        const existing = await paymentsRepo.findPaymentBySepayTransactionId(client, payload.id);
        if (existing) {
          return { success: true as const, duplicate: true };
        }

        // 2. Parse order code (supports FO1005 and FO-1005)
        const orderCode = extractOrderCodeFromTransferText(
          payload.code,
          payload.content,
          payload.description,
        );
        if (!orderCode) {
          return { success: true as const, ignored: true, reason: 'order_code_not_found_in_content' };
        }

        // 3. Lock order row
        const order = await paymentsRepo.findOrderByCodeForUpdate(client, orderCode);
        if (!order) {
          return { success: true as const, ignored: true, reason: 'order_not_found' };
        }
        if (order.status === 'cancelled') {
          return {
            success: true as const,
            ignored: true,
            reason: 'order_cancelled',
            order_code: order.order_code,
          };
        }

        // 4. Record SePay payment with raw payload for audit
        await paymentsRepo.insertPaidPayment(client, {
          orderId: order.id,
          method: 'vietqr',
          amount: Math.round(payload.transferAmount),
          sepayTransactionId: payload.id,
          note: `SePay ${payload.gateway ?? 'VietQR'} - ${payload.content ?? order.order_code}`,
          rawPayload: payload,
        });

        // 5. Recompute cumulative paid total and mark order paid when >= total_amount
        const totalPaid = await paymentsRepo.sumPaidAmountForOrder(client, order.id);
        const isFullyPaid = totalPaid >= order.total_amount;
        if (isFullyPaid) {
          await paymentsRepo.markOrderPaymentStatusPaid(client, order.id);
        }

        return {
          success: true as const,
          order_code: order.order_code,
          payment_status: isFullyPaid ? ('paid' as const) : ('unpaid' as const),
        };
      },
      pool,
    );
  } catch (err) {
    // Handle concurrent duplicate webhook hitting UNIQUE constraint on sepay_transaction_id
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === '23505'
    ) {
      return { success: true, duplicate: true };
    }
    throw err;
  }
}

/**
 * FR-06: Supplier admin confirms COD cash collection or manual VietQR transfer.
 */
export async function markOrderPaidByAdmin(
  admin: TxUserContext,
  orderId: string,
  body: MarkPaidBody,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const order = await paymentsRepo.findOrderForPayment(client, orderId, true);
      if (!order) {
        throw new NotFoundError('Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (order.status === 'cancelled') {
        throw new ConflictError('ORDER_CANCELLED', 'Không thể xác nhận thanh toán cho đơn đã hủy');
      }
      if (order.payment_status === 'paid') {
        const payments = await paymentsRepo.listPaymentsByOrderId(client, order.id);
        return {
          order_id: order.id,
          order_code: order.order_code,
          payment_status: 'paid' as const,
          already_paid: true,
          payments,
        };
      }

      const alreadyPaid = await paymentsRepo.sumPaidAmountForOrder(client, order.id);
      const remaining = Math.max(0, order.total_amount - alreadyPaid);

      const method =
        body.method ??
        (order.payment_method === 'debt' ? 'bank_transfer' : order.payment_method);

      if (remaining > 0) {
        await paymentsRepo.insertPaidPayment(client, {
          orderId: order.id,
          method,
          amount: remaining,
          note:
            body.note ??
            `Admin xác nhận thu tiền (${method.toUpperCase()}) cho đơn ${order.order_code}`,
        });
      }

      await paymentsRepo.markOrderPaymentStatusPaid(client, order.id);
      const payments = await paymentsRepo.listPaymentsByOrderId(client, order.id);

      return {
        order_id: order.id,
        order_code: order.order_code,
        payment_status: 'paid' as const,
        already_paid: false,
        paid_amount: order.total_amount,
        payments,
      };
    },
    pool,
  );
}
