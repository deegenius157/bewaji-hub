import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import type {
  DebtPaymentRecord,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductUnit,
  RestockRecord,
  Retailer,
  SaleLineItem,
  SaleRecord,
  StoreState,
} from '../types';
import { WALK_IN_RETAILER_ID, WALK_IN_RETAILER_NAME } from '../types';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  formatStockDisplay,
  getProductValuation,
  getStockStatus,
} from '../utils/format';
import { getTodayDateInput, sortByNewest } from '../utils/export';

const EMPTY_STATE: StoreState = {
  products: [],
  retailers: [],
  sales: [],
  debtPayments: [],
  restockLogs: [],
};

const VALID_UNITS: ProductUnit[] = ['carton', 'pack', 'bag'];
const VALID_ACCENTS: Product['accent'][] = [
  'blue',
  'amber',
  'emerald',
  'violet',
  'rose',
  'cyan',
];
const VALID_CATEGORIES: ProductCategory[] = [
  'Dairy & Beverages',
  'Noodles & Pasta',
  'Snacks & Biscuits',
  'Sugar & Staples',
  'Detergents & Care',
  'Cooking Oil',
  'Drinks',
];

function normalizeUnit(u: unknown): ProductUnit {
  return VALID_UNITS.includes(u as ProductUnit) ? (u as ProductUnit) : 'carton';
}

function normalizeCategory(c: unknown): ProductCategory {
  return VALID_CATEGORIES.includes(c as ProductCategory)
    ? (c as ProductCategory)
    : 'Dairy & Beverages';
}

