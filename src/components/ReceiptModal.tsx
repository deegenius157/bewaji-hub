import { useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Receipt,
  Share2,
  X,
} from 'lucide-react';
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
  const receiptRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<'png' | 'pdf' | 'share' | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const productUnitMap = useMemo(() => buildProductUnitMap(products), [products]);
  const receiptText = useMemo(
    () => buildReceiptText(sale, productUnitMap),
    [sale, productUnitMap]
  );
  const whatsappUrl = useMemo(() => buildWhatsAppUrl(receiptText), [receiptText]);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => {
      setActionNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const captureReceiptCanvas = async (): Promise<HTMLCanvasElement> => {
    if (!receiptRef.current) {
      throw new Error('Receipt element not ready');
    }
    return html2canvas(receiptRef.current, {
      scale: 2,
      backgroundColor: '#FFFFFF',
      useCORS: true,
      logging: false,
    });
  };

  const triggerDownload = (href: string, filename: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSavePng = async () => {
    setBusyAction('png');
    try {
      const canvas = await captureReceiptCanvas();
      const dataUrl = canvas.toDataURL('image/png');
      triggerDownload(dataUrl, `zaib-receipt-${sale.receipt_no}.png`);
      showNotice('Receipt saved as PNG image.');
    } catch {
      showNotice('Could not generate PNG image.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePdf = async () => {
    setBusyAction('pdf');
    try {
      const canvas = await captureReceiptCanvas();
      const imgData = canvas.toDataURL('image/png');
      const imgWidthMm = 100;
      const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [imgWidthMm + 16, imgHeightMm + 16],
      });
      pdf.addImage(imgData, 'PNG', 8, 8, imgWidthMm, imgHeightMm);
      pdf.save(`zaib-receipt-${sale.receipt_no}.pdf`);
      showNotice('Receipt saved as PDF.');
    } catch {
      showNotice('Could not generate PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareReceipt = async () => {
    setBusyAction('share');
    try {
      const canvas = await captureReceiptCanvas();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );

      if (blob) {
        const file = new File([blob], `zaib-receipt-${sale.receipt_no}.png`, {
          type: 'image/png',
        });

        if (
          typeof navigator !== 'undefined' &&
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            files: [file],
            title: `Zaib Receipt ${sale.receipt_no}`,
            text: `Receipt ${sale.receipt_no} — ${sale.retailer_name} (${formatNGN(
              sale.grand_total
            )})`,
          });
          return;
        }
      }

      // Graceful fallback for desktop browsers without Web Share file support:
      // download the PNG and open WhatsApp text link
      const dataUrl = canvas.toDataURL('image/png');
      triggerDownload(dataUrl, `zaib-receipt-${sale.receipt_no}.png`);
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
      showNotice('PNG downloaded & WhatsApp text opened.');
    } catch (err) {
      // Ignore user-cancelled share sheet
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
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
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Modal Header */}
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

        {/* Dedicated Receipt Card Container Ref (uses explicit hex colors for html2canvas compatibility) */}
        <div className="flex-1 overflow-y-auto bg-[#F4F5F7] p-5">
          <div
            ref={receiptRef}
            className="mx-auto w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 text-[#111315] shadow-xs"
          >
            {/* Store Branding */}
            <div className="border-b border-dashed border-[#CBD5E1] pb-4 text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#111315] text-base font-extrabold text-[#FFFFFF]">
                Z
              </div>
              <div className="text-sm font-extrabold tracking-tight text-[#111315]">
                Zaib — Wholesale Provision Store
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-[#64748B]">
                Official Sales Receipt
              </div>
            </div>

            {/* Receipt Meta */}
            <div className="mt-4 space-y-1.5 border-b border-dashed border-[#CBD5E1] pb-4 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B]">Receipt ID</span>
                <span className="font-extrabold text-[#111315] tabular-nums">
                  {sale.receipt_no}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B]">Date</span>
                <span className="font-semibold text-[#334155]">
                  {formatDateTime(sale.created_at)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B]">Customer</span>
                <span className="text-right font-bold text-[#111315]">
                  {sale.retailer_name}
                </span>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="mt-4">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="pb-2 pr-2">Item</th>
                    <th className="pb-2 px-2 text-right">Qty</th>
                    <th className="pb-2 px-2 text-right">Price</th>
                    <th className="pb-2 pl-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {sale.items.map((item, idx) => {
                    const unit =
                      item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
                    return (
                      <tr key={`${sale.id}-${idx}`}>
                        <td className="py-2 pr-2 font-semibold text-[#111315]">
                          {item.product_name}
                        </td>
                        <td className="py-2 px-2 text-right font-medium text-[#475569] tabular-nums whitespace-nowrap">
                          {formatStockDisplay(item.cartons, 1, true, unit)}
                        </td>
                        <td className="py-2 px-2 text-right font-medium text-[#475569] tabular-nums whitespace-nowrap">
                          {formatNGN(item.carton_price)}
                        </td>
                        <td className="py-2 pl-2 text-right font-bold text-[#111315] tabular-nums whitespace-nowrap">
                          {formatNGN(item.line_total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals & Payment Status */}
            <div className="mt-4 space-y-1.5 border-t border-dashed border-[#CBD5E1] pt-4 text-xs tabular-nums">
              <div className="flex justify-between text-sm font-extrabold text-[#111315]">
                <span>Grand Total</span>
                <span>{formatNGN(sale.grand_total)}</span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Payment Method</span>
                <span className="font-semibold text-[#111315]">
                  {sale.payment_method}
                  {sale.deposit_channel ? ` (${sale.deposit_channel})` : ''}
                </span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Amount Paid</span>
                <span className="font-bold text-[#111315]">
                  {formatNGN(sale.amount_paid)}
                </span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-[#475569]">Status</span>
                <span
                  style={{
                    color: sale.balance_due > 0 ? '#E11D48' : '#047857',
                  }}
                >
                  {sale.balance_due > 0
                    ? `Balance Due: ${formatNGN(sale.balance_due)}`
                    : 'Paid in Full'}
                </span>
              </div>
            </div>

            {/* Receipt Footer */}
            <div className="mt-5 border-t border-dashed border-[#CBD5E1] pt-3 text-center text-[11px] font-semibold text-[#64748B]">
              Thank you for shopping with Zaib!
            </div>
          </div>
        </div>

        {/* Actions Footer */}
        <div className="border-t border-slate-100 bg-white px-6 py-4">
          {actionNotice && (
            <div className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-center text-[11px] font-semibold text-emerald-700">
              {actionNotice}
            </div>
          )}

          {/* Primary Share Button */}
          <button
            type="button"
            onClick={handleShareReceipt}
            disabled={busyAction !== null}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#15803D] disabled:opacity-60"
          >
            {busyAction === 'share' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
            <span>Share Receipt</span>
          </button>

          {/* Download PNG & PDF Buttons */}
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleSavePng}
              disabled={busyAction !== null}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {busyAction === 'png' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Save as Image (PNG)</span>
            </button>

            <button
              type="button"
              onClick={handleSavePdf}
              disabled={busyAction !== null}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {busyAction === 'pdf' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              <span>Save as PDF</span>
            </button>
          </div>

          {/* Secondary Row: Copy Text + Done */}
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                copied
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Text</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl bg-[#111315] py-2.5 text-xs font-bold text-white transition hover:bg-zinc-800"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
