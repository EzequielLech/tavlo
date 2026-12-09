import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { TavloLogo } from './components/TavloMark';
import { CheckoutView } from './features/CheckoutView';
import { FleetView } from './features/FleetView';
import { HomeView } from './features/HomeView';
import { IntakeView } from './features/IntakeView';
import { ShieldView } from './features/ShieldView';
import { ProductId, RouteView } from './lib/types';
import { TavloStoreProvider, useTavloStore } from './lib/useTavloStore';

function parseLocationRoute(): { view: RouteView; product: ProductId; prospectName: string } {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const queryProduct = params.get('product');
  const prospectName = (params.get('for') || params.get('company') || '').trim();
  const validProduct: ProductId =
    queryProduct === 'fleet' || queryProduct === 'intake' || queryProduct === 'shield'
      ? queryProduct
      : 'shield';

  if (path === '/shield') return { view: 'shield', product: 'shield', prospectName };
  if (path === '/fleet') return { view: 'fleet', product: 'fleet', prospectName };
  if (path === '/intake') return { view: 'intake', product: 'intake', prospectName };
  if (path === '/checkout') return { view: 'checkout', product: validProduct, prospectName };
  return { view: 'home', product: validProduct, prospectName };
}

const TavloShell: React.FC = () => {
  const { resetDemoWorkspace } = useTavloStore();
  const initial = parseLocationRoute();
  const [view, setView] = useState<RouteView>(initial.view);
  const [checkoutProduct, setCheckoutProduct] = useState<ProductId>(initial.product);
  const [prospectName, setProspectName] = useState<string>(initial.prospectName);

  useEffect(() => {
    const onPop = () => {
      const next = parseLocationRoute();
      setView(next.view);
      setCheckoutProduct(next.product);
      setProspectName(next.prospectName);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (nextView: RouteView, product?: ProductId) => {
    const targetProduct =
      product ??
      (nextView === 'fleet' || nextView === 'intake' || nextView === 'shield'
        ? nextView
        : checkoutProduct);
    setView(nextView);
    if (product) setCheckoutProduct(product);

    const qs = new URLSearchParams();
    if (nextView === 'checkout') qs.set('product', targetProduct);
    if (prospectName) qs.set('for', prospectName);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';

    const url = nextView === 'home' ? `/${suffix}` : `/${nextView}${suffix}`;

    window.history.pushState({}, '', url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      {/* Quiet Chrome Top Navigation — TAVLO Brand Book v2.0 */}
      <header className="border-b border-fog bg-paper/95 sticky top-0 z-40 backdrop-blur-sm no-print">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => navigate('home')}
            className="flex items-center gap-3 focus:outline-none"
            aria-label="TAVLO Home"
          >
            <TavloLogo variant="ink" className="h-7 w-auto" />
          </button>

          <nav className="hidden md:flex items-center gap-1">
            {(
              [
                { id: 'home', label: 'Overview' },
                { id: 'shield', label: '01 Shield (GC COI)' },
                { id: 'fleet', label: '02 Fleet (DOT & PM)' },
                { id: 'intake', label: '03 Intake (Clinics)' },
              ] as { id: RouteView; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`px-3.5 py-2 text-xs font-medium transition-colors ${
                  view === item.id
                    ? 'bg-ink text-paper'
                    : 'text-ink/80 hover:text-ink hover:bg-fog/40'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            {view !== 'home' && view !== 'checkout' && (
              <button
                onClick={resetDemoWorkspace}
                title="Reset interactive workspace data"
                className="border border-fog bg-surface px-2.5 py-2 text-xs font-mono text-slate hover:text-ink hover:border-ink inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="hidden sm:inline">Reset data</span>
              </button>
            )}
            <button
              onClick={() =>
                navigate(
                  'checkout',
                  view === 'fleet' || view === 'intake' || view === 'shield'
                    ? view
                    : checkoutProduct
                )
              }
              className="bg-ink text-paper px-4 py-2 text-xs font-medium hover:bg-ink/90 transition-colors"
            >
              Provision tenant
            </button>
          </div>
        </div>

        {/* Mobile Quick Product Bar */}
        <div className="md:hidden flex border-t border-fog overflow-x-auto px-4 py-1.5 gap-1.5 bg-surface">
          {(
            [
              { id: 'home', label: 'Overview' },
              { id: 'shield', label: 'Shield' },
              { id: 'fleet', label: 'Fleet' },
              { id: 'intake', label: 'Intake' },
            ] as { id: RouteView; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`px-3 py-1 text-xs font-mono shrink-0 ${
                view === item.id ? 'bg-ink text-paper' : 'text-slate'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Personalized Prospect Tenant Banner (?for=Company+Name) */}
      {prospectName && (
        <div className="bg-ink text-paper border-b border-ink no-print">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="w-2 h-2 bg-signal inline-block shrink-0" />
              <span className="font-mono text-paper/70">Prepared preview:</span>
              <span className="font-semibold text-paper">{prospectName}</span>
              <span className="hidden sm:inline text-paper/65">
                · Ready for 48h white-glove tenant migration
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() =>
                  navigate(
                    'checkout',
                    view === 'fleet' || view === 'intake' || view === 'shield'
                      ? view
                      : checkoutProduct
                  )
                }
                className="bg-signal text-white px-3 py-1 text-xs font-medium hover:bg-signal-deep transition-colors"
              >
                Activate {prospectName} tenant
              </button>
              <button
                onClick={() => {
                  setProspectName('');
                  const url = view === 'home' ? '/' : `/${view}`;
                  window.history.replaceState({}, '', url);
                }}
                className="font-mono text-[11px] text-paper/60 hover:text-paper"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container (1280px max content per TAVLO Brand Book Section 09) */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6">
        {view === 'home' && <HomeView onNavigate={navigate} />}
        {view === 'shield' && <ShieldView onNavigate={navigate} />}
        {view === 'fleet' && <FleetView onNavigate={navigate} />}
        {view === 'intake' && <IntakeView onNavigate={navigate} />}
        {view === 'checkout' && (
          <CheckoutView initialProduct={checkoutProduct} initialCompanyName={prospectName} />
        )}
      </main>

      {/* Quiet Official Footer */}
      <footer className="border-t border-fog bg-surface py-10 no-print">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <TavloLogo variant="ink" markOnly className="h-6 w-6" />
            <div>
              <p className="text-xs font-semibold text-ink">
                TAVLO — Focused operational software
              </p>
              <p className="font-mono text-[11px] text-slate">
                One problem. One product. Done properly · Worldwide remote delivery
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono text-xs text-slate">
            <button onClick={() => navigate('shield')} className="hover:text-ink">
              /shield
            </button>
            <button onClick={() => navigate('fleet')} className="hover:text-ink">
              /fleet
            </button>
            <button onClick={() => navigate('intake')} className="hover:text-ink">
              /intake
            </button>
            <button onClick={() => navigate('checkout')} className="hover:text-ink">
              /checkout
            </button>
            <a
              href="https://www.instagram.com/tavlohq/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink"
            >
              @tavlohq
            </a>
            <a href="mailto:ezequiellich44@gmail.com" className="text-ink underline">
              ezequiellich44@gmail.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <TavloStoreProvider>
      <TavloShell />
    </TavloStoreProvider>
  );
}
