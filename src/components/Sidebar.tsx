import {
  LayoutGrid,
  Package,
  ShoppingCart,
  History,
  Users,
  Settings,
  LogOut,
  Zap,
  X,
} from 'lucide-react';
import type { NavTab } from '../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onSignOut: () => void;
  lowStockAlertCount: number;
  owingCount: number;
  mobileDrawerOpen: boolean;
  onCloseMobileDrawer: () => void;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutGrid },
  { id: 'inventory', label: 'Inventory', shortLabel: 'Stock', icon: Package },
  { id: 'record-sale', label: 'Record Sale', shortLabel: 'Sell', icon: ShoppingCart },
  { id: 'sales-history', label: 'Sales History', shortLabel: 'History', icon: History },
  { id: 'retailers', label: 'Retailers & Debts', shortLabel: 'Retailers', icon: Users },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  onSignOut,
  lowStockAlertCount,
  owingCount,
  mobileDrawerOpen,
  onCloseMobileDrawer,
}: SidebarProps) {
  const handleNav = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobileDrawer();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#111315] text-white select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-6 pt-7 pb-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] shadow-lg shadow-blue-600/30">
            <span className="text-lg font-extrabold tracking-tight text-white">Z</span>
          </div>
          <div>
            <div className="text-[17px] font-bold tracking-tight text-white leading-tight">
              Zaib
            </div>
            <div className="text-[11px] font-medium text-zinc-400">
              Wholesale Provision Store
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobileDrawer}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Menu Section */}
      <div className="flex-1 overflow-y-auto px-4">
        <div className="px-3 pb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Menu
        </div>
        <nav className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badge =
              item.id === 'inventory' && lowStockAlertCount > 0
                ? { value: lowStockAlertCount, tone: 'bg-violet-500/20 text-violet-300' }
                : item.id === 'retailers' && owingCount > 0
                ? { value: owingCount, tone: 'bg-rose-500/20 text-rose-300' }
                : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`group flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-[#23262A] text-white shadow-sm ring-1 ring-white/10'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-[18px] w-[18px] transition-colors ${
                      isActive ? 'text-white' : 'text-zinc-400 group-hover:text-zinc-200'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${badge.tone}`}
                  >
                    {badge.value}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Sale Accent Card (mirrors Retail-X Electric Blue sidebar feature card) */}
        <div className="mt-7 rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#2563EB] to-[#1E40AF] p-4 shadow-lg shadow-blue-950/50">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Zap className="h-4.5 w-4.5 text-white" />
          </div>
          <div className="mt-3 text-sm font-bold leading-snug text-white">
            Zaib Counter
          </div>
          <p className="mt-1 text-xs leading-relaxed text-blue-100/90">
            Bill cartons, packs &amp; bags with instant stock deduction and credit tracking.
          </p>
          <button
            type="button"
            onClick={() => handleNav('record-sale')}
            className="mt-3.5 w-full rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1D4ED8] transition hover:bg-blue-50 active:scale-[0.98]"
          >
            + New Wholesale Sale
          </button>
        </div>
      </div>

      {/* Discreet Footer / Settings & Sign Out */}
      <div className="space-y-1 border-t border-white/[0.07] px-4 py-3">
        <button
          type="button"
          onClick={() => handleNav('settings')}
          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
            activeTab === 'settings'
              ? 'bg-[#23262A] text-white'
              : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="h-4 w-4" />
            <span>Settings &amp; Logs</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            onCloseMobileDrawer();
            onSignOut();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
        <div className="pt-1 px-3 text-[10px] font-medium text-zinc-600">
          Live • Synced with Supabase
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[256px]">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer (for Reset Demo Data & Full Menu) */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={onCloseMobileDrawer}
          />
          <div className="relative z-10 w-[272px] max-w-[82vw] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#111315]/95 px-1.5 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-5 gap-0.5 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-semibold transition ${
                  isActive
                    ? 'bg-[#23262A] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-[#60A5FA]' : ''}`} />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
