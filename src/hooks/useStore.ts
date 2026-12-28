import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSeedData } from '../data/seedData';
import type {
  DebtPaymentRecord,
  PaymentMethod,
  Product,
  RestockRecord,
  Retailer,
  SaleLineItem,
  SaleRecord,
  StoreState,
} from '../types';
import { WALK_IN_RETAILER_ID, WALK_IN_RETAILER_NAME } from '../types';
import { formatStockDisplay, getProductValuation, getStockStatus } from '../utils/format';
import { getTodayDateInput, sortByNewest } from '../utils/export';

const STORAGE_KEY = 'bewaji_hub_wholesale_v2';
const LEGACY_STORAGE_KEYS = ['provisionflow_ng_wholesale_demo_v1'];

function loadInitialState(): StoreState {
  try {
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(legacyKey);
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedData();
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    if (
      !Array.isArray(parsed.products) ||
      !Array.isArray(parsed.retailers) ||
      !Array.isArray(parsed.sales)
    ) {
      return createSeedData();
    }
    const normalizedSales = parsed.sales.map((s) => ({
      ...s,
      receipt_no: s.receipt_no.startsWith('BH-')
        ? `ZB-${s.receipt_no.slice(3)}`
        : s.receipt_no,
    }));

    return {
      products: parsed.products,
      retailers: parsed.retailers,
      sales: sortByNewest(normalizedSales),
      debtPayments: Array.isArray(parsed.debtPayments)
        ? sortByNewest(parsed.debtPayments)
        : [],
      restockLogs: Array.isArray(parsed.restockLogs)
        ? sortByNewest(parsed.restockLogs)
        : [],
    };
  } catch {
    return createSeedData();
  }
}

export interface RecordSaleInput {
  retailer_id: string;
  items: Array<{
    product_id: string;
    cartons: number;
    pieces: number;
  }>;
  payment_method: PaymentMethod;
  deposit_channel?: 'Cash' | 'Transfer';
  amount_paid: number;
}

export interface RecordSaleResult {
  ok: boolean;
  error?: string;
  sale?: SaleRecord;
}