function normalizeAccent(a: unknown, fallbackIndex = 0): Product['accent'] {
  if (VALID_ACCENTS.includes(a as Product['accent'])) {
    return a as Product['accent'];
  }
  return VALID_ACCENTS[fallbackIndex % VALID_ACCENTS.length];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapProductRow(row: any, idx = 0): Product {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    sku: String(row.sku ?? ''),
    category: normalizeCategory(row.category),
    unit: normalizeUnit(row.unit),
    pieces_per_carton: 1,
    carton_price: Number(row.selling_price ?? row.carton_price ?? 0),
    cost_price:
      row.cost_price !== null && row.cost_price !== undefined
        ? Number(row.cost_price)
        : undefined,
    piece_price: 0,
    current_stock_pieces: Number(
      row.current_stock ??
        row.quantity ??
        row.stock_quantity ??
        row.stock_qty ??
        row.stock ??
        0
    ),
    reorder_level_pieces: Number(
      row.reorder_level ??
        row.low_stock_threshold ??
        row.min_stock ??
        row.reorder_level_pieces ??
        DEFAULT_LOW_STOCK_THRESHOLD
    ),
    accent: normalizeAccent(row.accent, idx),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRetailerRow(row: any): Retailer {
  return {
    id: String(row.id ?? row.retailer_id),
    name: String(row.name ?? row.retailer_name ?? ''),
    phone: row.phone ? String(row.phone) : undefined,
    location: row.location ? String(row.location) : undefined,
    total_owed: Number(row.total_owed ?? row.balance_owed ?? row.balance ?? 0),
    total_purchased: Number(row.total_purchased ?? row.total_sales ?? 0),
    orders_count: Number(row.orders_count ?? row.sales_count ?? 0),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapSaleRow(row: any, productMap: Map<string, Product>): SaleRecord {
  const rawItems = Array.isArray(row.sale_items) ? row.sale_items : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const items: SaleLineItem[] = rawItems.map((item: any) => {
    const product = productMap.get(String(item.product_id));
    const qty = Number(item.quantity ?? item.cartons ?? 0);
    const unitPrice = Number(item.unit_price ?? item.carton_price ?? product?.carton_price ?? 0);
    const lineTotal = Number(item.subtotal ?? item.line_total ?? qty * unitPrice);
    return {
      product_id: String(item.product_id ?? ''),
      product_name: String(item.product_name ?? product?.name ?? 'Product'),
      unit: normalizeUnit(item.unit ?? product?.unit),
      pieces_per_carton: 1,
      cartons: qty,
      pieces: 0,
      total_pieces: qty,
      carton_price: unitPrice,
      piece_price: 0,
      line_total: lineTotal,
    };
  });

  const grandTotal = Number(
    row.total_amount ?? row.grand_total ?? items.reduce((s, i) => s + i.line_total, 0)
  );
  const amountPaid = Number(row.amount_paid ?? 0);
  const balanceDue = Math.max(0, grandTotal - amountPaid);

  const rawReceipt = String(row.receipt_no ?? row.id ?? '');
  const receiptNo = rawReceipt.startsWith('BH-')
    ? `ZB-${rawReceipt.slice(3)}`
    : rawReceipt;

  const rawMethod = String(row.payment_method ?? 'cash').toLowerCase();
  const displayMethod: PaymentMethod =
    rawMethod === 'transfer'
      ? 'Transfer'
      : rawMethod === 'credit'
      ? 'Credit'
      : 'Cash';

  return {
    id: String(row.id),
    receipt_no: receiptNo,
    retailer_id: row.retailer_id ? String(row.retailer_id) : WALK_IN_RETAILER_ID,
    retailer_name: String(
      row.customer_name ?? row.retailer_name ?? WALK_IN_RETAILER_NAME
    ),
    items,
    grand_total: grandTotal,
    payment_method: displayMethod,
    amount_paid: amountPaid,
    balance_due: balanceDue,
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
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

export interface MutationResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export function useStore(enabled: boolean) {
  const [state, setState] = useState<StoreState>(EMPTY_STATE);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setState(EMPTY_STATE);
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      const [productsRes, retailersRes, salesRes, movementsRes, paymentsRes] =
        await Promise.all([
          supabase.from('products').select('*').order('name', { ascending: true }),
          supabase
            .from('retailer_balances')
            .select('*')
            .order('name', { ascending: true }),
          supabase
            .from('sales')
            .select('*, sale_items(*)')
            .order('created_at', { ascending: false }),
          supabase
            .from('stock_movements')
            .select('*, products(name, unit)')
            .eq('type', 'restock')
            .order('created_at', { ascending: false }),
          supabase
            .from('payments')
            .select('*, retailers(name)')
            .order('created_at', { ascending: false }),
        ]);

      if (productsRes.error) throw productsRes.error;
      if (retailersRes.error) throw retailersRes.error;
      if (salesRes.error) throw salesRes.error;
      if (movementsRes.error) throw movementsRes.error;
      if (paymentsRes.error) throw paymentsRes.error;

      const products = (productsRes.data ?? []).map((r, i) => mapProductRow(r, i));
      const productMap = new Map(products.map((p) => [p.id, p]));

      const rawRetailers = (retailersRes.data ?? []).map(mapRetailerRow);
      const rawRetailerMap = new Map(rawRetailers.map((r) => [r.id, r]));

      const rawSales = (salesRes.data ?? []).map((s) => mapSaleRow(s, productMap));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const debtPayments: DebtPaymentRecord[] = (paymentsRes.data ?? []).map((p: any) => {
        const joinedRet = Array.isArray(p.retailers) ? p.retailers[0] : p.retailers;
        const ret = rawRetailerMap.get(String(p.retailer_id));
        const rawMethod = String(p.method ?? p.payment_method ?? '').toLowerCase();
        return {
          id: String(p.id),
          retailer_id: String(p.retailer_id ?? ''),
          retailer_name: String(
            joinedRet?.name ?? ret?.name ?? p.retailer_name ?? 'Retailer'
          ),
          amount: Number(p.amount ?? 0),
          payment_method: rawMethod === 'cash' ? 'Cash' : 'Transfer',
          note: p.note ? String(p.note) : undefined,
          created_at: String(p.created_at ?? new Date().toISOString()),
        };
      });

      // Allocate each retailer's repayments FIFO (oldest unpaid credit sale first)
      // so sale.balance_due reflects remaining unpaid balance across Sales History, receipts, and CSV export.
      const remainingRepaymentByRetailer = new Map<string, number>();
      for (const dp of debtPayments) {
        remainingRepaymentByRetailer.set(
          dp.retailer_id,
          (remainingRepaymentByRetailer.get(dp.retailer_id) ?? 0) +
            Number(dp.amount || 0)
        );
      }

      const oldestFirstSales = [...rawSales].sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      const salesWithAllocatedBalances = oldestFirstSales.map((s) => {
        const initialUnpaid = Math.max(
          0,
          Number(s.grand_total || 0) - Number(s.amount_paid || 0)
        );
        if (initialUnpaid <= 0) {
          return { ...s, balance_due: 0 };
        }
        const avail = remainingRepaymentByRetailer.get(s.retailer_id) ?? 0;
        const applied = Math.min(initialUnpaid, avail);
        remainingRepaymentByRetailer.set(s.retailer_id, avail - applied);
        return {
          ...s,
          balance_due: Math.max(0, initialUnpaid - applied),
        };
      });
      const sales = sortByNewest(salesWithAllocatedBalances);

      const retailers: Retailer[] = rawRetailers.map((r) => {
        const retailerSales = sales.filter((s) => s.retailer_id === r.id);
        const ordersCount = retailerSales.length;
        const totalPurchased = retailerSales.reduce(
          (sum, s) => sum + Number(s.grand_total || 0),
          0
        );
        const salesBalance = retailerSales.reduce(
          (sum, s) => sum + Math.max(0, Number(s.grand_total || 0) - Number(s.amount_paid || 0)),
          0
        );
        const repaymentsTotal = debtPayments
          .filter((dp) => dp.retailer_id === r.id)
          .reduce((sum, dp) => sum + Number(dp.amount || 0), 0);

        return {
          ...r,
          orders_count: ordersCount,
          total_purchased: totalPurchased,
          total_owed: Math.max(0, salesBalance - repaymentsTotal),
        };
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const restockLogs: RestockRecord[] = (movementsRes.data ?? []).map((m: any) => {
        const joinedProd = Array.isArray(m.products) ? m.products[0] : m.products;
        const prod = productMap.get(String(m.product_id));
        return {
          id: String(m.id),
          product_id: String(m.product_id ?? ''),
          product_name: String(
            joinedProd?.name ?? prod?.name ?? m.product_name ?? 'Product'
          ),
          unit: normalizeUnit(joinedProd?.unit ?? prod?.unit),
          quantity_added: Number(
            m.quantity_change ?? m.quantity ?? m.qty ?? m.quantity_added ?? 0
          ),
          supplier_name: m.supplier_name ? String(m.supplier_name) : undefined,
          amount_paid:
            m.amount_paid !== null && m.amount_paid !== undefined
              ? Number(m.amount_paid)
              : undefined,
          date: String(
            m.date ??
              (m.created_at ? String(m.created_at).slice(0, 10) : getTodayDateInput())
          ),
          created_at: String(m.created_at ?? new Date().toISOString()),
        };
      });

      setState({
        products,
        retailers,
        sales,
        debtPayments: sortByNewest(debtPayments),
        restockLogs: sortByNewest(restockLogs),
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load data from Supabase.';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addProduct = useCallback(
    async (input: Omit<Product, 'id'>): Promise<MutationResult<Product>> => {
      try {
        const stockQty = Math.max(0, Math.floor(Number(input.current_stock_pieces) || 0));
        const { data, error } = await supabase
          .from('products')
          .insert({
            name: input.name,
            sku: input.sku,
            category: input.category,
            unit: input.unit ?? 'carton',
            selling_price: input.carton_price,
            cost_price: input.cost_price ?? null,
            current_stock: stockQty,
            quantity: stockQty,
            reorder_level:
              input.reorder_level_pieces > 0
                ? input.reorder_level_pieces
                : DEFAULT_LOW_STOCK_THRESHOLD,
          })
          .select('*')
          .single();

        if (error) return { ok: false, error: error.message };
        const created = mapProductRow(data);
        await refresh();
        return { ok: true, data: created };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to add product.',
        };
      }
    },
    [refresh]
  );

  const updateProduct = useCallback(
    async (
      id: string,
      updates: Partial<Omit<Product, 'id'>>
    ): Promise<MutationResult> => {
      try {
        const payload: Record<string, unknown> = {};
        if (updates.name !== undefined) payload.name = updates.name;
        if (updates.sku !== undefined) payload.sku = updates.sku;
        if (updates.category !== undefined) payload.category = updates.category;
        if (updates.unit !== undefined) payload.unit = updates.unit;
        if (updates.carton_price !== undefined)
          payload.selling_price = updates.carton_price;
        if ('cost_price' in updates) payload.cost_price = updates.cost_price ?? null;
        if (updates.current_stock_pieces !== undefined) {
          const stockQty = Math.max(
            0,
            Math.floor(Number(updates.current_stock_pieces) || 0)
          );
          payload.current_stock = stockQty;
          payload.quantity = stockQty;
        }
        if (updates.reorder_level_pieces !== undefined)
          payload.reorder_level = updates.reorder_level_pieces;

        const { error } = await supabase.from('products').update(payload).eq('id', id);
        if (error) return { ok: false, error: error.message };
        await refresh();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to update product.',
        };
      }
    },
    [refresh]
  );

  const restockProduct = useCallback(
    async (
      id: string,
      addUnits: number,
      meta?: { supplier_name?: string; amount_paid?: number; date?: string; note?: string }
    ): Promise<MutationResult> => {
      const qty = Math.floor(addUnits);
      if (qty <= 0) return { ok: false, error: 'Quantity must be greater than 0.' };

      const prevProduct = state.products.find((p) => p.id === id);
      const expectedStock = prevProduct
        ? prevProduct.current_stock_pieces + qty
        : undefined;

      try {
        const { error } = await supabase.rpc('restock_product', {
          p_product_id: id,
          p_quantity: Number(qty),
          p_supplier_name: meta?.supplier_name?.trim() || null,
          p_amount_paid:
            meta?.amount_paid !== undefined && meta.amount_paid >= 0
              ? Math.round(Number(meta.amount_paid))
              : 0,
          p_note: meta?.note?.trim() || null,
          p_date: meta?.date?.trim() || getTodayDateInput(),
        });

        if (error) return { ok: false, error: error.message };

        // Keep both `current_stock` and `quantity` in sync after the RPC runs
        const { data: updatedRow } = await supabase
          .from('products')
          .select('current_stock, quantity')
          .eq('id', id)
          .single();

        if (updatedRow) {
          const cs = Number(updatedRow.current_stock ?? 0);
          const q = Number(updatedRow.quantity ?? 0);
          const syncedStock =
            expectedStock !== undefined
              ? cs === expectedStock
                ? cs
                : q === expectedStock
                ? q
                : expectedStock
              : Math.max(cs, q);
          if (cs !== syncedStock || q !== syncedStock) {
            await supabase
              .from('products')
              .update({ current_stock: syncedStock, quantity: syncedStock })
              .eq('id', id);
          }
        }

        await refresh();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to restock product.',
        };
      }
    },
    [refresh, state.products]
  );

  const addRetailer = useCallback(
    async (input: {
      name: string;
      phone?: string;
      location?: string;
    }): Promise<MutationResult<Retailer>> => {
      try {
        const { data, error } = await supabase
          .from('retailers')
          .insert({
            name: input.name.trim(),
            phone: input.phone?.trim() || null,
            location: input.location?.trim() || null,
          })
          .select('*')
          .single();

        if (error) return { ok: false, error: error.message };
        const created = mapRetailerRow(data);
        await refresh();
        return { ok: true, data: created };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to add retailer.',
        };
      }
    },
    [refresh]
  );

  const recordSale = useCallback(
    async (input: RecordSaleInput): Promise<RecordSaleResult> => {
      const isWalkIn = input.retailer_id === WALK_IN_RETAILER_ID;
      const retailer = isWalkIn
        ? null
        : state.retailers.find((r) => r.id === input.retailer_id);
      if (!isWalkIn && !retailer) {
        return { ok: false, error: 'Please pick a wholesaler or Walk-in Customer.' };
      }
      if (!input.items.length) {
        return { ok: false, error: 'Add at least one product to record a sale.' };
      }

      const requestedByProduct = new Map<string, number>();
      const rpcItems: Array<{
        product_id: string;
        quantity: number;
        unit_price: number;
      }> = [];
      let grandTotal = 0;

      for (const rawItem of input.items) {
        const product = state.products.find((p) => p.id === rawItem.product_id);
        if (!product) {
          return { ok: false, error: 'One of the selected products no longer exists.' };
        }
        const qty = Math.max(0, Math.floor(rawItem.cartons));
        if (qty <= 0) {
          return { ok: false, error: `Enter a quantity for ${product.name}.` };
        }
        const cumulative = (requestedByProduct.get(product.id) ?? 0) + qty;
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
        grandTotal += qty * product.carton_price;

        rpcItems.push({
          product_id: product.id,
          quantity: qty,
          unit_price: product.carton_price,
        });
      }

      const amountPaid = Math.min(grandTotal, Math.max(0, Math.round(input.amount_paid)));
      const balanceDue = Math.max(0, grandTotal - amountPaid);

      if (isWalkIn && balanceDue > 0) {
        return {
          ok: false,
          error:
            'Walk-in customers must pay in full. Pick or add a wholesaler to allow credit.',
        };
      }

      const customerName = isWalkIn ? WALK_IN_RETAILER_NAME : retailer!.name;
      const rawPaymentMethod = String(input.payment_method ?? 'cash')
        .trim()
        .toLowerCase();
      const normalizedPaymentMethod: 'cash' | 'transfer' | 'credit' =
        rawPaymentMethod === 'transfer'
          ? 'transfer'
          : rawPaymentMethod === 'credit'
          ? 'credit'
          : 'cash';

      try {
        const { data: rpcData, error } = await supabase.rpc('create_sale', {
          p_retailer_id: isWalkIn ? null : retailer!.id,
          p_customer_name: customerName,
          p_payment_method: normalizedPaymentMethod,
          p_amount_paid: amountPaid,
          p_items: rpcItems,
          p_notes:
            normalizedPaymentMethod === 'credit' &&
            amountPaid > 0 &&
            input.deposit_channel
              ? `Deposit via ${input.deposit_channel}`
              : null,
        });

        if (error) {
          return { ok: false, error: error.message };
        }

        // Keep both `current_stock` and `quantity` in sync after sale deduction
        await Promise.all(
          Array.from(requestedByProduct.entries()).map(async ([productId, deducted]) => {
            const prevProd = state.products.find((p) => p.id === productId);
            const expectedAfterSale = prevProd
              ? Math.max(0, prevProd.current_stock_pieces - deducted)
              : undefined;
            const { data: row } = await supabase
              .from('products')
              .select('current_stock, quantity')
              .eq('id', productId)
              .single();
            if (!row) return;
            const cs = Number(row.current_stock ?? 0);
            const q = Number(row.quantity ?? 0);
            const syncedStock =
              expectedAfterSale !== undefined
                ? cs === expectedAfterSale
                  ? cs
                  : q === expectedAfterSale
                  ? q
                  : expectedAfterSale
                : Math.min(cs, q);
            if (cs !== syncedStock || q !== syncedStock) {
              await supabase
                .from('products')
                .update({ current_stock: syncedStock, quantity: syncedStock })
                .eq('id', productId);
            }
          })
        );

        // Fetch the newly created sale (with sale_items) so receipt_no (ZB-...) & totals are exact
        const createdSaleId =
          typeof rpcData === 'string'
            ? rpcData
            : rpcData && typeof rpcData === 'object' && 'id' in rpcData
            ? String((rpcData as { id: string }).id)
            : null;

        let createdSale: SaleRecord | undefined;
        if (createdSaleId) {
          const { data: saleRow } = await supabase
            .from('sales')
            .select('*, sale_items(*)')
            .eq('id', createdSaleId)
            .single();
          if (saleRow) {
            const productMap = new Map(state.products.map((p) => [p.id, p]));
            createdSale = mapSaleRow(saleRow, productMap);
          }
        }

        await refresh();

        if (!createdSale) {
          // Fallback if RPC returns receipt_no directly or without id
          const { data: latestRows } = await supabase
            .from('sales')
            .select('*, sale_items(*)')
            .order('created_at', { ascending: false })
            .limit(1);
          if (latestRows?.[0]) {
            const productMap = new Map(state.products.map((p) => [p.id, p]));
            createdSale = mapSaleRow(latestRows[0], productMap);
          }
        }

        return { ok: true, sale: createdSale };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to record sale.',
        };
      }
    },
    [refresh, state.products, state.retailers]
  );

  const recordDebtPayment = useCallback(
    async (input: {
      retailer_id: string;
      amount: number;
      payment_method: 'Cash' | 'Transfer';
      note?: string;
    }): Promise<MutationResult> => {
      const retailer = state.retailers.find((r) => r.id === input.retailer_id);
      if (!retailer) return { ok: false, error: 'Wholesaler not found.' };
      const amt = Math.round(input.amount);
      if (amt <= 0) return { ok: false, error: 'Enter an amount greater than ₦0.' };
      if (amt > retailer.total_owed) {
        return {
          ok: false,
          error: `Amount exceeds current balance owed (₦${retailer.total_owed.toLocaleString(
            'en-NG'
          )}).`,
        };
      }

      try {
        const { error } = await supabase.from('payments').insert({
          retailer_id: retailer.id,
          amount: amt,
          method: input.payment_method === 'Cash' ? 'cash' : 'transfer',
          note: input.note?.trim() || null,
        });

        if (error) return { ok: false, error: error.message };
        await refresh();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to record repayment.',
        };
      }
    },
    [refresh, state.retailers]
  );

  const deleteProduct = useCallback(
    async (id: string): Promise<MutationResult> => {
      try {
        const { error } = await supabase.from('products').delete().eq('id', id);
        if (error) {
          const msg = (error.message || '').toLowerCase();
          if (
            error.code === '23503' ||
            msg.includes('foreign key') ||
            msg.includes('violates') ||
            msg.includes('sale_items') ||
            msg.includes('referenced')
          ) {
            return {
              ok: false,
              error: 'This product has past sales and cannot be deleted.',
            };
          }
          return { ok: false, error: error.message || 'Could not delete product.' };
        }
        await refresh();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not delete product.',
        };
      }
    },
    [refresh]
  );

  const cancelSale = useCallback(
    async (saleId: string): Promise<MutationResult> => {
      try {
        // Load the sale items before deleting so we know exact quantities to restore
        const { data: itemsData, error: fetchError } = await supabase
          .from('sale_items')
          .select('product_id, quantity')
          .eq('sale_id', saleId);

        if (fetchError) {
          return { ok: false, error: fetchError.message };
        }

        const itemsToRestore = (itemsData ?? []).map((item) => ({
          product_id: String(item.product_id),
          quantity: Math.max(0, Number(item.quantity ?? 0)),
        }));

        // Delete line items first, then the sale record itself
        // (Only restore stock after deletes succeed so stock is never double-restored.)
        const { error: deleteItemsError } = await supabase
          .from('sale_items')
          .delete()
          .eq('sale_id', saleId);

        if (deleteItemsError) {
          return { ok: false, error: deleteItemsError.message };
        }

        const { error: deleteSaleError } = await supabase
          .from('sales')
          .delete()
          .eq('id', saleId);

        if (deleteSaleError) {
          return { ok: false, error: deleteSaleError.message };
        }

        // Restore stock back to both `current_stock` and `quantity` for each sold item
        await Promise.all(
          itemsToRestore.map(async (item) => {
            if (!item.product_id || item.quantity <= 0) return;
            const { data: prodRow } = await supabase
              .from('products')
              .select('current_stock, quantity')
              .eq('id', item.product_id)
              .single();
            if (!prodRow) return;
            const current = Number(prodRow.current_stock ?? prodRow.quantity ?? 0);
            const restored = current + item.quantity;
            await supabase
              .from('products')
              .update({ current_stock: restored, quantity: restored })
              .eq('id', item.product_id);
          })
        );

        await refresh();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not cancel sale.',
        };
      }
    },
    [refresh]
  );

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
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(d.getDate()).padStart(2, '0')}`;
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

    const productSalesMap = new Map<
      string,
      { revenue: number; units: number; orders: number }
    >();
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
      .sort(
        (a, b) =>
          b.soldRevenue - a.soldRevenue ||
          b.product.current_stock_pieces - a.product.current_stock_pieces
      );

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
    loading,
    loadError,
    refresh,
    addProduct,
    updateProduct,
    deleteProduct,
    restockProduct,
    addRetailer,
    recordSale,
    cancelSale,
    recordDebtPayment,
  };
}
