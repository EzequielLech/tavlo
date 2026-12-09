import React from 'react';
import { ArrowRight, ArrowUpRight, Check, ShieldAlert, Truck, ClipboardCheck } from 'lucide-react';
import {
  PRODUCT_CATALOG,
  evaluateClinicVisitReadiness,
  evaluateFleetAssetHealth,
  evaluateSubcontractorCompliance,
} from '../lib/engine';
import { ProductId, RouteView } from '../lib/types';
import { useTavloStore } from '../lib/useTavloStore';

interface HomeViewProps {
  onNavigate: (view: RouteView, product?: ProductId) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate }) => {
  const { subs, assets, visits } = useTavloStore();

  const heldPayAppsUsd = subs.reduce((acc, s) => {
    const ev = evaluateSubcontractorCompliance(s);
    return ev.status === 'HOLD_PAY_APP' ? acc + s.pendingPayAppUsd : acc;
  }, 0);

  const attentionUnits = assets.filter(
    (a) => evaluateFleetAssetHealth(a).status !== 'IN_SERVICE'
  ).length;

  const clearedChairs = visits.filter(
    (v) => evaluateClinicVisitReadiness(v).status === 'READY_FOR_CHAIR'
  ).length;

  const cards: {
    id: ProductId;
    icon: React.ReactNode;
    liveMetricLabel: string;
    liveMetricValue: string;
    capabilities: string[];
  }[] = [
    {
      id: 'shield',
      icon: <ShieldAlert className="w-4 h-4 text-slate" strokeWidth={1.5} />,
      liveMetricLabel: 'Uninsured pay apps currently gated',
      liveMetricValue: `$${heldPayAppsUsd.toLocaleString('en-US')}`,
      capabilities: [
        'ACORD 25 General Liability ($1M/$2M) & Workers Comp date gate',
        'Automatic Pay-App Release Hold when W-9 or Additional Insured lapses',
        'Zero-login Subcontractor Self-Serve COI upload link',
        'One-click insurance carrier audit packet (CSV & print ledger)',
      ],
    },
    {
      id: 'fleet',
      icon: <Truck className="w-4 h-4 text-slate" strokeWidth={1.5} />,
      liveMetricLabel: 'Units flagged for PM or DVIR lockout',
      liveMetricValue: `${attentionUnits} of ${assets.length}`,
      capabilities: [
        'Dual tracking by odometer miles (trucks) and engine hours (excavators/skid steers)',
        '60-second mobile Driver Pre-Trip DVIR walkaround with automatic unit lockout',
        'Defect-to-shop work order pipeline with parts & labor cost tracking',
        'Roadside & terminal DOT annual inspection readiness packet',
      ],
    },
    {
      id: 'intake',
      icon: <ClipboardCheck className="w-4 h-4 text-slate" strokeWidth={1.5} />,
      liveMetricLabel: 'Today chairs cleared before arrival',
      liveMetricValue: `${clearedChairs} of ${visits.length}`,
      capabilities: [
        'Real-time Chair Readiness board (consents, contraindications, deposits)',
        'Patient mobile clearance with red-flag medication screener & canvas e-signature',
        'Prepaid multi-session treatment package & deferred revenue ledger',
        'Injectable/consumable lot & batch tracking per procedure',
      ],
    },
  ];

  return (
    <div className="space-y-20 pb-20">
      {/* Asymmetric Split Hero â€” TAVLO Brand Book v2.0 */}
      <section className="pt-10 md:pt-16 border-b border-fog pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2 h-2 bg-signal" />
              <span className="font-mono text-xs text-slate">
                Independent product company Â· Dedicated multi-tenant systems
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-semibold tracking-[-0.03em] leading-[1.02] text-ink">
              Operational software for <span className="text-signal-deep">high-liability</span> work
            </h1>

            <p className="text-base sm:text-lg text-slate leading-relaxed max-w-xl">
              TAVLO builds and runs focused systems of record for businesses where one missed
              certificate, failed DOT inspection, or unscreened patient costs thousands. Live in 48
              hours with white-glove data migration.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                onClick={() => onNavigate('shield')}
                className="bg-ink text-paper px-6 py-3.5 text-sm font-medium inline-flex items-center gap-2.5 hover:bg-ink/90 transition-colors"
              >
                <span>Open live workspaces</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <button
                onClick={() => onNavigate('checkout', 'shield')}
                className="border border-ink text-ink bg-surface px-6 py-3.5 text-sm font-medium hover:bg-fog/40 transition-colors"
              >
                Start 14-day pilot ($0 today)
              </button>
            </div>
          </div>

          {/* One Focal Open-Corner Instrument Console */}
          <div className="lg:col-span-6">
            <div className="bg-ink text-paper p-6 sm:p-8 open-corner-lg border border-ink">
              <div className="flex items-center justify-between border-b border-white/15 pb-4 mb-6">
                <div>
                  <p className="font-mono text-xs text-paper/60">Live production environments</p>
                  <p className="text-lg font-medium text-paper mt-0.5">
                    Three vertical operating systems Â· Interactive now
                  </p>
                </div>
                <span className="bg-signal text-white font-mono text-xs px-2.5 py-1">
                  48h onboarding
                </span>
              </div>

              <div className="space-y-3">
                {(['shield', 'fleet', 'intake'] as ProductId[]).map((pid, idx) => {
                  const prod = PRODUCT_CATALOG[pid];
                  return (
                    <button
                      key={pid}
                      onClick={() => onNavigate(pid)}
                      className="w-full text-left bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-4 transition-colors group flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-paper/50">0{idx + 1}</span>
                          <span className="text-sm font-semibold text-paper">{prod.name}</span>
                          <span className="font-mono text-xs text-paper/60">
                            Â· ${prod.monthlyUsd}/mo
                          </span>
                        </div>
                        <p className="text-xs text-paper/70 leading-relaxed">{prod.tagline}</p>
                      </div>
                      <span className="font-mono text-xs text-paper/70 group-hover:text-signal inline-flex items-center gap-1 shrink-0 pt-0.5">
                        Launch
                        <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-white/15 mt-6 pt-5">
                <div>
                  <p className="font-mono text-[11px] text-paper/55">Isolation</p>
                  <p className="text-sm font-medium text-paper mt-0.5">PostgreSQL RLS</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-paper/55">Migration</p>
                  <p className="text-sm font-medium text-paper mt-0.5">CSV / PDF import</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-paper/55">Settlement</p>
                  <p className="text-sm font-medium text-paper mt-0.5">USDC (-10%) or Card</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product Suite Section */}
      <section className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-slate">Product catalog</p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] mt-1">
              One problem. One product. Done properly
            </h2>
          </div>
          <p className="text-sm text-slate max-w-md">
            Test both sides of every workflow right in your browserâ€”admin dispatcher and external
            subcontractor, driver, or patient portalâ€”before provisioning.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {cards.map((card) => {
            const meta = PRODUCT_CATALOG[card.id];
            return (
              <div
                key={card.id}
                className="bg-surface border border-fog p-6 flex flex-col justify-between space-y-6"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-fog pb-4">
                    <span className="font-mono text-xs text-slate">{meta.code}</span>
                    {card.icon}
                  </div>

                  <div>
                    <h3 className="text-xl font-semibold text-ink">{meta.name}</h3>
                    <p className="text-xs text-slate mt-1">{meta.sector}</p>
                  </div>

                  <div className="bg-paper border border-fog p-3.5 flex items-baseline justify-between">
                    <span className="text-xs text-slate">{card.liveMetricLabel}</span>
                    <span className="font-mono text-sm font-medium text-ink tabular-nums">
                      {card.liveMetricValue}
                    </span>
                  </div>

                  <ul className="space-y-2.5">
                    {card.capabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-2.5 text-sm text-ink/85">
                        <Check
                          className="w-4 h-4 text-signal-deep shrink-0 mt-0.5"
                          strokeWidth={1.5}
                        />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-4 pt-4 border-t border-fog">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-2xl font-semibold tabular-nums">
                        ${meta.monthlyUsd}
                      </span>
                      <span className="text-xs text-slate"> / month</span>
                    </div>
                    <span className="font-mono text-xs text-slate">
                      +${meta.setupUsd} white-glove setup
                    </span>
                  </div>

                  <p className="text-xs text-slate leading-relaxed">{meta.roiAnchor}</p>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      onClick={() => onNavigate(card.id)}
                      className="bg-ink text-paper py-2.5 px-3 text-xs font-medium hover:bg-ink/90 transition-colors"
                    >
                      Interactive app
                    </button>
                    <button
                      onClick={() => onNavigate('checkout', card.id)}
                      className="border border-ink text-ink bg-surface py-2.5 px-3 text-xs font-medium hover:bg-fog/40 transition-colors"
                    >
                      14d pilot ($0)
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Why Operators Replace Spreadsheets & Legacy Suites */}
      <section className="border-t border-fog pt-14 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-2">
          <p className="font-mono text-xs text-slate">Deployment standard</p>
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">
            Built for owners who hold the liability
          </h2>
          <p className="text-sm text-slate leading-relaxed pt-1">
            Enterprise vendors lock 15-person companies into $1,800/month annual contracts. DIY
            spreadsheets silently expire before an audit. TAVLO sits cleanly in the middle.
          </p>
        </div>

        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-surface border border-fog p-5 space-y-2">
            <p className="font-mono text-xs text-signal-deep">01 Â· White-glove import</p>
            <p className="text-sm font-semibold text-ink">48-hour data migration</p>
            <p className="text-xs text-slate leading-relaxed">
              Send your current subcontractor sheet, fleet roster, or consent PDFs. Your dedicated
              tenant goes live pre-loaded and verified.
            </p>
          </div>
          <div className="bg-surface border border-fog p-5 space-y-2">
            <p className="font-mono text-xs text-signal-deep">02 Â· Dual-sided portals</p>
            <p className="text-sm font-semibold text-ink">Zero external logins</p>
            <p className="text-xs text-slate leading-relaxed">
              Subcontractors upload COIs, drivers file pre-trip DVIRs, and patients sign consents
              from mobile links without creating passwords.
            </p>
          </div>
          <div className="bg-surface border border-fog p-5 space-y-2">
            <p className="font-mono text-xs text-signal-deep">03 Â· Audit-ready exports</p>
            <p className="text-sm font-semibold text-ink">Strict tenant ownership</p>
            <p className="text-xs text-slate leading-relaxed">
              Row-level isolated PostgreSQL schema with instant CSV and print-formatted audit
              packets whenever an inspector or underwriter asks.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
