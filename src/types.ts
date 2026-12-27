export type NavTab = 'dashboard' | 'inventory' | 'record-sale' | 'retailers';

export type ProductCategory =
  | 'Dairy & Beverages'
  | 'Noodles & Pasta'
  | 'Snacks & Biscuits'
  | 'Sugar & Staples'
  | 'Detergents & Care'
  | 'Cooking Oil'
  | 'Drinks';

export type ProductUnit = 'carton' | 'pack' | 'bag';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: ProductCategory;
  unit?: ProductUnit;
  pieces_per_carton: number;
  carton_price: number;
  piece_price: number;
  current_stock_pieces: number;
  reorder_level_pieces: number;
  accent: 'blue' | 'amber' | 'emerald' | 'violet' | 'rose' | 'cyan';
}

export interface Retailer {
  id: string;
  name: string;
  phone?: string;
  location?: string;
  total_owed: number;
  total_purchased: number;
  orders_count: number;
  created_at: string;
}

export interface SaleLineItem {
  product_id: string;
  product_name: string;
  unit?: ProductUnit;
  pieces_per_carton: number;
  cartons: number;
  pieces: number;
  total_pieces: number;
  carton_price: number;
  piece_price: number;
  line_total: number;
}

export type PaymentMethod = 'Cash' | 'Transfer' | 'Credit';

export interface SaleRecord {
  id: string;
  receipt_no: string;
  retailer_id: string;
  retailer_name: string;
  items: SaleLineItem[];
  grand_total: number;
  payment_method: PaymentMethod;
  /** When payment_method is Credit with a partial deposit, tracks whether deposit was Cash or Transfer */
  deposit_channel?: 'Cash' | 'Transfer';
  amount_paid: number;
  balance_due: number;
  created_at: string;
}

export interface DebtPaymentRecord {
  id: string;
  retailer_id: string;
  retailer_name: string;
  amount: number;
  payment_method: 'Cash' | 'Transfer';
  note?: string;
  created_at: string;
}

export interface StoreState {
  products: Product[];
  retailers: Retailer[];
  sales: SaleRecord[];
  debtPayments: DebtPaymentRecord[];
}
