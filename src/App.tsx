import { useState } from 'react';
import { RotateCcw, CheckCircle2 } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { RecordSaleView } from './components/RecordSaleView';
import { RetailersView } from './components/RetailersView';
import { useStore } from './hooks/useStore';
import type { NavTab } from './types';

export function App() {
  const store = useStore();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [inventoryInitialFilter, setInventoryInitialFilter] = useState<string>('all');
  const [saleRetailerId, setSaleRetailerId] = useState<string | undefined>(undefined);
  const [retailerLedgerId, setRetailerLedgerId] = useState<string | undefined>(undefined);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmReset = () => {
    store.resetDemoData();
    setResetModalOpen(false);
    setSearchQuery('');
    setInventoryInitialFilter('all');
    setSaleRetailerId(undefined);
    setRetailerLedgerId(undefined);
    showToast('Bewaji Hub demo data restored to default wholesale stock & sales.');
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#111315]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        onResetDemo={() => setResetModalOpen(true)}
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
              onRestockProduct={(id, addQty) => {
                const target = store.products.find((p) => p.id === id);
                store.restockProduct(id, addQty);
                const unit = target?.unit ?? 'carton';
                const label = addQty === 1 ? unit : `${unit}s`;
                showToast(`Restocked +${addQty} ${label} successfully.`);
              }}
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

      {/* Reset Demo Data Confirmation Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setResetModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <RotateCcw className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-[#111315]">
              Reset Demo Data?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              This will restore the default Bewaji Hub wholesale provision inventory,
              retailers, credit balances, and sample sales in your browser&apos;s
              localStorage.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-700"
              >
                Yes, Reset Data
              </button>
            </div>
          </div>
        </div>
      )}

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
