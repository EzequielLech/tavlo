import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, CheckCircle2, Copy, Mail, Printer } from 'lucide-react';
import { PRODUCT_CATALOG, computeCheckoutPricing } from '../lib/engine';
import { CRYPTO_SETTLEMENT_NETWORKS } from '../lib/seedData';
import {
  BillingCycle,
  CryptoNetworkId,
  EngagementMode,
  PaymentRail,
  ProductId,
  ProvisioningOrder,
} from '../lib/types';
import { useTavloStore } from '../lib/useTavloStore';

const BACKEND_INTAKE_ENDPOINT =
  'https://chainguard-studio-production.up.railway.app/api/v1/paygate/b2b-order';

interface CheckoutViewProps {
  initialProduct: ProductId;
  initialCompanyName?: string;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  initialProduct,
  initialCompanyName = '',
}) => {
  const { recordProvisioningOrder } = useTavloStore();

  const [engagementMode, setEngagementMode] = useState<EngagementMode>('pilot_14d');
  const [product, setProduct] = useState<ProductId>(initialProduct);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [rail, setRail] = useState<PaymentRail>('usdc_instant');
  const [networkId, setNetworkId] = useState<CryptoNetworkId>('base');

  const [companyName, setCompanyName] = useState(initialCompanyName);
  const [workEmail, setWorkEmail] = useState('');
  const [country, setCountry] = useState('United States');
  const [pilotNotes, setPilotNotes] = useState('');
  const [txHash, setTxHash] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [completedOrder, setCompletedOrder] = useState<ProvisioningOrder | null>(null);

  useEffect(() => {
    setProduct(initialProduct);
  }, [initialProduct]);

  useEffect(() => {
    if (initialCompanyName && !companyName) {
      setCompanyName(initialCompanyName);
    }
  }, [initialCompanyName, companyName]);

  const activeNetwork =
    CRYPTO_SETTLEMENT_NETWORKS.find((n) => n.id === networkId) ?? CRYPTO_SETTLEMENT_NETWORKS[0];
  const pricing = computeCheckoutPricing(product, cycle, rail);
  const meta = PRODUCT_CATALOG[product];
  const effectiveDueToday = engagementMode === 'pilot_14d' ? 0 : pricing.totalDueUsd;

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(activeNetwork.address, {
      margin: 1,
      width: 164,
      color: { dark: '#0A0A0B', light: '#FBFAF6' },
    })
      .then((url) => {
        if (mounted) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [activeNetwork.address]);

  const handleCopyAddress = () => {
    navigator.clipboard?.writeText(activeNetwork.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !workEmail.trim()) return;
    setSubmitting(true);

    const polarUrl = import.meta.env.VITE_POLAR_CHECKOUT_URL as string | undefined;
    let backendOrderId: string | undefined;

    // Persist lead / provisioning request directly to live backend SQLite ledger + owner Telegram alert
    try {
      const resp = await fetch(BACKEND_INTAKE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          package_id: 'custom_499',
          client_name: `[TAVLO ${meta.name}] ${companyName.trim()}`,
          contact_handle: workEmail.trim(),
          project_url: country,
          requirements:
            engagementMode === 'pilot_14d'
              ? `14-DAY PILOT ($0 TODAY) | Product: ${meta.name} | Notes: ${
                  pilotNotes.trim() || 'Migrate initial 3-5 records'
                }`
              : `PRODUCTION TENANT ($${pricing.totalDueUsd} USD) | Cycle: ${cycle} | Rail: ${rail} ${
                  rail === 'usdc_instant'
                    ? `(${networkId.toUpperCase()} TX: ${txHash.trim() || 'pending'})`
                    : '(Corporate Invoice)'
                }`,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { order?: { order_id?: string } };
        backendOrderId = data.order?.order_id;
      }
    } catch {
      // Fallback cleanly to local + email confirmation if offline
    }

    const created = recordProvisioningOrder({
      backendOrderId,
      engagementMode,
      companyName: companyName.trim(),
      workEmail: workEmail.trim(),
      country,
      product,
      cycle,
      rail,
      network:
        engagementMode === 'production_tenant' && rail === 'usdc_instant' ? networkId : undefined,
      txHash:
        engagementMode === 'production_tenant' && rail === 'usdc_instant'
          ? txHash.trim() || 'PENDING-VERIFICATION'
          : undefined,
      pilotNotes: pilotNotes.trim() || undefined,
      totalUsd: effectiveDueToday,
    });

    setSubmitting(false);
    setCompletedOrder(created);

    if (engagementMode === 'production_tenant' && rail === 'corporate_invoice' && polarUrl) {
      window.open(polarUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const buildOnboardingMailto = (order: ProvisioningOrder) => {
    const modeTag = order.engagementMode === 'pilot_14d' ? '14-Day Pilot' : 'Tenant Provisioning';
    const subject = encodeURIComponent(
      `[TAVLO ${modeTag} ${order.backendOrderId || order.id}] ${
        PRODUCT_CATALOG[order.product].name
      } — ${order.companyName}`
    );
    const body = encodeURIComponent(
      `Reference: ${order.backendOrderId || order.id}\nCompany: ${order.companyName}\nCountry: ${
        order.country
      }\nWork Email: ${order.workEmail}\nSystem: ${
        PRODUCT_CATALOG[order.product].name
      }\nEngagement: ${
        order.engagementMode === 'pilot_14d'
          ? '14-Day Free Pilot ($0 today — migrating initial 3-5 records)'
          : `Full Production Tenant (${order.cycle} · $${order.totalUsd} USD)`
      }${order.pilotNotes ? `\nMigration Notes: ${order.pilotNotes}` : ''}${
        order.txHash ? `\nTransaction Hash (${order.network?.toUpperCase()}): ${order.txHash}` : ''
      }\n\nAttach your current CSV / sample PDFs to this reply for 24-48h white-glove tenant setup.`
    );
    return `mailto:ezequiellich44@gmail.com?subject=${subject}&body=${body}`;
  };

  return (
    <div className="py-10 pb-24 space-y-10">
      <div className="border-b border-fog pb-6 space-y-2">
        <p className="font-mono text-xs text-slate">Pilot sandbox & dedicated tenant provisioning</p>
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">
          Start a 14-day pilot or deploy a full production tenant
        </h1>
        <p className="text-sm text-slate max-w-2xl">
          Every TAVLO workspace runs inside an isolated PostgreSQL Row-Level Security boundary and
          includes white-glove import of your existing spreadsheets or forms.
        </p>
      </div>

      {completedOrder ? (
        <div className="bg-surface border border-ink p-6 sm:p-10 open-corner-lg max-w-3xl space-y-6">
          <div className="flex items-start justify-between border-b border-fog pb-5 gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-900 bg-emerald-700/10 border border-emerald-700/30 px-2.5 py-1 mb-2">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>
                  Recorded on TAVLO engineering desk (
                  {completedOrder.backendOrderId || completedOrder.id})
                </span>
              </div>
              <h2 className="text-2xl font-semibold mt-1">
                {completedOrder.engagementMode === 'pilot_14d'
                  ? '14-day pilot sandbox queued — Zero payment due today'
                  : completedOrder.rail === 'usdc_instant'
                  ? 'Treasury settlement logged — Tenant provisioning queued'
                  : 'Commercial invoice issued — Ready for card / ACH settlement'}
              </h2>
            </div>
            <span className="bg-ink text-paper font-mono text-xs px-3 py-1 shrink-0">
              TAVLO STUDIO
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
            <div className="space-y-1">
              <p className="font-mono text-xs text-slate">Organization</p>
              <p className="font-semibold text-ink">{completedOrder.companyName}</p>
              <p className="text-xs text-slate">
                {completedOrder.workEmail} · {completedOrder.country}
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-mono text-xs text-slate">Selected configuration</p>
              <p className="font-semibold text-ink">
                {PRODUCT_CATALOG[completedOrder.product].name} ·{' '}
                {completedOrder.engagementMode === 'pilot_14d'
                  ? '14-Day Pilot'
                  : completedOrder.cycle}
              </p>
              <p className="font-mono text-xs text-slate">
                Due today: ${completedOrder.totalUsd.toLocaleString('en-US')} USD
              </p>
            </div>
          </div>

          <p className="text-xs text-slate leading-relaxed bg-paper border border-fog p-4">
            Your request has already been logged in our provisioning queue for{' '}
            <strong className="text-ink">{completedOrder.workEmail}</strong>. To attach your initial
            CSV or sample ACORD 25 / consent PDF right away, click below or email{' '}
            <span className="font-mono text-ink">ezequiellich44@gmail.com</span>.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1 no-print">
            <a
              href={buildOnboardingMailto(completedOrder)}
              className="bg-signal text-white px-5 py-3 text-xs font-medium inline-flex items-center gap-2 hover:bg-signal-deep"
            >
              <Mail className="w-4 h-4" strokeWidth={1.5} />
              <span>Attach initial CSV / PDFs via email</span>
            </a>
            <button
              onClick={() => window.print()}
              className="border border-ink bg-surface px-4 py-3 text-xs font-medium inline-flex items-center gap-2 hover:bg-fog/40"
            >
              <Printer className="w-4 h-4" strokeWidth={1.5} />
              <span>Print confirmation / invoice PDF</span>
            </button>
            <button
              onClick={() => setCompletedOrder(null)}
              className="text-xs text-slate underline px-2"
            >
              Edit details
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Configuration Form */}
          <form onSubmit={handleSubmitOrder} className="lg:col-span-7 space-y-6">
            {/* Step 0: Pilot vs Full Production Tenant */}
            <div className="bg-surface border border-fog p-6 space-y-4">
              <p className="font-mono text-xs text-slate">01 / Choose onboarding path</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setEngagementMode('pilot_14d')}
                  className={`p-4 text-left border transition-colors ${
                    engagementMode === 'pilot_14d'
                      ? 'border-ink bg-ink text-paper'
                      : 'border-fog bg-paper text-ink hover:border-ink'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">14-day guided pilot</span>
                    <span
                      className={`font-mono text-[11px] ${
                        engagementMode === 'pilot_14d' ? 'text-signal' : 'text-signal-deep'
                      }`}
                    >
                      $0 today
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1 ${
                      engagementMode === 'pilot_14d' ? 'text-paper/75' : 'text-slate'
                    }`}
                  >
                    We load 3–5 of your real subs, fleet units, or clinic protocols in 24h. No card
                    required.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setEngagementMode('production_tenant')}
                  className={`p-4 text-left border transition-colors ${
                    engagementMode === 'production_tenant'
                      ? 'border-ink bg-ink text-paper'
                      : 'border-fog bg-paper text-ink hover:border-ink'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">Full production tenant</span>
                    <span
                      className={`font-mono text-[11px] ${
                        engagementMode === 'production_tenant' ? 'text-signal' : 'text-slate'
                      }`}
                    >
                      48h full migration
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1 ${
                      engagementMode === 'production_tenant' ? 'text-paper/75' : 'text-slate'
                    }`}
                  >
                    Complete roster import, custom subdomain, and active external portals.
                  </p>
                </button>
              </div>
            </div>

            {/* Step 1: Select System */}
            <div className="bg-surface border border-fog p-6 space-y-4">
              <p className="font-mono text-xs text-slate">02 / Select vertical operating system</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(['shield', 'fleet', 'intake'] as ProductId[]).map((pid) => {
                  const p = PRODUCT_CATALOG[pid];
                  const active = product === pid;
                  return (
                    <button
                      type="button"
                      key={pid}
                      onClick={() => setProduct(pid)}
                      className={`p-4 text-left border transition-colors ${
                        active
                          ? 'border-ink bg-ink text-paper'
                          : 'border-fog bg-paper text-ink hover:border-ink'
                      }`}
                    >
                      <p className="text-sm font-semibold">{p.name}</p>
                      <p
                        className={`font-mono text-xs mt-1 tabular-nums ${
                          active ? 'text-paper/75' : 'text-slate'
                        }`}
                      >
                        ${p.monthlyUsd}/mo after pilot
                      </p>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate">{meta.unitLimitLabel}</p>
            </div>

            {/* Organization Details */}
            <div className="bg-surface border border-fog p-6 space-y-4">
              <p className="font-mono text-xs text-slate">03 / Organization & contact details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Legal company name</label>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Apex Commercial Builders LLC"
                    className="w-full bg-paper border border-fog px-3.5 py-2.5 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Work email</label>
                  <input
                    type="email"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="ops@apexbuilders.com"
                    className="w-full bg-paper border border-fog px-3.5 py-2.5 text-sm"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Operating jurisdiction</label>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full bg-paper border border-fog px-3.5 py-2.5 text-sm"
                  >
                    <option>United States</option>
                    <option>United Kingdom</option>
                    <option>Canada</option>
                    <option>Australia</option>
                    <option>European Union</option>
                    <option>Other International</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Current tracking method / roster size
                  </label>
                  <input
                    value={pilotNotes}
                    onChange={(e) => setPilotNotes(e.target.value)}
                    placeholder="e.g., 35 subcontractors in Excel / Procore"
                    className="w-full bg-paper border border-fog px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              {engagementMode === 'pilot_14d' && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-signal text-white py-3.5 text-sm font-medium hover:bg-signal-deep transition-colors disabled:opacity-60 mt-2"
                >
                  {submitting
                    ? 'Registering pilot workspace...'
                    : `Request 14-day ${meta.name} pilot ($0 today)`}
                </button>
              )}
            </div>

            {/* Production Billing Cadence & Settlement Rail */}
            {engagementMode === 'production_tenant' && (
              <>
                <div className="bg-surface border border-fog p-6 space-y-4">
                  <p className="font-mono text-xs text-slate">04 / Commitment & setup waiver</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setCycle('monthly')}
                      className={`p-4 text-left border ${
                        cycle === 'monthly'
                          ? 'border-ink bg-paper'
                          : 'border-fog bg-surface hover:border-ink'
                      }`}
                    >
                      <p className="text-sm font-semibold">Monthly subscription</p>
                      <p className="text-xs text-slate mt-1">
                        ${meta.monthlyUsd}/mo + ${meta.setupUsd} one-time 48h white-glove migration
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCycle('annual')}
                      className={`p-4 text-left border ${
                        cycle === 'annual'
                          ? 'border-ink bg-paper'
                          : 'border-fog bg-surface hover:border-ink'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold">Annual license</p>
                        <span className="font-mono text-[11px] text-signal-deep">
                          2 months free + $0 setup
                        </span>
                      </div>
                      <p className="text-xs text-slate mt-1">
                        ${(meta.monthlyUsd * 10).toLocaleString('en-US')}/yr · Waives the $499
                        migration fee
                      </p>
                    </button>
                  </div>
                </div>

                <div className="bg-surface border border-fog p-6 space-y-5">
                  <p className="font-mono text-xs text-slate">05 / International settlement rail</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRail('usdc_instant')}
                      className={`p-4 text-left border ${
                        rail === 'usdc_instant'
                          ? 'border-ink bg-ink text-paper'
                          : 'border-fog bg-paper text-ink'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">USDC / USDT / BTC</span>
                        <span
                          className={`font-mono text-[11px] ${
                            rail === 'usdc_instant' ? 'text-signal' : 'text-signal-deep'
                          }`}
                        >
                          Save 10%
                        </span>
                      </div>
                      <p
                        className={`text-xs mt-1 ${
                          rail === 'usdc_instant' ? 'text-paper/75' : 'text-slate'
                        }`}
                      >
                        Instant non-custodial treasury settlement · Immediate tenant activation
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRail('corporate_invoice')}
                      className={`p-4 text-left border ${
                        rail === 'corporate_invoice'
                          ? 'border-ink bg-ink text-paper'
                          : 'border-fog bg-paper text-ink'
                      }`}
                    >
                      <span className="text-sm font-semibold">Corporate Card / ACH Invoice</span>
                      <p
                        className={`text-xs mt-1 ${
                          rail === 'corporate_invoice' ? 'text-paper/75' : 'text-slate'
                        }`}
                      >
                        Merchant-of-Record tax invoice (Visa, Mastercard, Amex, US ACH)
                      </p>
                    </button>
                  </div>

                  {rail === 'usdc_instant' && (
                    <div className="bg-paper border border-fog p-4 space-y-4">
                      <div className="flex flex-wrap gap-2">
                        {CRYPTO_SETTLEMENT_NETWORKS.map((net) => (
                          <button
                            type="button"
                            key={net.id}
                            onClick={() => setNetworkId(net.id)}
                            className={`px-2.5 py-1.5 font-mono text-xs border ${
                              networkId === net.id
                                ? 'bg-ink text-paper border-ink'
                                : 'bg-surface text-ink border-fog hover:border-ink'
                            }`}
                          >
                            {net.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                        {qrDataUrl && (
                          <img
                            src={qrDataUrl}
                            alt="Settlement QR"
                            className="w-28 h-28 border border-fog shrink-0"
                          />
                        )}
                        <div className="space-y-2 flex-1 min-w-0">
                          <p className="font-mono text-xs text-slate">
                            Send exact{' '}
                            <strong className="text-ink">
                              ${pricing.totalDueUsd.toLocaleString('en-US')} USD
                            </strong>{' '}
                            in {activeNetwork.asset} on {activeNetwork.label}:
                          </p>
                          <div className="flex items-center gap-2 bg-surface border border-fog p-2.5">
                            <code className="font-mono text-xs break-all flex-1">
                              {activeNetwork.address}
                            </code>
                            <button
                              type="button"
                              onClick={handleCopyAddress}
                              className="border border-fog px-2.5 py-1 text-xs font-mono inline-flex items-center gap-1 hover:border-ink shrink-0"
                            >
                              {copied ? (
                                <>
                                  <Check className="w-3 h-3" strokeWidth={1.5} />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" strokeWidth={1.5} />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                          <p className="font-mono text-[11px] text-slate">
                            {activeNetwork.confirmationNote}
                          </p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Transaction hash (paste after sending to expedite instant activation)
                        </label>
                        <input
                          value={txHash}
                          onChange={(e) => setTxHash(e.target.value)}
                          placeholder="0x... or Solana signature"
                          className="w-full bg-surface border border-fog px-3 py-2 text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-signal text-white py-3.5 text-sm font-medium hover:bg-signal-deep transition-colors disabled:opacity-60"
                  >
                    {submitting
                      ? 'Recording tenant order...'
                      : rail === 'usdc_instant'
                      ? `Confirm $${pricing.totalDueUsd.toLocaleString('en-US')} settlement & provision tenant`
                      : `Generate $${pricing.totalDueUsd.toLocaleString('en-US')} commercial invoice & start onboarding`}
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Right Order Summary — Focal Open Corner */}
          <aside className="lg:col-span-5 bg-ink text-paper p-6 sm:p-8 open-corner-lg space-y-6">
            <div className="border-b border-white/15 pb-4">
              <p className="font-mono text-xs text-paper/60">Provisioning summary</p>
              <h2 className="text-xl font-semibold mt-1">{meta.name}</h2>
              <p className="text-xs text-paper/70 mt-1">{meta.tagline}</p>
            </div>

            {engagementMode === 'pilot_14d' ? (
              <div className="space-y-3 font-mono text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-paper/70">14-day private pilot sandbox</span>
                  <span>$0</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-paper/70">Sample migration (3–5 records in 24h)</span>
                  <span className="text-signal">INCLUDED ($0)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-paper/70">Post-pilot flat subscription</span>
                  <span>${meta.monthlyUsd}/mo (optional)</span>
                </div>
                <div className="border-t border-white/15 pt-3 flex justify-between text-base font-semibold text-paper">
                  <span>Total due today</span>
                  <span>$0 USD</span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 font-mono text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-paper/70">
                    {cycle === 'annual' ? 'Annual license (12 mos, 2 free)' : 'Monthly subscription'}
                  </span>
                  <span>${pricing.subscriptionUsd.toLocaleString('en-US')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-paper/70">48h white-glove data migration</span>
                  <span>
                    {pricing.setupUsd === 0
                      ? 'WAIVED ($0)'
                      : `$${pricing.setupUsd.toLocaleString('en-US')}`}
                  </span>
                </div>
                {pricing.discountUsd > 0 && (
                  <div className="flex justify-between text-signal">
                    <span>10% direct USDC/treasury discount</span>
                    <span>-${pricing.discountUsd.toLocaleString('en-US')}</span>
                  </div>
                )}
                <div className="border-t border-white/15 pt-3 flex justify-between text-base font-semibold text-paper">
                  <span>Total due today</span>
                  <span>${pricing.totalDueUsd.toLocaleString('en-US')} USD</span>
                </div>
              </div>
            )}

            <div className="bg-white/[0.04] border border-white/10 p-4 space-y-2 text-xs text-paper/80">
              <p className="font-semibold text-paper">Included in every TAVLO tenant</p>
              <p>1. Dedicated PostgreSQL Row-Level Security organization boundary.</p>
              <p>2. Full CSV/PDF import of your vendor COIs, fleet units, or clinic forms.</p>
              <p>3. Isolated zero-login magic links (`?portal=vendor|dvir|patient`).</p>
              <p>4. Direct senior engineering support — no account-manager layers.</p>
            </div>

            <div className="text-xs text-paper/60 font-mono">
              Direct engineering desk: ezequiellich44@gmail.com
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
