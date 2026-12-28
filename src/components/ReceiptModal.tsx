import { useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, Receipt, X } from 'lucide-react';
import type { Product, SaleRecord } from '../types';
import {
  buildProductUnitMap,
  buildReceiptText,
  buildWhatsAppUrl,
} from '../utils/export';
import { formatDateTime, formatNGN, formatStockDisplay } from '../utils/format';

interface ReceiptModalProps {
  sale: SaleRecord;
  products: Product[];
  onClose: () => void;
  title?: string;
  badgeText?: string;
}

export function ReceiptModal({
  sale,
  products,
  onClose,
  title = 'Sale Receipt',
  badgeText,
}: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);

  const productUnitMap = useMemo(() => buildProductUnitMap(products), [products]);
  const receiptText = useMemo(
    () => buildReceiptText(sale, productUnitMap),
    [sale, productUnitMap]
  );
  const whatsappUrl = useMemo(() => buildWhatsAppUrl(receiptText), [receiptText]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers / non-HTTPS contexts
      const textarea = document.createElement('textarea');
      textarea.value = receiptText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <Receipt className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#111315]">{title}</h3>
              {badgeText && (
                <p className="text-[11px] font-semibold text-emerald-700">
                  {badgeText}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close receipt"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F9FAFB] p-5">
            <div className="text-center">
              <div className="text-base font-extrabold tracking-tight text-[#111315]">
                ZAIB
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Wholesale Provision Store
              </div>
            </div>

            <div className="mt-4 space-y-1 border-y border-dashed border-slate-200 py-3 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Receipt No</span>
                <span className="font-bold text-[#111315] tabular-nums">
                  {sale.receipt_no}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Date</span>
                <span className="font-medium text-slate-700">
                  {formatDateTime(sale.created_at)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Customer</span>
                <span className="font-bold text-[#111315] text-right">
                  {sale.retailer_name}
                </span>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {sale.items.map((item, idx) => {
                const unit = item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
                return (
                  <div
                    key={`${sale.id}-${idx}`}
                    className="flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#111315]">{item.product_name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatStockDisplay(item.cartons, 1, true, unit)} ×{' '}
                        {formatNGN(item.carton_price)}
                      </div>
                    </div>
                    <span className="shrink-0 font-bold text-[#111315] tabular-nums">
                      {formatNGN(item.line_total)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-dashed border-slate-300 pt-3 text-xs tabular-nums">
              <div className="flex justify-between text-sm font-extrabold text-[#111315]">
                <span>Grand Total</span>
                <span>{formatNGN(sale.grand_total)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>
                  Payment ({sale.payment_method}
                  {sale.deposit_channel ? ` • ${sale.deposit_channel}` : ''})
                </span>
                <span className="font-bold text-slate-900">
                  {formatNGN(sale.amount_paid)}
                </span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-slate-600">Balance Due</span>
                <span
                  className={
                    sale.balance_due > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }
                >
                  {sale.balance_due > 0 ? formatNGN(sale.balance_due) : 'Paid in Full'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Share & Copy Actions */}
        <div className="border-t border-slate-100 bg-white px-6 py-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold transition ${
                copied
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy Receipt</span>
                </>
              )}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#16A34A] px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#15803D]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Share via WhatsApp</span>
            </a>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-2.5 w-full rounded-2xl bg-[#111315] py-2.5 text-xs font-bold text-white transition hover:bg-zinc-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
