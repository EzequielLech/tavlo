import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Plus,
  Printer,
  ShieldAlert,
  Unlock,
  Upload,
} from 'lucide-react';
import { evaluateSubcontractorCompliance } from '../lib/engine';
import { ProductId, RouteView } from '../lib/types';
import { downloadCsvFile, useTavloStore } from '../lib/useTavloStore';

interface ShieldViewProps {
  onNavigate: (view: RouteView, product?: ProductId) => void;
}

export const ShieldView: React.FC<ShieldViewProps> = ({ onNavigate }) => {
  const { subs, addSubcontractor, submitSubcontractorCoi, releaseSubPayApp } = useTavloStore();
  const [portalMode, setPortalMode] = useState<'gc_console' | 'sub_upload'>('gc_console');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);

  // Subcontractor Self-Serve Portal form state
  const [selectedSubId, setSelectedSubId] = useState<string>(subs[1]?.id ?? subs[0]?.id ?? '');
  const [coiGlLimit, setCoiGlLimit] = useState<number>(2_000_000);
  const [coiGlExpiry, setCoiGlExpiry] = useState<string>('2027-11-30');
  const [coiWcExpiry, setCoiWcExpiry] = useState<string>('2027-11-30');
  const [coiW9, setCoiW9] = useState<boolean>(true);
  const [coiAddlInsured, setCoiAddlInsured] = useState<boolean>(true);
  const [coiFileName, setCoiFileName] = useState<string>('ACORD25_Renewed_2027.pdf');
  const [uploadBanner, setUploadBanner] = useState<string>('');

  // New Subcontractor form state
  const [newName, setNewName] = useState('');
  const [newTrade, setNewTrade] = useState('Electrical & Low Voltage');
  const [newEmail, setNewEmail] = useState('');
  const [newLicense, setNewLicense] = useState('');
  const [newProject, setNewProject] = useState('Barton Creek Medical Plaza');
  const [newPayApp, setNewPayApp] = useState(15000);

  const projects = Array.from(new Set(subs.map((s) => s.projectName)));
  const visibleSubs =
    projectFilter === 'ALL' ? subs : subs.filter((s) => s.projectName === projectFilter);

  const evaluations = subs.map((s) => ({
    sub: s,
    eval: evaluateSubcontractorCompliance(s),
  }));

  const heldCount = evaluations.filter((e) => e.eval.status === 'HOLD_PAY_APP').length;
  const expiringCount = evaluations.filter((e) => e.eval.status === 'EXPIRING_SOON').length;
  const verifiedCount = evaluations.filter((e) => e.eval.status === 'VERIFIED').length;
  const gatedDollars = evaluations.reduce(
    (sum, e) => (e.eval.status === 'HOLD_PAY_APP' ? sum + e.sub.pendingPayAppUsd : sum),
    0
  );

  const handleExportAuditCsv = () => {
    downloadCsvFile(
      'tavlo-shield-carrier-audit.csv',
      [
        'Subcontractor',
        'Trade',
        'State License',
        'Project',
        'Compliance Status',
        'GL Limit USD',
        'GL Expiry',
        'WC Expiry',
        'W-9 Verified',
        'Additional Insured',
        'Pending Pay App USD',
        'Audit Notes',
      ],
      subs.map((s) => {
        const ev = evaluateSubcontractorCompliance(s);
        return [
          s.legalName,
          s.trade,
          s.stateLicense,
          s.projectName,
          ev.status,
          s.glLimitUsd,
          s.glExpiry,
          s.wcExpiry,
          s.w9Verified ? 'YES' : 'NO',
          s.additionalInsuredVerified ? 'YES' : 'NO',
          s.pendingPayAppUsd,
          ev.reasons.join(' | '),
        ];
      })
    );
  };

  const handleSubPortalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubId) return;
    submitSubcontractorCoi(selectedSubId, {
      glLimitUsd: coiGlLimit,
      glExpiry: coiGlExpiry,
      wcExpiry: coiWcExpiry,
      w9Verified: coiW9,
      additionalInsuredVerified: coiAddlInsured,
      coiFileName,
    });
    const target = subs.find((s) => s.id === selectedSubId);
    setUploadBanner(
      `Certificate uploaded for ${target?.legalName ?? 'subcontractor'}. GC Pay-App gate recalculated immediately.`
    );
  };

  const handleCreateSub = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addSubcontractor({
      legalName: newName.trim(),
      trade: newTrade.trim(),
      contactEmail: newEmail.trim() || 'compliance@subcontractor.us',
      stateLicense: newLicense.trim() || 'LIC-PENDING',
      projectName: newProject,
      pendingPayAppUsd: Number(newPayApp) || 0,
      w9Verified: false,
      additionalInsuredVerified: false,
      glLimitUsd: 2_000_000,
      glExpiry: '2026-11-15',
      wcExpiry: '2027-04-01',
    });
    setNewName('');
    setNewEmail('');
    setNewLicense('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-8 pb-20 pt-8">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-fog pb-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-signal inline-block" />
            <span className="font-mono text-xs text-slate">
              01 / TAVLO SHIELD Â· Subcontractor COI, W-9 & Pay-App Compliance OS
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.02em]">
            General contractor compliance ledger
          </h1>
          <p className="text-sm text-slate max-w-2xl">
            Automatically holds subcontractor progress payments whenever ACORD 25 General Liability,
            Workers&apos; Compensation, Additional Insured endorsement, or W-9 compliance lapses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <div className="inline-flex border border-ink bg-surface p-0.5">
            <button
              onClick={() => setPortalMode('gc_console')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors ${
                portalMode === 'gc_console' ? 'bg-ink text-paper' : 'text-ink hover:bg-fog/50'
              }`}
            >
              GC compliance console
            </button>
            <button
              onClick={() => {
                setPortalMode('sub_upload');
                setUploadBanner('');
              }}
              className={`px-3.5 py-2 text-xs font-medium transition-colors ${
                portalMode === 'sub_upload' ? 'bg-ink text-paper' : 'text-ink hover:bg-fog/50'
              }`}
            >
              Subcontractor upload link
            </button>
          </div>

          <button
            onClick={() => onNavigate('checkout', 'shield')}
            className="bg-signal text-white px-4 py-2.5 text-xs font-medium hover:bg-signal-deep transition-colors"
          >
            Deploy Shield ($299/mo)
          </button>
        </div>
      </div>

      {portalMode === 'gc_console' ? (
        <>
          {/* 4-Column Stat Strip â€” Focal Open Corner on Gated Dollars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-ink text-paper p-5 open-corner">
              <p className="font-mono text-xs text-paper/60">Pay apps gated by hold</p>
              <p className="text-3xl font-semibold tabular-nums mt-2">
                ${gatedDollars.toLocaleString('en-US')}
              </p>
              <p className="text-xs text-paper/70 mt-2">
                {heldCount} subcontractor{heldCount === 1 ? '' : 's'} blocked until COI renewed
              </p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Verified compliant</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-ink">{verifiedCount}</p>
              <p className="text-xs text-slate mt-2">Cleared for draw release & site entry</p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Expiring within 30 days</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-signal-deep">
                {expiringCount}
              </p>
              <p className="text-xs text-slate mt-2">Automated 30/14/3-day renewal notices queued</p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Estimated audit exposure prevented</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-ink">
                ${Math.round(gatedDollars * 0.18 + heldCount * 7500).toLocaleString('en-US')}
              </p>
              <p className="text-xs text-slate mt-2">Carrier workers-comp back-charge avoidance</p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setProjectFilter('ALL')}
                className={`px-3 py-1.5 text-xs font-mono border ${
                  projectFilter === 'ALL'
                    ? 'bg-ink text-paper border-ink'
                    : 'bg-surface text-slate border-fog hover:border-ink'
                }`}
              >
                All projects ({subs.length})
              </button>
              {projects.map((p) => (
                <button
                  key={p}
                  onClick={() => setProjectFilter(p)}
                  className={`px-3 py-1.5 text-xs font-mono border ${
                    projectFilter === p
                      ? 'bg-ink text-paper border-ink'
                      : 'bg-surface text-slate border-fog hover:border-ink'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleExportAuditCsv}
                className="border border-fog bg-surface px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:border-ink"
              >
                <Download className="w-3.5 h-3.5 text-slate" strokeWidth={1.5} />
                <span>Carrier audit CSV</span>
              </button>
              <button
                onClick={() => window.print()}
                className="border border-fog bg-surface px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:border-ink"
              >
                <Printer className="w-3.5 h-3.5 text-slate" strokeWidth={1.5} />
                <span>Print audit ledger</span>
              </button>
              <button
                onClick={() => setShowAddModal(true)}
                className="bg-ink text-paper px-4 py-2 text-xs font-medium inline-flex items-center gap-2 hover:bg-ink/90"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Add subcontractor</span>
              </button>
            </div>
          </div>

          {/* Subcontractor Compliance Matrix Table */}
          <div className="bg-surface border border-fog overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-fog bg-paper/60 font-mono text-[11px] text-slate">
                  <th className="py-3.5 px-4 font-normal">Subcontractor & trade</th>
                  <th className="py-3.5 px-4 font-normal">Project</th>
                  <th className="py-3.5 px-4 font-normal">GL / WC dates</th>
                  <th className="py-3.5 px-4 font-normal">Endorsements</th>
                  <th className="py-3.5 px-4 font-normal">Status & findings</th>
                  <th className="py-3.5 px-4 font-normal text-right">Pending draw</th>
                  <th className="py-3.5 px-4 font-normal text-right no-print">Pay-app gate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fog text-sm">
                {visibleSubs.map((sub) => {
                  const ev = evaluateSubcontractorCompliance(sub);
                  return (
                    <tr key={sub.id} className="hover:bg-paper/40 align-top">
                      <td className="py-4 px-4">
                        <p className="font-semibold text-ink">{sub.legalName}</p>
                        <p className="text-xs text-slate mt-0.5">
                          {sub.trade} Â· <span className="font-mono">{sub.stateLicense}</span>
                        </p>
                        {sub.coiFileName && (
                          <p className="font-mono text-[11px] text-slate mt-1 inline-flex items-center gap-1">
                            <FileCheck2 className="w-3 h-3" strokeWidth={1.5} />
                            {sub.coiFileName}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-4 text-xs text-ink">{sub.projectName}</td>
                      <td className="py-4 px-4 font-mono text-xs tabular-nums space-y-1">
                        <div>
                          <span className="text-slate">GL:</span> {sub.glExpiry} ($
                          {(sub.glLimitUsd / 1_000_000).toFixed(1)}M)
                        </div>
                        <div>
                          <span className="text-slate">WC:</span> {sub.wcExpiry}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 inline-block ${
                              sub.w9Verified ? 'bg-emerald-700' : 'bg-signal'
                            }`}
                          />
                          <span>IRS W-9: {sub.w9Verified ? 'Verified' : 'Missing'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 inline-block ${
                              sub.additionalInsuredVerified ? 'bg-emerald-700' : 'bg-signal'
                            }`}
                          />
                          <span>
                            Addl Insured: {sub.additionalInsuredVerified ? 'CG 20 10' : 'Missing'}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4 max-w-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-0.5 border ${
                            ev.status === 'HOLD_PAY_APP'
                              ? 'bg-signal/10 text-signal-deep border-signal/40'
                              : ev.status === 'EXPIRING_SOON'
                              ? 'bg-amber-500/10 text-amber-900 border-amber-600/30'
                              : 'bg-emerald-700/10 text-emerald-900 border-emerald-700/30'
                          }`}
                        >
                          {ev.status === 'HOLD_PAY_APP' ? (
                            <ShieldAlert className="w-3 h-3" strokeWidth={1.5} />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} />
                          )}
                          {ev.status.replace(/_/g, ' ')}
                        </span>
                        <ul className="mt-1.5 space-y-0.5 text-xs text-slate">
                          {ev.reasons.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      </td>
                      <td className="py-4 px-4 text-right font-mono text-sm font-medium tabular-nums">
                        {sub.pendingPayAppUsd > 0
                          ? `$${sub.pendingPayAppUsd.toLocaleString('en-US')}`
                          : 'Paid / $0'}
                      </td>
                      <td className="py-4 px-4 text-right no-print space-y-1.5">
                        {ev.canReleasePayApp ? (
                          <button
                            disabled={sub.pendingPayAppUsd === 0}
                            onClick={() => releaseSubPayApp(sub.id)}
                            className="inline-flex items-center gap-1.5 bg-ink text-paper px-3 py-1.5 text-xs font-medium disabled:opacity-35 hover:bg-ink/90"
                          >
                            <Unlock className="w-3.5 h-3.5" strokeWidth={1.5} />
                            <span>
                              {sub.pendingPayAppUsd > 0 ? 'Approve draw' : 'Draw released'}
                            </span>
                          </button>
                        ) : (
                          <div className="space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 bg-paper border border-fog text-slate px-3 py-1.5 text-xs font-mono">
                              <Lock className="w-3.5 h-3.5 text-signal-deep" strokeWidth={1.5} />
                              <span>Locked</span>
                            </span>
                            <div>
                              <button
                                onClick={() => {
                                  setSelectedSubId(sub.id);
                                  setPortalMode('sub_upload');
                                }}
                                className="text-xs text-signal-deep underline font-medium"
                              >
                                Open vendor upload link
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        /* Dual-Sided Subcontractor Self-Serve Upload Portal */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <p className="font-mono text-xs text-signal-deep">External vendor magic-link view</p>
            <h2 className="text-2xl font-semibold">
              Subcontractor COI & W-9 self-serve submission
            </h2>
            <p className="text-sm text-slate leading-relaxed">
              This is the zero-password mobile/desktop portal your subcontractors receive via
              automated email 30, 14, and 3 days before expiryâ€”or immediately when a pay application
              is locked. Submitting a compliant ACORD 25 unlocks the draw in real time.
            </p>
            <div className="bg-surface border border-fog p-5 space-y-2 text-xs text-slate">
              <p className="font-semibold text-ink">Minimum GC project requirements</p>
              <p>1. Commercial General Liability minimum $1,000,000 per occurrence.</p>
              <p>2. Active Statutory Workers&apos; Compensation policy.</p>
              <p>3. Additional Insured endorsement (CG 20 10 & CG 20 37) naming GC.</p>
              <p>4. Signed current-year Form W-9 matching legal entity name.</p>
            </div>
          </div>

          <form
            onSubmit={handleSubPortalSubmit}
            className="lg:col-span-7 bg-surface border border-ink p-6 sm:p-8 open-corner space-y-5"
          >
            <div className="border-b border-fog pb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-slate">ACORD 25 compliance packet</p>
                <p className="text-lg font-semibold text-ink mt-0.5">
                  Upload renewed insurance certificate
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCoiGlLimit(2_000_000);
                  setCoiGlExpiry('2027-12-15');
                  setCoiWcExpiry('2027-12-15');
                  setCoiAddlInsured(true);
                  setCoiW9(true);
                  setCoiFileName('ACORD25_Travelers_NAIC25658_AutoExtracted.pdf');
                  setUploadBanner(
                    'ACORD 25 OCR parser extracted Travelers NAIC #25658 ($2M GL, Statutory WC, CG 20 10/20 37). Click Submit below to unlock draw.'
                  );
                }}
                className="border border-ink bg-paper px-3 py-1.5 font-mono text-xs text-ink hover:bg-fog/50"
              >
                Auto-parse sample ACORD 25 PDF
              </button>
            </div>

            {uploadBanner && (
              <div className="bg-emerald-700/10 border border-emerald-700/30 p-3.5 text-xs text-emerald-950 flex items-center justify-between gap-4">
                <span>{uploadBanner}</span>
                <button
                  type="button"
                  onClick={() => setPortalMode('gc_console')}
                  className="font-mono underline shrink-0"
                >
                  View GC ledger
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-ink">Subcontractor entity</label>
              <select
                value={selectedSubId}
                onChange={(e) => setSelectedSubId(e.target.value)}
                className="w-full bg-paper border border-fog px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-ink"
              >
                {subs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.legalName} ({s.projectName})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink">
                  Each occurrence GL limit (USD)
                </label>
                <select
                  value={coiGlLimit}
                  onChange={(e) => setCoiGlLimit(Number(e.target.value))}
                  className="w-full bg-paper border border-fog px-3 py-2.5 text-sm font-mono"
                >
                  <option value={500_000}>$500,000 (Under limit)</option>
                  <option value={1_000_000}>$1,000,000</option>
                  <option value={2_000_000}>$2,000,000</option>
                  <option value={5_000_000}>$5,000,000</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink">GL expiration date</label>
                <input
                  type="date"
                  value={coiGlExpiry}
                  onChange={(e) => setCoiGlExpiry(e.target.value)}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink">
                  Workers&apos; Comp expiration
                </label>
                <input
                  type="date"
                  value={coiWcExpiry}
                  onChange={(e) => setCoiWcExpiry(e.target.value)}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-ink">
                Attach ACORD 25 PDF or certificate scan
              </label>
              <label className="flex items-center justify-between bg-paper border border-fog px-4 py-3 cursor-pointer hover:border-ink">
                <span className="font-mono text-xs text-ink truncate">{coiFileName}</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink shrink-0">
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Choose file
                </span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setCoiFileName(f.name);
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center gap-2.5 bg-paper border border-fog p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={coiAddlInsured}
                  onChange={(e) => setCoiAddlInsured(e.target.checked)}
                  className="accent-ink"
                />
                <span>Additional Insured CG 20 10 / 20 37 attached</span>
              </label>

              <label className="flex items-center gap-2.5 bg-paper border border-fog p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={coiW9}
                  onChange={(e) => setCoiW9(e.target.checked)}
                  className="accent-ink"
                />
                <span>Signed IRS Form W-9 verified on file</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full bg-ink text-paper py-3 text-sm font-medium hover:bg-ink/90 transition-colors"
            >
              Submit compliance packet & recalculate pay-app gate
            </button>
          </form>
        </div>
      )}

      {/* Add Subcontractor Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-ink/60 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSub}
            className="bg-surface border border-ink max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-fog pb-3">
              <h3 className="text-lg font-semibold">Register project subcontractor</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="font-mono text-xs text-slate hover:text-ink"
              >
                Close
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Legal business name</label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Lone Star Drywall & Acoustics LLC"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Trade</label>
                  <input
                    value={newTrade}
                    onChange={(e) => setNewTrade(e.target.value)}
                    className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">State license #</label>
                  <input
                    value={newLicense}
                    onChange={(e) => setNewLicense(e.target.value)}
                    placeholder="TX-90241"
                    className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Compliance email</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="ap@subcontractor.com"
                    className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Initial pay app (USD)</label>
                  <input
                    type="number"
                    min={0}
                    value={newPayApp}
                    onChange={(e) => setNewPayApp(Number(e.target.value))}
                    className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Assigned job site</label>
                <input
                  value={newProject}
                  onChange={(e) => setNewProject(e.target.value)}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="border border-fog px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button type="submit" className="bg-ink text-paper px-4 py-2 text-xs font-medium">
                Register & send COI request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
