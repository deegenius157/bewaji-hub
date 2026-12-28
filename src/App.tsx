import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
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
  const store = useStore();
  const [activeTab, setActiveTab] = useState<NavTab>(getTabFromHash);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [inventoryInitialFilter, setInventoryInitialFilter] = useState<string>('all');
  const [saleRetailerId, setSaleRetailerId] = useState<string | undefined>(undefined);
  const [retailerLedgerId, setRetailerLedgerId] = useState<string | undefined>(undefined);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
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

  const handleConfirmReset = () => {
    store.resetDemoData();
    setSearchQuery('');
    setInventoryInitialFilter('all');
    setSaleRetailerId(undefined);
    setRetailerLedgerId(undefined);
    handleNavigate('dashboard');
    showToast('Zaib demo data restored to default wholesale stock & sales.');
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#111315]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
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
              onAddProduct={(p) => {
                store.addProduct(p);
                showToast(`Added ${p.name} to inventory.`);
              }}
              onUpdateProduct={(id, updates) => {
                store.updateProduct(id, updates);
                showToast('Product details updated.');
              }}
              onRestockProduct={(id, addQty, meta) => {
                const target = store.products.find((p) => p.id === id);
                store.restockProduct(id, addQty, meta);
                const unit = target?.unit ?? 'carton';
                const label = addQty === 1 ? unit : `${unit}s`;
                showToast(`Restocked +${addQty} ${label} successfully.`);
              }}
            />
          )}

          {activeTab === 'sales-history' && (
            <SalesHistoryView sales={store.sales} products={store.products} />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              restockLogs={store.restockLogs}
              onResetDemoData={handleConfirmReset}
            />
          )}

          {activeTab === 'record-sale' && (
            <RecordSaleView
              products={store.products}
              retailers={store.retailers}
              preselectedRetailerId={saleRetailerId}
              onAddRetailer={(r) => {
                const created = store.addRetailer(r);
                showToast(`Retailer "${created.name}" added.`);
                return created;
              }}
              onRecordSale={(payload) => {
                const res = store.recordSale(payload);
                if (res.ok && res.sale) {
                  showToast(`Sale ${res.sale.receipt_no} saved & stock updated.`);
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
              onAddRetailer={(r) => {
                const created = store.addRetailer(r);
                showToast(`Added retailer "${created.name}".`);
                return created;
              }}
              onRecordDebtPayment={(input) => {
                const res = store.recordDebtPayment(input);
                if (res.ok) {
                  showToast('Debt repayment recorded & dashboard updated.');
                }
                return res;
              }}
              onStartSaleForRetailer={(id) =>
                handleNavigate('record-sale', { retailerId: id })
              }
            />
          )}
        </main>
      </div>

      {/* Subtle Floating Toast */}
      {toastMessage && (
        <div className="fixed bottom-24 right-4 z-50 flex items-center gap-2.5 rounded-2xl bg-[#111315] px-4 py-3 text-xs font-semibold text-white shadow-2xl ring-1 ring-white/10 lg:bottom-6 lg:right-6">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default App;
