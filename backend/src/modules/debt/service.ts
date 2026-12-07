import type { Pool } from 'pg';
import { withUserTx, type TxUserContext } from '../../db/tx';
import { escapeCsvCell } from '../../utils/calculations';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors';
import * as paymentsRepo from '../payments/repository';
import * as debtRepo from './repository';
import type { AdminDebtListQuery, RecordDebtPaymentInput } from './schemas';

interface DebtCycleGroup {
  cycle_label: string;
  cycle_start_date: string;
  cycle_end_date: string;
  order_count: number;
  total_billed: number;
  total_paid: number;
  total_remaining: number;
  orders: debtRepo.DebtOrderDto[];
}

function groupDebtOrdersBySevenDayCycle(orders: readonly debtRepo.DebtOrderDto[]): DebtCycleGroup[] {
  const map = new Map<string, DebtCycleGroup>();

  for (const order of orders) {
    if (order.status !== 'delivered') continue;
    const key = `${order.cycle_start_date}_${order.cycle_end_date}`;
    let group = map.get(key);
    if (!group) {
      group = {
        cycle_label: `${order.cycle_start_date} → ${order.cycle_end_date}`,
        cycle_start_date: order.cycle_start_date,
        cycle_end_date: order.cycle_end_date,
        order_count: 0,
        total_billed: 0,
        total_paid: 0,
        total_remaining: 0,
        orders: [],
      };
      map.set(key, group);
    }
    group.order_count += 1;
    group.total_billed += order.total_amount;
    group.total_paid += order.paid_amount;
    group.total_remaining += order.remaining_debt;
    group.orders.push(order);
  }

  return [...map.values()].sort((a, b) => (a.cycle_start_date < b.cycle_start_date ? 1 : -1));
}

export async function getMyDebt(user: TxUserContext, pool?: Pool) {
  return withUserTx(
    user,
    async (client) => {
      const summary = await debtRepo.findOwnDebtSummary(client);
      if (!summary) {
        throw new NotFoundError('Không tìm thấy hồ sơ công nợ nhà hàng');
      }
      const orders = await debtRepo.listDebtOrdersForRestaurant(client, summary.restaurant_id);
      const payments = await debtRepo.listDebtPaymentHistory(client, summary.restaurant_id);
      const cycles = groupDebtOrdersBySevenDayCycle(orders);

      return {
        summary,
        cycles,
        orders,
        payments,
      };
    },
    pool,
  );
}

export async function listAdminDebts(
  admin: TxUserContext,
  query: AdminDebtListQuery,
  pool?: Pool,
) {
  const rows = await withUserTx(
    admin,
    (client) => debtRepo.listDebtSummaries(client, query),
    pool,
  );

  const totals = rows.reduce(
    (acc, r) => ({
      total_receivable: acc.total_receivable + r.total_debt,
      total_overdue: acc.total_overdue + r.overdue_debt,
      total_current_week: acc.total_current_week + r.current_week_debt,
      total_in_progress: acc.total_in_progress + r.in_progress_debt,
    }),
    {
      total_receivable: 0,
      total_overdue: 0,
      total_current_week: 0,
      total_in_progress: 0,
    },
  );

  return {
    data: rows,
    totals,
  };
}

export async function getAdminRestaurantDebtDetail(
  admin: TxUserContext,
  restaurantId: string,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const summary = await debtRepo.findDebtSummaryByRestaurantId(client, restaurantId);
      if (!summary) {
        throw new NotFoundError('Không tìm thấy nhà hàng', 'RESTAURANT_NOT_FOUND');
      }

      const orders = await debtRepo.listDebtOrdersForRestaurant(client, restaurantId);
      const payments = await debtRepo.listDebtPaymentHistory(client, restaurantId);
      const cycles = groupDebtOrdersBySevenDayCycle(orders);

      return {
        summary,
        cycles,
        orders,
        payments,
      };
    },
    pool,
  );
}

/**
 * FR-10: Records debt settlement payment for a restaurant.
 * Supports paying a specific delivered debt order or FIFO allocation across oldest unpaid orders.
 */
