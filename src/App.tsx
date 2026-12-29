import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { supabase } from './lib/supabase';
import { LoginView } from './components/LoginView';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { RecordSaleView } from './components/RecordSaleView';
import { SalesHistoryView } from './components/SalesHistoryView';
import { RetailersView } from './components/RetailersView';
import { SettingsView } from './components/SettingsView';
import { useStore } from './hooks/useStore';
import type { NavTab } from './types';

const VALID_TABS: NavTab[] = [
  'dashboard',
  'inventory',
  'record-sale',
  'sales-history',
  'retailers',
  'settings',
];

function getTabFromHash(): NavTab {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0] as NavTab;
  return VALID_TABS.includes(hash) ? hash : 'dashboard';
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session ?? null);
        setAuthChecking(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        setSession(nextSession);
        setAuthChecking(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const store = useStore(Boolean(session));
  const [activeTab, setActiveTab] = useState<NavTab>(getTabFromHash);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [inventoryInitialFilter, setInventoryInitialFilter] = useState<string>('all');
  const [saleRetailerId, setSaleRetailerId] = useState<string | undefined>(undefined);
  const [retailerLedgerId, setRetailerLedgerId] = useState<string | undefined>(undefined);

  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    const syncHash = () => {
      setActiveTab(getTabFromHash());
    };
    window.addEventListener('hashchange', syncHash);
    if (!window.location.hash) {
      window.history.replaceState(null, '', '#dashboard');
    }
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const showToast = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3600);
  };

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      showToast(error.message, 'error');
    }
  };

  const handleNavigate = (
    tab: NavTab,
    options?: { stockFilter?: string; retailerId?: string }
  ) => {
    if (tab === 'inventory') {
      setInventoryInitialFilter(options?.stockFilter ?? 'all');
    }
    if (tab === 'record-sale') {
      setSaleRetailerId(options?.retailerId);
    }
    if (tab === 'retailers') {
      setRetailerLedgerId(options?.retailerId);
    }
    setActiveTab(tab);
    if (window.location.hash !== `#${tab}`) {
      window.location.hash = `#${tab}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F5F7] text-[#111315]">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111315] text-lg font-extrabold text-white shadow-lg">
          Z
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return <LoginView />;
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#111315]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        onSignOut={handleSignOut}
        lowStockAlertCount={store.metrics.lowStockCount + store.metrics.outOfStockCount}
        owingCount={store.metrics.owingRetailersCount}
        mobileDrawerOpen={mobileDrawerOpen}
        onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex min-h-screen flex-col pb-24 lg:pl-[256px] lg:pb-8">
        <TopHeader
          activeTab={activeTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          products={store.products}
          onOpenMobileMenu={() => setMobileDrawerOpen(true)}
          onJumpToInventory={(q) => {
            if (typeof q === 'string') setSearchQuery(q);
            handleNavigate('inventory');
          }}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 sm:px-6 lg:px-8">
          {store.loadError && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{store.loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void store.refresh()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {store.loading && store.products.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/75 bg-white py-24 text-center shadow-xs">
              <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
              <div className="mt-3 text-sm font-bold text-[#111315]">
                Loading Zaib...
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Getting your latest stock and sales
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  metrics={store.metrics}
                  sales={store.sales}
                  onNavigate={handleNavigate}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryView
                  key={inventoryInitialFilter}
                  products={store.products}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  initialFilter={inventoryInitialFilter}
                  onAddProduct={async (p) => {
                    const res = await store.addProduct(p);
                    if (res.ok) {
                      showToast(`Added ${p.name} to inventory.`);
                    } else {
                      showToast(res.error ?? 'Failed to add product.', 'error');
                    }
                    return res;
                  }}
                  onUpdateProduct={async (id, updates) => {
                    const res = await store.updateProduct(id, updates);
                    if (res.ok) {
                      showToast('Product details updated.');
                    } else {
                      showToast(res.error ?? 'Failed to update product.', 'error');
                    }
                    return res;
                  }}
                  onRestockProduct={async (id, addQty, meta) => {
                    const target = store.products.find((p) => p.id === id);
                    const res = await store.restockProduct(id, addQty, meta);
                    if (res.ok) {
                      const unit = target?.unit ?? 'carton';
                      const label = addQty === 1 ? unit : `${unit}s`;
                      showToast(`Restocked +${addQty} ${label} successfully.`);
                    } else {
                      showToast(res.error ?? 'Failed to restock product.', 'error');
                    }
                    return res;
                  }}
                  onDeleteProduct={async (id) => {
                    const target = store.products.find((p) => p.id === id);
                    const res = await store.deleteProduct(id);
                    if (res.ok) {
                      showToast(
                        `Deleted ${target?.name ?? 'product'} from inventory.`
                      );
                    } else {
                      showToast(
                        res.error ??
                          'This product has past sales and cannot be deleted.',
                        'error'
                      );
                    }
                    return res;
                  }}
                />
              )}

              {activeTab === 'sales-history' && (
                <SalesHistoryView
                  sales={store.sales}
                  products={store.products}
                  onCancelSale={async (saleId) => {
                    const target = store.sales.find((s) => s.id === saleId);
                    const res = await store.cancelSale(saleId);
                    if (res.ok) {
                      showToast(
                        `Sale ${target?.receipt_no ?? ''} cancelled and stock restored.`
                      );
                    } else {
                      showToast(res.error ?? 'Could not cancel sale.', 'error');
                    }
                    return res;
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  restockLogs={store.restockLogs}
                  userEmail={session.user.email}
                  onSignOut={handleSignOut}
                />
              )}

              {activeTab === 'record-sale' && (
                <RecordSaleView
                  products={store.products}
                  retailers={store.retailers}
                  preselectedRetailerId={saleRetailerId}
                  onAddRetailer={async (r) => {
                    const res = await store.addRetailer(r);
                    if (res.ok && res.data) {
                      showToast(`Added "${res.data.name}".`);
                    } else if (!res.ok) {
                      showToast(res.error ?? 'Failed to add wholesaler.', 'error');
                    }
                    return res;
                  }}
                  onRecordSale={async (payload) => {
                    const res = await store.recordSale(payload);
                    if (res.ok && res.sale) {
                      showToast(`Sale ${res.sale.receipt_no} saved & stock updated.`);
                    } else if (!res.ok) {
                      showToast(res.error ?? 'Could not record sale.', 'error');
                    }
                    return res;
                  }}
                  onGoToDashboard={() => handleNavigate('dashboard')}
                />
              )}

              {activeTab === 'retailers' && (
                <RetailersView
                  key={retailerLedgerId ?? 'all-retailers'}
                  retailers={store.retailers}
                  products={store.products}
                  sales={store.sales}
                  debtPayments={store.debtPayments}
                  initialRetailerId={retailerLedgerId}
                  onAddRetailer={async (r) => {
                    const res = await store.addRetailer(r);
                    if (res.ok && res.data) {
                      showToast(`Added wholesaler "${res.data.name}".`);
                    } else if (!res.ok) {
                      showToast(res.error ?? 'Failed to add wholesaler.', 'error');
                    }
                    return res;
                  }}
                  onRecordDebtPayment={async (input) => {
                    const res = await store.recordDebtPayment(input);
                    if (res.ok) {
                      showToast('Payment saved.');
                    } else {
                      showToast(res.error ?? 'Failed to save payment.', 'error');
                    }
                    return res;
                  }}
                  onStartSaleForRetailer={(id) =>
                    handleNavigate('record-sale', { retailerId: id })
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Subtle Floating Toast */}
      {toast && (
        <div
          className={`fixed bottom-24 right-4 z-50 flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-semibold text-white shadow-2xl ring-1 lg:bottom-6 lg:right-6 ${
            toast.tone === 'error'
              ? 'bg-rose-700 ring-rose-400/30'
              : 'bg-[#111315] ring-white/10'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-200" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default App;