export function useStore() {
  const [state, setState] = useState<StoreState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in demo mode
    }
  }, [state]);

  const addProduct = useCallback(
    (input: Omit<Product, 'id'>): Product => {
      const created: Product = {
        ...input,
        id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setState((prev) => ({
        ...prev,
        products: [created, ...prev.products],
      }));
      return created;
    },
    []
  );

  const updateProduct = useCallback(
    (id: string, updates: Partial<Omit<Product, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === id ? { ...p, ...updates } : p)),
      }));
    },
    []
  );

  const restockProduct = useCallback(
    (
      id: string,
      addUnits: number,
      meta?: { supplier_name?: string; amount_paid?: number; date?: string }
    ) => {
      const qty = Math.floor(addUnits);
      if (qty <= 0) return;

      setState((prev) => {
        const target = prev.products.find((p) => p.id === id);
        if (!target) return prev;

        const log: RestockRecord = {
          id: `rst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          product_id: target.id,
          product_name: target.name,
          unit: target.unit ?? 'carton',
          quantity_added: qty,
          supplier_name: meta?.supplier_name?.trim() || undefined,
          amount_paid:
            meta?.amount_paid !== undefined && meta.amount_paid >= 0
              ? Math.round(meta.amount_paid)
              : undefined,
          date: meta?.date?.trim() || getTodayDateInput(),
          created_at: new Date().toISOString(),
        };

        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === id
              ? { ...p, current_stock_pieces: p.current_stock_pieces + qty }
              : p
          ),
          restockLogs: [log, ...prev.restockLogs],
        };
      });
    },
    []
  );

  const addRetailer = useCallback(
    (input: { name: string; phone?: string; location?: string }): Retailer => {
      const created: Retailer = {
        id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: input.name.trim(),
        phone: input.phone?.trim() || undefined,
        location: input.location?.trim() || undefined,
        total_owed: 0,
        total_purchased: 0,
        orders_count: 0,
        created_at: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        retailers: [created, ...prev.retailers],
      }));
      return created;
    },
    []
  );

  const recordSale = useCallback(
    (input: RecordSaleInput): RecordSaleResult => {
      const isWalkIn = input.retailer_id === WALK_IN_RETAILER_ID;
      const retailer = isWalkIn
        ? null
        : state.retailers.find((r) => r.id === input.retailer_id);
      if (!isWalkIn && !retailer) {
        return { ok: false, error: 'Please select a retailer or Walk-in Customer.' };
      }
      if (!input.items.length) {
        return { ok: false, error: 'Add at least one product to record a sale.' };
      }

      // Aggregate requested pieces per product to catch duplicates and block negative stock
      const requestedByProduct = new Map<string, number>();
      const builtItems: SaleLineItem[] = [];

      for (const rawItem of input.items) {
        const product = state.products.find((p) => p.id === rawItem.product_id);
        if (!product) {
          return { ok: false, error: 'One of the selected products no longer exists.' };
        }
        const cartons = Math.max(0, Math.floor(rawItem.cartons));
        const pieces = Math.max(0, Math.floor(rawItem.pieces));
        const total_pieces = cartons * product.pieces_per_carton + pieces;
        if (total_pieces <= 0) {
          return {
            ok: false,
            error: `Enter a quantity for ${product.name}.`,
          };
        }
        const prevReq = requestedByProduct.get(product.id) ?? 0;
        const cumulative = prevReq + total_pieces;
        if (cumulative > product.current_stock_pieces) {
          return {
            ok: false,
            error: `Insufficient stock for ${product.name}. Available: ${formatStockDisplay(
              product.current_stock_pieces,
              product.pieces_per_carton,
              false,
              product.unit
            )}.`,
          };
        }
        requestedByProduct.set(product.id, cumulative);

        const line_total = cartons * product.carton_price + pieces * product.piece_price;
        builtItems.push({
          product_id: product.id,
          product_name: product.name,
          unit: product.unit ?? 'carton',
          pieces_per_carton: product.pieces_per_carton,
          cartons,
          pieces,
          total_pieces,
          carton_price: product.carton_price,
          piece_price: product.piece_price,
          line_total,
        });
      }

      const grand_total = builtItems.reduce((sum, item) => sum + item.line_total, 0);
      const amount_paid = Math.min(grand_total, Math.max(0, Math.round(input.amount_paid)));
      const balance_due = Math.max(0, grand_total - amount_paid);

      if (isWalkIn && balance_due > 0) {
        return {
          ok: false,
          error:
            'Credit sales and balances owed require a saved retailer. Pay in full or select/add a retailer.',
        };
      }

      const customerName = isWalkIn ? WALK_IN_RETAILER_NAME : retailer!.name;

      const nextReceiptNum = 1001 + state.sales.length;
      const sale: SaleRecord = {
        id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        receipt_no: `ZB-${nextReceiptNum}`,
        retailer_id: isWalkIn ? WALK_IN_RETAILER_ID : retailer!.id,
        retailer_name: customerName,
        items: builtItems,
        grand_total,
        payment_method: input.payment_method,
        deposit_channel:
          input.payment_method === 'Credit' && amount_paid > 0
            ? input.deposit_channel ?? 'Cash'
            : undefined,
        amount_paid,
        balance_due,
        created_at: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          const deduct = requestedByProduct.get(p.id);
          if (!deduct) return p;
          return {
            ...p,
            current_stock_pieces: Math.max(0, p.current_stock_pieces - deduct),
          };
        }),
        retailers: isWalkIn
          ? prev.retailers
          : prev.retailers.map((r) =>
              r.id === retailer!.id
                ? {
                    ...r,
                    total_purchased: r.total_purchased + grand_total,
                    total_owed: r.total_owed + balance_due,
                    orders_count: r.orders_count + 1,
                  }
                : r
            ),
        sales: sortByNewest([sale, ...prev.sales]),
      }));

      return { ok: true, sale };
    },
    [state.products, state.retailers, state.sales.length]
  );

  const recordDebtPayment = useCallback(
    (input: {
      retailer_id: string;
      amount: number;
      payment_method: 'Cash' | 'Transfer';
      note?: string;
    }): { ok: boolean; error?: string } => {
      const retailer = state.retailers.find((r) => r.id === input.retailer_id);
      if (!retailer) return { ok: false, error: 'Retailer not found.' };
      const amt = Math.round(input.amount);
      if (amt <= 0) return { ok: false, error: 'Enter an amount greater than ₦0.' };
      if (amt > retailer.total_owed) {
        return {
          ok: false,
          error: `Amount exceeds current balance owed (₦${retailer.total_owed.toLocaleString('en-NG')}).`,
        };
      }

      const payment: DebtPaymentRecord = {
        id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        retailer_id: retailer.id,
        retailer_name: retailer.name,
        amount: amt,
        payment_method: input.payment_method,
        note: input.note?.trim() || undefined,
        created_at: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        retailers: prev.retailers.map((r) =>
          r.id === retailer.id
            ? { ...r, total_owed: Math.max(0, r.total_owed - amt) }
            : r
        ),
        debtPayments: [payment, ...prev.debtPayments],
      }));

      return { ok: true };
    },
    [state.retailers]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createSeedData();
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage errors
    }
    setState(fresh);
  }, []);

  const metrics = useMemo(() => {
    const totalRevenue = state.sales.reduce((sum, s) => sum + s.grand_total, 0);
    const ordersCount = state.sales.length;
    const inventoryValuation = state.products.reduce(
      (sum, p) => sum + getProductValuation(p),
      0
    );

    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const p of state.products) {
      const status = getStockStatus(p);
      if (status === 'in_stock') inStockCount++;
      else if (status === 'low_stock') lowStockCount++;
      else outOfStockCount++;
    }

    const totalRetailerDebt = state.retailers.reduce((sum, r) => sum + r.total_owed, 0);
    const owingRetailersCount = state.retailers.filter((r) => r.total_owed > 0).length;

    let cashReceived = 0;
    let bankTransfer = 0;

    for (const s of state.sales) {
      if (s.payment_method === 'Cash') {
        cashReceived += s.amount_paid;
      } else if (s.payment_method === 'Transfer') {
        bankTransfer += s.amount_paid;
      } else if (s.payment_method === 'Credit' && s.amount_paid > 0) {
        if (s.deposit_channel === 'Transfer') bankTransfer += s.amount_paid;
        else cashReceived += s.amount_paid;
      }
    }

    for (const dp of state.debtPayments) {
      if (dp.payment_method === 'Cash') cashReceived += dp.amount;
      else bankTransfer += dp.amount;
    }

    const creditOwed = totalRetailerDebt;
    const breakdownTotal = Math.max(1, cashReceived + bankTransfer + creditOwed);

    // 7-day rolling daily sales chart
    const dailySales: Array<{
      key: string;
      day: string;
      dateLabel: string;
      total: number;
      orders: number;
      isToday: boolean;
    }> = [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const daySales = state.sales.filter((s) => {
        const sd = new Date(s.created_at);
        return (
          sd.getFullYear() === d.getFullYear() &&
          sd.getMonth() === d.getMonth() &&
          sd.getDate() === d.getDate()
        );
      });
      dailySales.push({
        key,
        day: offset === 0 ? 'Today' : d.toLocaleDateString('en-NG', { weekday: 'short' }),
        dateLabel: d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }),
        total: daySales.reduce((acc, s) => acc + s.grand_total, 0),
        orders: daySales.length,
        isToday: offset === 0,
      });
    }

    const weeklySalesTotal = dailySales.reduce((acc, d) => acc + d.total, 0);

    // Fast-moving products ranked by total revenue sold
    const productSalesMap = new Map<string, { revenue: number; units: number; orders: number }>();
    for (const s of state.sales) {
      for (const item of s.items) {
        const curr = productSalesMap.get(item.product_id) ?? {
          revenue: 0,
          units: 0,
          orders: 0,
        };
        curr.revenue += item.line_total;
        curr.units += item.total_pieces;
        curr.orders += 1;
        productSalesMap.set(item.product_id, curr);
      }
    }

    const topProducts = [...state.products]
      .map((product) => ({
        product,
        soldRevenue: productSalesMap.get(product.id)?.revenue ?? 0,
        soldUnits: productSalesMap.get(product.id)?.units ?? 0,
        soldOrders: productSalesMap.get(product.id)?.orders ?? 0,
      }))
      .sort((a, b) => b.soldRevenue - a.soldRevenue || b.product.current_stock_pieces - a.product.current_stock_pieces);

    const topRetailers = [...state.retailers].sort(
      (a, b) => b.total_purchased - a.total_purchased
    );

    return {
      totalRevenue,
      ordersCount,
      inventoryValuation,
      inStockCount,
      lowStockCount,
      outOfStockCount,
      totalRetailerDebt,
      owingRetailersCount,
      paymentBreakdown: {
        cashReceived,
        bankTransfer,
        creditOwed,
        cashPct: Math.round((cashReceived / breakdownTotal) * 100),
        transferPct: Math.round((bankTransfer / breakdownTotal) * 100),
        creditPct: Math.round((creditOwed / breakdownTotal) * 100),
      },
      dailySales,
      weeklySalesTotal,
      topProducts,
      topRetailers,
    };
  }, [state]);

  return {
    ...state,
    metrics,
    addProduct,
    updateProduct,
    restockProduct,
    addRetailer,
    recordSale,
    recordDebtPayment,
    resetDemoData,
  };
}
