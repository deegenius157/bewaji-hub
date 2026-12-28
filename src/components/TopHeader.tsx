import { useMemo, useState } from 'react';
import { Bell, Menu, Search, AlertTriangle, PackageX, X } from 'lucide-react';
import type { NavTab, Product } from '../types';
import { formatNGN, formatStockDisplay, getStockStatus, getUnitShortLabel } from '../utils/format';

interface TopHeaderProps {
  activeTab: NavTab;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  products: Product[];
  onOpenMobileMenu: () => void;
  onJumpToInventory: (query?: string) => void;
}

const PAGE_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'My Dashboard',
    subtitle: 'Zaib live wholesale stock, revenue & retailer credit overview',
  },
  inventory: {
    title: 'Inventory',
    subtitle: 'Manage cartons, packs & bags, wholesale prices & reorder levels',
  },
  'record-sale': {
    title: 'Record Sale',
    subtitle: 'Wholesale counter billing with live stock deduction & part-payments',
  },
  'sales-history': {
    title: 'Sales History',
    subtitle: 'Browse receipts newest first, filter by date & export CSV',
  },
  retailers: {
    title: 'Retailers & Debts',
    subtitle: 'Track top wholesale buyers, credit balances & repayments',
  },
  settings: {
    title: 'Settings & Logs',
    subtitle: 'Review supplier restock history and manage local browser data',
  },
};

export function TopHeader({
  activeTab,
  searchQuery,
  onSearchChange,
  products,
  onOpenMobileMenu,
  onJumpToInventory,
}: TopHeaderProps) {
  const [searchFocused, setSearchFocused] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const meta = PAGE_TITLES[activeTab];

  const alertProducts = useMemo(
    () =>
      products.filter((p) => {
        const s = getStockStatus(p);
        return s === 'low_stock' || s === 'out_of_stock';
      }),
    [products]
  );

  const quickSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || activeTab === 'inventory') return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [products, searchQuery, activeTab]);

  return (
    <header className="relative z-20 border-b border-slate-200/70 bg-[#F4F5F7] lg:sticky lg:top-0 lg:bg-[#F4F5F7]/90 lg:backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3 px-4 py-3.5 sm:px-6 lg:flex-nowrap lg:px-8 lg:py-4">
        {/* Left: Mobile Menu Button + Page Title */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-slate-50 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold tracking-tight text-[#111315] sm:text-2xl">
              {meta.title}
            </h1>
            <p className="hidden text-xs font-medium text-slate-500 sm:block">
              {meta.subtitle}
            </p>
          </div>
        </div>

        {/* Search Bar: full-width second row on mobile/narrow screens, inline on md+ */}
        <div className="relative order-3 w-full md:order-2 md:ml-auto md:w-[250px] lg:w-[290px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search products..."
            className="w-full min-w-0 rounded-2xl border border-slate-200/90 bg-white py-2.5 pl-10 pr-8 text-sm text-slate-800 placeholder:text-slate-400 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition focus:border-[#2563EB] focus:outline-none focus:ring-4 focus:ring-blue-600/10"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Quick Search Dropdown when searching outside Inventory */}
          {searchFocused && quickSearchMatches.length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Matching Products
              </div>
              <div className="divide-y divide-slate-100">
                {quickSearchMatches.map((p) => {
                  const status = getStockStatus(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={() => onJumpToInventory(p.name)}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatStockDisplay(p.current_stock_pieces, p.pieces_per_carton, true, p.unit)} •{' '}
                          {formatNGN(p.carton_price)}/{getUnitShortLabel(p.unit)}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          status === 'out_of_stock'
                            ? 'bg-rose-50 text-rose-600'
                            : status === 'low_stock'
                            ? 'bg-violet-50 text-violet-600'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {status === 'out_of_stock'
                          ? 'Out'
                          : status === 'low_stock'
                          ? 'Low'
                          : 'In Stock'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Alerts + Store Manager Profile Pill */}
        <div className="flex shrink-0 items-center gap-2.5 md:order-3 md:gap-3.5">

          {/* Alerts Popover Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((v) => !v)}
              className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-600 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition hover:bg-slate-50 hover:text-slate-900"
              aria-label="Stock alerts"
            >
              <Bell className="h-[18px] w-[18px]" />
              {alertProducts.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#F4F5F7]">
                  {alertProducts.length}
                </span>
              )}
            </button>

            {alertsOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setAlertsOpen(false)}
                />
                <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-xs font-bold text-slate-900">
                      Stock Alerts ({alertProducts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        onJumpToInventory('');
                      }}
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                    >
                      Manage Stock
                    </button>
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {alertProducts.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-500">
                        All items are well stocked above reorder level.
                      </div>
                    ) : (
                      alertProducts.map((p) => {
                        const isOut = p.current_stock_pieces === 0;
                        return (
                          <div
                            key={p.id}
                            className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50"
                          >
                            <div
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                isOut
                                  ? 'bg-rose-50 text-rose-600'
                                  : 'bg-violet-50 text-violet-600'
                              }`}
                            >
                              {isOut ? (
                                <PackageX className="h-4 w-4" />
                              ) : (
                                <AlertTriangle className="h-4 w-4" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-bold text-slate-900">
                                {p.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {isOut
                                  ? 'Out of stock — restock needed'
                                  : `Low stock: ${formatStockDisplay(
                                      p.current_stock_pieces,
                                      p.pieces_per_carton,
                                      true,
                                      p.unit
                                    )}`}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Store Manager Profile Pill */}
          <div className="hidden items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white py-1.5 pl-1.5 pr-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] md:flex">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#111315] text-xs font-bold text-white">
              Z
            </div>
            <div className="leading-tight">
              <div className="text-xs font-bold text-[#111315]">
                Zaib Store
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Wholesale Provision Store
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