export async function recordRestaurantDebtPayment(
  admin: TxUserContext,
  restaurantId: string,
  input: RecordDebtPaymentInput,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const existingSummary = await debtRepo.findDebtSummaryByRestaurantId(client, restaurantId);
      if (!existingSummary) {
        throw new NotFoundError('Không tìm thấy nhà hàng', 'RESTAURANT_NOT_FOUND');
      }

      const unpaidOrders = await debtRepo.lockUnpaidDeliveredDebtOrdersFifo(
        client,
        restaurantId,
        input.order_id,
      );

      if (unpaidOrders.length === 0) {
        throw new ConflictError(
          'NO_UNPAID_DEBT_ORDERS',
          input.order_id
            ? 'Đơn hàng này không có dư nợ chưa thanh toán hoặc chưa ở trạng thái Đã giao'
            : 'Nhà hàng hiện không có đơn công nợ đã giao nào cần thanh toán',
        );
      }

      const totalRemaining = unpaidOrders.reduce(
        (sum, o) => sum + Math.max(0, o.total_amount - o.paid_amount),
        0,
      );

      if (input.amount > totalRemaining) {
        throw new ValidationError(
          `Số tiền thanh toán (${input.amount.toLocaleString('vi-VN')} ₫) vượt quá dư nợ hiện tại (${totalRemaining.toLocaleString('vi-VN')} ₫).`,
          { max_payable_amount: totalRemaining },
        );
      }

      let remainingToAllocate = input.amount;
      const allocations: Array<{
        order_id: string;
        order_code: string;
        allocated_amount: number;
        order_fully_paid: boolean;
      }> = [];

      for (const order of unpaidOrders) {
        if (remainingToAllocate <= 0) break;

        const orderRemaining = order.total_amount - order.paid_amount;
        const payNow = Math.min(remainingToAllocate, orderRemaining);

        await paymentsRepo.insertPaidPayment(client, {
          orderId: order.id,
          method: input.method,
          amount: payNow,
          note:
            input.note ??
            `Đối soát thu công nợ (${input.method.toUpperCase()}) cho đơn ${order.order_code}`,
        });

        const fullyPaid = payNow >= orderRemaining;
        if (fullyPaid) {
          await paymentsRepo.markOrderPaymentStatusPaid(client, order.id);
        }

        allocations.push({
          order_id: order.id,
          order_code: order.order_code,
          allocated_amount: payNow,
          order_fully_paid: fullyPaid,
        });

        remainingToAllocate -= payNow;
      }

      const updatedSummary = await debtRepo.findDebtSummaryByRestaurantId(client, restaurantId);

      return {
        paid_amount: input.amount,
        method: input.method,
        allocations,
        summary: updatedSummary,
      };
    },
    pool,
  );
}

/**
 * FR-10: Export UTF-8 BOM CSV debt reconciliation sheet for Excel.
 */
export async function exportAdminDebtsCsv(admin: TxUserContext, pool?: Pool): Promise<string> {
  const rows = await withUserTx(
    admin,
    (client) => debtRepo.listDebtSummaries(client, { only_with_debt: false }),
    pool,
  );

  const headers = [
    'Mã nhà hàng',
    'Tên nhà hàng',
    'Người liên hệ',
    'Số điện thoại',
    'Hạn mức công nợ (VND)',
    'Chu kỳ nợ (ngày)',
    'Số đơn chưa thanh toán',
    'Tổng nợ đã giao (VND)',
    'Nợ tuần này 7 ngày (VND)',
    'Nợ quá hạn (VND)',
    'Đơn đang xử lý (VND)',
    'Hạn mức khả dụng (VND)',
    'Hạn thanh toán cũ nhất',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const r of rows) {
    lines.push(
      [
        r.restaurant_id,
        r.restaurant_name,
        r.contact_name,
        r.phone,
        r.credit_limit,
        r.debt_term_days,
        r.unpaid_delivered_orders_count,
        r.total_debt,
        r.current_week_debt,
        r.overdue_debt,
        r.in_progress_debt,
        r.available_credit,
        r.oldest_unpaid_due_date ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  // UTF-8 BOM ensures Microsoft Excel renders Vietnamese diacritics properly
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
