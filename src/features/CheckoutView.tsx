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
const CARD_CHECKOUT_ENDPOINT =
  'https://chainguard-studio-production.up.railway.app/api/v1/tavlo/card-checkout';

interface CheckoutViewProps {
  initialProduct: ProductId;
  initialCompanyName?: string;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  initialProduct,
  initialCompanyName = '',
}) => {
  const { recordProvisioningOrder } = useTavloStore();

  const [engagementMode, setEngagementMode] = useState<EngagementMode>('production_tenant');
  const [product, setProduct] = useState<ProductId>(initialProduct);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [rail, setRail] = useState<PaymentRail>('usdc_instant');
  const [networkId, setNetworkId] = useState<CryptoNetworkId>('base');

  const [companyName, setCompanyName] = useState(initialCompanyName);
  const [workEmail, setWorkEmail] = useState('');
  const [country, setCountry] = useState('United States');
  const [deploymentNotes, setDeploymentNotes] = useState('');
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
  const sprintBaseUsd = meta.setupUsd;
  const sprintDiscountUsd = rail === 'usdc_instant' ? Math.round(sprintBaseUsd * 0.1) : 0;
  const effectiveDueToday =
    engagementMode === 'paid_sprint_setup'
      ? sprintBaseUsd - sprintDiscountUsd
      : pricing.totalDueUsd;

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
    let liveCardUrl: string | undefined = polarUrl;

    if (rail === 'corporate_invoice' && !liveCardUrl) {
      try {
        const cardResp = await fetch(CARD_CHECKOUT_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            company_name: companyName.trim(),
            work_email: workEmail.trim(),
            product,
            amount_usd: effectiveDueToday,
            billing_cycle: cycle,
            engagement_mode: engagementMode,
          }),
        });
        if (cardResp.ok) {
          const cardData = (await cardResp.json()) as { ok?: boolean; purchase_url?: string };
          if (cardData.ok && cardData.purchase_url) {
            liveCardUrl = cardData.purchase_url;
          }
        }
      } catch {
        // Fallback to manual invoice confirmation below
      }
    }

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
            engagementMode === 'paid_sprint_setup'
              ? `48H TURNKEY SETUP DEPOSIT ($${effectiveDueToday} USD) | Product: ${meta.name} | Rail: ${rail} ${
                  rail === 'usdc_instant'
                    ? `(${networkId.toUpperCase()} TX: ${txHash.trim() || 'pending'})`
                    : '(Corporate Invoice)'
                } | Notes: ${deploymentNotes.trim() || 'Full CSV/PDF migration'}`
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

    // Mirror checkout order directly into private TAVLO Inbox so it is read and replied via email
    try {
      await fetch('/api/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'checkout',
          companyName: companyName.trim(),
          workEmail: workEmail.trim(),
          product,
          country,
          engagementMode,
          totalUsd: effectiveDueToday,
          backendOrderId,
          txHash: rail === 'usdc_instant' ? txHash.trim() || 'pending' : undefined,
          message: `Cycle: ${cycle} | Rail: ${rail} | Notes: ${
            deploymentNotes.trim() || 'Full CSV/PDF migration'
          }`,
        }),
      });
    } catch {
      // Non-blocking fallback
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
      network: rail === 'usdc_instant' ? networkId : undefined,
      txHash: rail === 'usdc_instant' ? txHash.trim() || 'PENDING-VERIFICATION' : undefined,
      cardCheckoutUrl: liveCardUrl,
      deploymentNotes: deploymentNotes.trim() || undefined,
      totalUsd: effectiveDueToday,
    });

    setSubmitting(false);
    setCompletedOrder(created);

    if (rail === 'corporate_invoice' && liveCardUrl) {
      window.open(liveCardUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const buildOnboardingMailto = (order: ProvisioningOrder) => {
    const modeTag =
      order.engagementMode === 'paid_sprint_setup'
        ? '48h Turnkey Setup'
        : 'Tenant Provisioning';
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
        order.engagementMode === 'paid_sprint_setup'
          ? `48h Turnkey Setup & Migration ($${order.totalUsd} USD)`
          : `Full Production Tenant (${order.cycle} · $${order.totalUsd} USD)`
      }${order.deploymentNotes ? `\nMigration Notes: ${order.deploymentNotes}` : ''}${
        order.txHash ? `\nTransaction Hash (${order.network?.toUpperCase()}): ${order.txHash}` : ''
      }\n\nAttach your current CSV / sample PDFs to this reply for 24-48h white-glove tenant setup.`
    );
    return `mailto:ezequiellich44@gmail.com?subject=${subject}&body=${body}`;
  };

  return (
    <div className="py-10 pb-24 space-y-10">
      <div className="border-b border-fog pb-6 space-y-2">
        <p className="font-mono text-xs text-slate">Dedicated tenant licensing & 48h deployment</p>
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">
          Deploy your dedicated TAVLO production tenant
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
                {completedOrder.rail === 'usdc_instant'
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
                {completedOrder.engagementMode === 'paid_sprint_setup'
                  ? '48h Turnkey Setup'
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
            {completedOrder.cardCheckoutUrl && (
              <a
                href={completedOrder.cardCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-ink text-paper px-5 py-3 text-xs font-medium inline-flex items-center gap-2 hover:bg-ink/90"
              >
                <span>Pay ${completedOrder.totalUsd.toLocaleString('en-US')} by Card / Apple Pay →</span>
              </a>
            )}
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
            {/* Step 0: Production Tenant vs 48h Turnkey Setup Deposit */}
            <div className="bg-surface border border-fog p-6 space-y-4">
              <p className="font-mono text-xs text-slate">01 / Choose deployment license</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                        engagementMode === 'production_tenant' ? 'text-signal' : 'text-signal-deep'
                      }`}
                    >
                      Monthly / Annual
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1 ${
                      engagementMode === 'production_tenant' ? 'text-paper/75' : 'text-slate'
                    }`}
                  >
                    Immediate production launch with full roster import, custom subdomain, and live
                    portals.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setEngagementMode('paid_sprint_setup')}
                  className={`p-4 text-left border transition-colors ${
                    engagementMode === 'paid_sprint_setup'
                      ? 'border-ink bg-ink text-paper'
                      : 'border-fog bg-paper text-ink hover:border-ink'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">48h turnkey setup</span>
                    <span
                      className={`font-mono text-[11px] ${
                        engagementMode === 'paid_sprint_setup' ? 'text-signal' : 'text-slate'
                      }`}
                    >
                      ${meta.setupUsd} flat kickoff
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1 ${
                      engagementMode === 'paid_sprint_setup' ? 'text-paper/75' : 'text-slate'
                    }`}
                  >
                    Dedicated 48h engineering setup & CSV/PDF migration before monthly billing begins.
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
                        ${p.monthlyUsd}/mo · ${p.setupUsd} setup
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
                    value={deploymentNotes}
                    onChange={(e) => setDeploymentNotes(e.target.value)}
                    placeholder="e.g., 35 subcontractors in Excel / Procore"
                    className="w-full bg-paper border border-fog px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Production Billing Cadence & Settlement Rail */}
            {engagementMode === 'production_tenant' && (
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
                        Save 17% + setup waived
                      </span>
                    </div>
                    <p className="text-xs text-slate mt-1">
                      ${(meta.monthlyUsd * 10).toLocaleString('en-US')}/yr · Waives the $499
                      migration fee
                    </p>
                  </button>
                </div>
              </div>
            )}

            <div className="bg-surface border border-fog p-6 space-y-5">
              <p className="font-mono text-xs text-slate">
                {engagementMode === 'production_tenant'
                  ? '05 / International settlement rail'
                  : '04 / International settlement rail'}
              </p>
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
                      ? `Confirm $${effectiveDueToday.toLocaleString('en-US')} settlement & provision tenant`
                      : `Generate $${effectiveDueToday.toLocaleString('en-US')} commercial invoice & start onboarding`}
                  </button>
                </div>
          </form>

          {/* Right Order Summary — Focal Open Corner */}
          <aside className="lg:col-span-5 bg-ink text-paper p-6 sm:p-8 open-corner-lg space-y-6">
            <div className="border-b border-white/15 pb-4">
              <p className="font-mono text-xs text-paper/60">Provisioning summary</p>
              <h2 className="text-xl font-semibold mt-1">{meta.name}</h2>
              <p className="text-xs text-paper/70 mt-1">{meta.tagline}</p>
            </div>

            {engagementMode === 'paid_sprint_setup' ? (
              <div className="space-y-3 font-mono text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-paper/70">48h white-glove data migration & setup</span>
                  <span>${sprintBaseUsd.toLocaleString('en-US')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-paper/70">Monthly license (starts after go-live)</span>
                  <span>${meta.monthlyUsd}/mo</span>
                </div>
                {sprintDiscountUsd > 0 && (
                  <div className="flex justify-between text-signal">
                    <span>10% direct USDC/treasury discount</span>
                    <span>-${sprintDiscountUsd.toLocaleString('en-US')}</span>
                  </div>
                )}
                <div className="border-t border-white/15 pt-3 flex justify-between text-base font-semibold text-paper">
                  <span>Total due today</span>
                  <span>${effectiveDueToday.toLocaleString('en-US')} USD</span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 font-mono text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-paper/70">
                    {cycle === 'annual' ? 'Annual license (12 mos)' : 'Monthly subscription'}
                  </span>
                  <span>${pricing.subscriptionUsd.toLocaleString('en-US')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-paper/70">48h white-glove data migration</span>
                  <span>
                    {pricing.setupUsd === 0
                      ? 'WAIVED (Annual)'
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
                  <span>${effectiveDueToday.toLocaleString('en-US')} USD</span>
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

            <div className="border border-signal/60 bg-white/[0.03] p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-signal uppercase">
                  For Agencies & Developers
                </span>
                <span className="font-mono text-xs font-semibold text-paper">$99 One-Time</span>
              </div>
              <p className="font-semibold text-paper">
                Commercial White-Label Multi-Tenant Resale License
              </p>
              <p className="text-paper/75 leading-relaxed">
                Rebrand and deploy Shield, Fleet, and Intake (with PostgreSQL RLS migrations & CSV
                engine) for unlimited commercial client projects. Instant on-chain license key via
                MetaMask, Phantom, or QR.
              </p>
              <a
                href="https://chainguard-studio-production.up.railway.app/paygate/pay?merchant=0x4Ed4D0750453C027FA8398067d5af980Bcc9B6eD&amount=99&network=base&title=TAVLO+v2.3+Commercial+White-Label+Agency+License&issue_pass=1&billing_days=3650"
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center bg-signal text-white py-2.5 px-3 font-medium hover:bg-signal-deep transition-colors"
              >
                Buy White-Label Agency License ($99 Instant Unlock) →
              </a>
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
