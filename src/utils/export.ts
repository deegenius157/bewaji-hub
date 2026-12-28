import type { DebtPaymentRecord, Product, ProductUnit, SaleRecord } from '../types';
import { formatDateTime, formatNGN, formatStockDisplay, getUnitShortLabel } from './format';

export type DateRangePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

export function sortByNewest<T extends { created_at: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDateInRange(
  iso: string,
  preset: DateRangePreset,
  customFrom: string,
  customTo: string
): boolean {
  if (preset === 'all') return true;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return false;

  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  const now = new Date();

  if (preset === 'today') {
    return target >= startOfDay(now) && target <= endOfDay(now);
  }
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return target >= startOfDay(start) && target <= endOfDay(now);
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return target >= startOfDay(start) && target <= endOfDay(now);
  }

  // custom date / range
  if (customFrom) {
    const [y, m, d] = customFrom.split('-').map(Number);
    const fromDate = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
    if (target < fromDate) return false;
  }
  if (customTo) {
    const [y, m, d] = customTo.split('-').map(Number);
    const toDate = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
    if (target > toDate) return false;
  }
  return true;
}

function escapeCSV(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCSVDownload(filename: string, rows: Array<Array<string | number>>) {
  const csvContent = rows.map((row) => row.map(escapeCSV).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildProductUnitMap(products: Product[]): Map<string, ProductUnit> {
  return new Map(products.map((p) => [p.id, p.unit ?? 'carton']));
}

export function exportSalesCSV(
  sales: SaleRecord[],
  productUnitMap: Map<string, ProductUnit>,
  filename = `zaib-sales-${getTodayDateInput()}.csv`
) {
  const header = [
    'Receipt No',
    'Date',
    'Customer',
    'Items',
    'Payment Method',
    'Grand Total (NGN)',
    'Amount Paid (NGN)',
    'Balance Due (NGN)',
  ];

  const rows = sortByNewest(sales).map((s) => {
    const itemsSummary = s.items
      .map((item) => {
        const unit = item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
        return `${item.product_name} (${formatStockDisplay(item.cartons, 1, true, unit)})`;
      })
      .join('; ');

    return [
      s.receipt_no,
      formatDateTime(s.created_at),
      s.retailer_name,
      itemsSummary,
      s.payment_method,
      s.grand_total,
      s.amount_paid,
      s.balance_due,
    ];
  });

  triggerCSVDownload(filename, [header, ...rows]);
}

export function exportLedgerCSV(
  retailerName: string,
  sales: SaleRecord[],
  payments: DebtPaymentRecord[],
  productUnitMap: Map<string, ProductUnit>
) {
  const slug = retailerName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const header = [
    'Type',
    'Reference',
    'Date',
    'Details',
    'Payment Method',
    'Total / Amount (NGN)',
    'Paid (NGN)',
    'Balance Due (NGN)',
  ];

  const combined: Array<{ created_at: string; row: Array<string | number> }> = [
    ...sales.map((s) => ({
      created_at: s.created_at,
      row: [
        'Sale',
        s.receipt_no,
        formatDateTime(s.created_at),
        s.items
          .map((item) => {
            const unit = item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
            return `${item.product_name} (${formatStockDisplay(item.cartons, 1, true, unit)})`;
          })
          .join('; '),
        s.payment_method,
        s.grand_total,
        s.amount_paid,
        s.balance_due,
      ],
    })),
    ...payments.map((dp) => ({
      created_at: dp.created_at,
      row: [
        'Repayment',
        dp.id,
        formatDateTime(dp.created_at),
        dp.note ? `Debt repayment - ${dp.note}` : 'Debt repayment',
        dp.payment_method,
        dp.amount,
        dp.amount,
        0,
      ],
    })),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  triggerCSVDownload(`zaib-ledger-${slug || 'retailer'}-${getTodayDateInput()}.csv`, [
    header,
    ...combined.map((c) => c.row),
  ]);
}

export function buildReceiptText(
  sale: SaleRecord,
  productUnitMap: Map<string, ProductUnit>
): string {
  const lines = [
    '*ZAIB — Wholesale Provision Store*',
    `Receipt: ${sale.receipt_no}`,
    `Date: ${formatDateTime(sale.created_at)}`,
    `Customer: ${sale.retailer_name}`,
    '------------------------------',
    ...sale.items.map((item) => {
      const unit = item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
      const shortUnit = getUnitShortLabel(unit);
      return `• ${item.product_name}: ${item.cartons} ${shortUnit} x ${formatNGN(
        item.carton_price
      )} = ${formatNGN(item.line_total)}`;
    }),
    '------------------------------',
    `*Grand Total: ${formatNGN(sale.grand_total)}*`,
    `Payment Method: ${sale.payment_method}${
      sale.deposit_channel ? ` (${sale.deposit_channel} deposit)` : ''
    }`,
    `Amount Paid: ${formatNGN(sale.amount_paid)}`,
    sale.balance_due > 0
      ? `*Balance Due: ${formatNGN(sale.balance_due)}*`
      : 'Status: Paid in Full',
    '',
    'Thank you for shopping with Zaib!',
  ];
  return lines.join('\n');
}

export function buildWhatsAppUrl(receiptText: string): string {
  return `https://wa.me/?text=${encodeURIComponent(receiptText)}`;
}
