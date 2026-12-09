import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Link2,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { INTAKE_TEMPLATE_CSV, importIntakeVisitsFromCsv } from '../lib/csvImporter';
import { computePackageBalance, evaluateClinicVisitReadiness } from '../lib/engine';
import { ProductId, RouteView } from '../lib/types';
import { downloadCsvFile, downloadTextFile, useTavloStore } from '../lib/useTavloStore';

interface IntakeViewProps {
  onNavigate: (view: RouteView, product?: ProductId) => void;
}

const CONTRAINDICATION_OPTIONS = [
  'Isotretinoin (Accutane) within past 6 months',
  'Photosensitizing antibiotic (Doxycycline / Tetracycline) within 10 days',
  'Active anticoagulant / blood-thinner therapy',
  'Pregnancy, nursing, or implanted cardiac pacemaker',
];

export const IntakeView: React.FC<IntakeViewProps> = ({ onNavigate }) => {
  const {
    visits,
    packages,
    bulkImportIntakeVisits,
    deleteIntakeVisit,
    clearIntakeWorkspace,
    submitPatientClearance,
    clearContraindicationHold,
    redeemPackageSession,
    addIntakePackage,
  } = useTavloStore();

  const params = new URLSearchParams(window.location.search);
  const lockedPatientMode = params.get('portal') === 'patient';
  const paramVisitId = params.get('visitId') || '';

  const [mode, setMode] = useState<'clinic_board' | 'patient_mobile'>(
    lockedPatientMode ? 'patient_mobile' : 'clinic_board'
  );
  const [filterTab, setFilterTab] = useState<'ALL' | 'UNCLEARED' | 'READY'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddPkg, setShowAddPkg] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvReplace, setCsvReplace] = useState(false);
  const [importBanner, setImportBanner] = useState('');
  const [copiedVisitId, setCopiedVisitId] = useState('');

  // Patient Mobile Pre-Visit Clearance state
  const [selectedVisitId, setSelectedVisitId] = useState<string>(
    paramVisitId || visits[2]?.id || visits[0]?.id || ''
  );
  const [selectedFlags, setSelectedFlags] = useState<string[]>([]);
  const [payDeposit, setPayDeposit] = useState<boolean>(true);
  const [hasSignature, setHasSignature] = useState<boolean>(false);
  const [patientSavedMsg, setPatientSavedMsg] = useState<string>('');

  // Signature Canvas Ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // New Package Modal state
  const [pkgPatient, setPkgPatient] = useState('');
  const [pkgTitle, setPkgTitle] = useState('4-Session Laser Resurfacing Protocol');
  const [pkgValue, setPkgValue] = useState(2600);
  const [pkgSessions, setPkgSessions] = useState(4);

  useEffect(() => {
    if (paramVisitId && visits.some((v) => v.id === paramVisitId)) {
      setSelectedVisitId(paramVisitId);
    }
  }, [paramVisitId, visits]);

  const evaluations = visits.map((v) => ({
    visit: v,
    eval: evaluateClinicVisitReadiness(v),
  }));

  const visibleEvaluations = evaluations.filter(({ visit, eval: ev }) => {
    if (filterTab === 'READY' && ev.status !== 'READY_FOR_CHAIR') return false;
    if (filterTab === 'UNCLEARED' && ev.status === 'READY_FOR_CHAIR') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        visit.patientName.toLowerCase().includes(q) ||
        visit.procedureName.toLowerCase().includes(q) ||
        visit.practitionerName.toLowerCase().includes(q) ||
        visit.consumableLotNumber.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const readyCount = evaluations.filter((e) => e.eval.status === 'READY_FOR_CHAIR').length;
  const holdCount = evaluations.filter((e) => e.eval.status !== 'READY_FOR_CHAIR').length;
  const totalDeferredUsd = packages.reduce(
    (sum, p) => sum + computePackageBalance(p).deferredRevenueUsd,
    0
  );
  const totalRecognizedUsd = packages.reduce(
    (sum, p) => sum + computePackageBalance(p).recognizedRevenueUsd,
    0
  );

  const handleCopyPatientLink = (visitId: string) => {
    const link = `${window.location.origin}/intake?portal=patient&visitId=${encodeURIComponent(visitId)}`;
    navigator.clipboard?.writeText(link);
    setCopiedVisitId(visitId);
    setTimeout(() => setCopiedVisitId(''), 2200);
  };

  const handleCsvUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = importIntakeVisitsFromCsv(String(reader.result || ''));
      if (parsed.length === 0) {
        setImportBanner('No valid schedule rows found. Download the sample CSV template.');
        return;
      }
      bulkImportIntakeVisits(parsed, csvReplace);
      setImportBanner(`Imported ${parsed.length} scheduled visits and evaluated chair readiness.`);
      setShowImportModal(false);
    };
    reader.readAsText(file);
  };

  const toggleFlag = (flag: string) => {
    setSelectedFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]
    );
  };

  const getCanvasPoint = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      const t = e.touches[0];
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const startDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getCanvasPoint(e);
    ctx.strokeStyle = '#0A0A0B';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSignature(true);
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handlePatientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVisitId) return;
    const sigUrl = hasSignature ? canvasRef.current?.toDataURL('image/png') ?? 'signed' : 'signed';
    submitPatientClearance(selectedVisitId, {
      contraindicationFlags: selectedFlags,
      signatureDataUrl: sigUrl,
      payDepositNow: payDeposit,
    });
    const target = visits.find((v) => v.id === selectedVisitId);
    setPatientSavedMsg(
      `Pre-visit safety screen and consent recorded for ${target?.patientName ?? 'patient'}.`
    );
  };

  const handleExportClinicCsv = () => {
    downloadCsvFile(
      'tavlo-intake-clearance-and-packages.csv',
      [
        'Patient',
        'Procedure / Package',
        'Practitioner',
        'Chair Status',
        'Deposit Paid USD',
        'Consumable Lot',
        'Notes',
      ],
      visits.map((v) => {
        const ev = evaluateClinicVisitReadiness(v);
        return [
          v.patientName,
          v.procedureName,
          v.practitionerName,
          ev.status,
          v.depositPaidUsd,
          v.consumableLotNumber,
          ev.summary,
        ];
      })
    );
  };

  const handleCreatePkg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgPatient.trim()) return;
    addIntakePackage({
      patientName: pkgPatient.trim(),
      packageTitle: pkgTitle.trim(),
      totalValueUsd: Number(pkgValue) || 1200,
      totalSessions: Math.max(1, Number(pkgSessions) || 1),
    });
    setPkgPatient('');
    setShowAddPkg(false);
  };

  const lockedVisit = visits.find((v) => v.id === selectedVisitId);

  return (
    <div className="space-y-8 pb-20 pt-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-fog pb-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-signal inline-block" />
            <span className="font-mono text-xs text-slate">
              {lockedPatientMode
                ? 'PATIENT PRE-VISIT CLEARANCE · Isolated 48-Hour Safety & Consent Link'
                : '03 / TAVLO INTAKE · Specialty Clinic Chair-Readiness & Package Ledger'}
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.02em]">
            {lockedPatientMode
              ? `Pre-arrival clearance${lockedVisit ? ` — ${lockedVisit.patientName}` : ''}`
              : 'Chair clearance & prepaid treatment packages'}
          </h1>
          <p className="text-sm text-slate max-w-2xl">
            {lockedPatientMode
              ? 'Complete your medication safety screen, sign procedure informed consent, and confirm your appointment deposit. Other patient records and clinic financials are strictly isolated.'
              : 'Built for cash-pay MedSpas, physical therapy, and cosmetic dental practices. Screens red-flag contraindications, captures informed consent signatures, verifies deposits before arrival, and reconciles multi-session package liability.'}
          </p>
        </div>

        {!lockedPatientMode && (
          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <div className="inline-flex border border-ink bg-surface p-0.5">
              <button
                onClick={() => setMode('clinic_board')}
                className={`px-3.5 py-2 text-xs font-medium transition-colors ${
                  mode === 'clinic_board' ? 'bg-ink text-paper' : 'text-ink hover:bg-fog/50'
                }`}
              >
                Front-desk & clinical board
              </button>
              <button
                onClick={() => {
                  setMode('patient_mobile');
                  setPatientSavedMsg('');
                }}
                className={`px-3.5 py-2 text-xs font-medium transition-colors ${
                  mode === 'patient_mobile' ? 'bg-ink text-paper' : 'text-ink hover:bg-fog/50'
                }`}
              >
                Patient pre-visit link
              </button>
            </div>

            <button
              onClick={() => onNavigate('checkout', 'intake')}
              className="bg-signal text-white px-4 py-2.5 text-xs font-medium hover:bg-signal-deep transition-colors"
            >
              Start 14d pilot / Deploy
            </button>
          </div>
        )}
      </div>

      {importBanner && (
        <div className="bg-emerald-700/10 border border-emerald-700/30 p-3.5 text-xs text-emerald-950 flex items-center justify-between">
          <span>{importBanner}</span>
          <button onClick={() => setImportBanner('')} className="font-mono text-[11px] underline">
            Dismiss
          </button>
        </div>
      )}

      {mode === 'clinic_board' && !lockedPatientMode ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-ink text-paper p-5 open-corner">
              <p className="font-mono text-xs text-paper/60">Chairs cleared before arrival</p>
              <p className="text-3xl font-semibold tabular-nums mt-2">
                {readyCount} / {visits.length}
              </p>
              <p className="text-xs text-paper/70 mt-2">
                {holdCount} visit{holdCount === 1 ? '' : 's'} gated for consent, deposit, or MD review
              </p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Active contraindication holds</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-signal-deep">
                {evaluations.filter((e) => e.eval.status === 'CONTRAINDICATION_HOLD').length}
              </p>
              <p className="text-xs text-slate mt-2">Flagged automatically by pre-visit screener</p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Recognized package revenue</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-ink">
                ${totalRecognizedUsd.toLocaleString('en-US')}
              </p>
              <p className="text-xs text-slate mt-2">Earned across redeemed clinical sessions</p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Deferred package liability</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-ink">
                ${totalDeferredUsd.toLocaleString('en-US')}
              </p>
              <p className="text-xs text-slate mt-2">Unredeemed prepaid patient sessions</p>
            </div>
          </div>

          {/* Search, Filter & Schedule CSV Toolbar */}
          <div className="bg-surface border border-fog p-4 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search
                  className="w-3.5 h-3.5 text-slate absolute left-3 top-1/2 -translate-y-1/2"
                  strokeWidth={1.5}
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by patient, procedure, practitioner, or lot #"
                  className="w-full bg-paper border border-fog pl-9 pr-3 py-2 text-xs text-ink focus:outline-none focus:border-ink"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowImportModal(true)}
                  className="border border-ink bg-paper px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:bg-fog/40"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Import schedule CSV</span>
                </button>
                <button
                  onClick={handleExportClinicCsv}
                  className="border border-fog bg-surface px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:border-ink"
                >
                  <Download className="w-3.5 h-3.5 text-slate" strokeWidth={1.5} />
                  <span>Export clearance CSV</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="border border-fog bg-surface px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:border-ink"
                >
                  <Printer className="w-3.5 h-3.5 text-slate" strokeWidth={1.5} />
                  <span>Print daily chart</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-fog">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: `All appointments (${visits.length})` },
                    { id: 'UNCLEARED', label: `Action needed (${holdCount})` },
                    { id: 'READY', label: `Cleared for chair (${readyCount})` },
                  ] as { id: 'ALL' | 'UNCLEARED' | 'READY'; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setFilterTab(st.id)}
                    className={`px-2.5 py-1 text-[11px] font-mono border ${
                      filterTab === st.id
                        ? 'bg-ink text-paper border-ink'
                        : 'bg-paper text-slate border-fog hover:border-ink'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {visits.length > 0 && (
                <button
                  onClick={clearIntakeWorkspace}
                  className="font-mono text-[11px] text-slate hover:text-signal-deep underline"
                >
                  Clear demo schedule & start clean board
                </button>
              )}
            </div>
          </div>

          {/* Chair Readiness Table */}
          {visibleEvaluations.length === 0 ? (
            <div className="bg-surface border border-fog p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-ink">No appointments in current filter</p>
              <p className="text-xs text-slate max-w-md mx-auto">
                Import your daily appointment CSV to generate pre-visit SMS clearance links and audit
                chair readiness automatically.
              </p>
              <button
                onClick={() => setShowImportModal(true)}
                className="bg-ink text-paper px-4 py-2 text-xs font-medium"
              >
                Import schedule CSV
              </button>
            </div>
          ) : (
            <div className="bg-surface border border-fog overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-fog bg-paper/60 font-mono text-[11px] text-slate">
                    <th className="py-3.5 px-4 font-normal">Time & suite</th>
                    <th className="py-3.5 px-4 font-normal">Patient & procedure</th>
                    <th className="py-3.5 px-4 font-normal">Practitioner & lot #</th>
                    <th className="py-3.5 px-4 font-normal">Deposit</th>
                    <th className="py-3.5 px-4 font-normal">Chair status</th>
                    <th className="py-3.5 px-4 font-normal text-right no-print">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fog text-sm">
                  {visibleEvaluations.map(({ visit, eval: ev }) => (
                    <tr key={visit.id} className="hover:bg-paper/40 align-top">
                      <td className="py-4 px-4 font-mono text-xs">
                        <div className="font-medium text-ink">{visit.appointmentTime}</div>
                        <div className="text-slate mt-0.5">{visit.roomLabel}</div>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-semibold text-ink">{visit.patientName}</p>
                        <p className="text-xs text-slate mt-0.5">{visit.procedureName}</p>
                      </td>
                      <td className="py-4 px-4 text-xs">
                        <div>{visit.practitionerName}</div>
                        <div className="font-mono text-slate mt-0.5">
                          Lot: {visit.consumableLotNumber}
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono text-xs tabular-nums">
                        ${visit.depositPaidUsd} / ${visit.depositRequiredUsd}
                      </td>
                      <td className="py-4 px-4 max-w-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-0.5 border ${
                            ev.status === 'CONTRAINDICATION_HOLD'
                              ? 'bg-signal/10 text-signal-deep border-signal/40'
                              : ev.status === 'READY_FOR_CHAIR'
                              ? 'bg-emerald-700/10 text-emerald-900 border-emerald-700/30'
                              : 'bg-amber-500/10 text-amber-900 border-amber-600/30'
                          }`}
                        >
                          {ev.status === 'READY_FOR_CHAIR' ? (
                            <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} />
                          ) : (
                            <AlertTriangle className="w-3 h-3" strokeWidth={1.5} />
                          )}
                          {ev.status.replace(/_/g, ' ')}
                        </span>
                        <p className="text-xs text-slate mt-1">{ev.summary}</p>
                      </td>
                      <td className="py-4 px-4 text-right no-print space-y-1.5">
                        <div>
                          {ev.status === 'CONTRAINDICATION_HOLD' ? (
                            <button
                              onClick={() =>
                                clearContraindicationHold(
                                  visit.id,
                                  'MD reviewed medication window and adjusted fluency settings.'
                                )
                              }
                              className="bg-ink text-paper px-3 py-1.5 text-xs font-medium hover:bg-ink/90"
                            >
                              MD review & clear
                            </button>
                          ) : (
                            <span className="font-mono text-xs text-slate">
                              {ev.status === 'READY_FOR_CHAIR' ? 'Cleared' : 'Pending intake'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleCopyPatientLink(visit.id)}
                            title="Copy isolated patient pre-visit SMS link"
                            className="font-mono text-[11px] text-ink hover:text-signal-deep inline-flex items-center gap-1 underline"
                          >
                            {copiedVisitId === visit.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" strokeWidth={1.5} />
                                <span>Copied SMS link</span>
                              </>
                            ) : (
                              <>
                                <Link2 className="w-3 h-3" strokeWidth={1.5} />
                                <span>Copy patient link</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => deleteIntakeVisit(visit.id)}
                            title="Remove appointment"
                            className="text-slate hover:text-signal-deep p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Multi-Session Treatment Package & Deferred Revenue Ledger */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  Prepaid multi-session packages & deferred liability
                </h2>
                <p className="text-xs text-slate">
                  Tracks remaining sessions and earned vs. unearned cash across high-ticket series
                </p>
              </div>
              <button
                onClick={() => setShowAddPkg(true)}
                className="bg-ink text-paper px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 no-print"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Sell package</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {packages.map((pkg) => {
                const bal = computePackageBalance(pkg);
                return (
                  <div
                    key={pkg.id}
                    className="bg-surface border border-fog p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-ink">{pkg.patientName}</span>
                        <span className="font-mono text-xs text-slate tabular-nums">
                          ${pkg.totalValueUsd.toLocaleString('en-US')}
                        </span>
                      </div>
                      <p className="text-xs text-slate">{pkg.packageTitle}</p>
                      <div className="bg-paper border border-fog p-3 font-mono text-xs space-y-1 tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-slate">Redeemed:</span>
                          <span>
                            {pkg.redeemedSessions} of {pkg.totalSessions} sessions
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate">Earned revenue:</span>
                          <span>${bal.recognizedRevenueUsd.toLocaleString('en-US')}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate">Deferred balance:</span>
                          <span>${bal.deferredRevenueUsd.toLocaleString('en-US')}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      disabled={!bal.canRedeem}
                      onClick={() => redeemPackageSession(pkg.id)}
                      className="w-full bg-ink text-paper py-2 text-xs font-medium disabled:opacity-35 hover:bg-ink/90 no-print"
                    >
                      {bal.canRedeem
                        ? `Redeem session (${bal.remainingSessions} left)`
                        : 'Package completed'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        /* Patient Mobile Pre-Visit Clearance View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <p className="font-mono text-xs text-signal-deep">
              {lockedPatientMode
                ? 'Isolated patient intake session (PHI & clinic ledger hidden)'
                : 'SMS / email 48h pre-visit link'}
            </p>
            <h2 className="text-2xl font-semibold">Patient mobile consent & medical clearance</h2>
            <p className="text-sm text-slate leading-relaxed">
              Sent automatically 48 hours prior to treatment (`?portal=patient`). Screens
              procedure-specific contraindications early, captures finger/mouse informed consent
              signature, and settles the booking deposit.
            </p>
          </div>

          <form
            onSubmit={handlePatientSubmit}
            className="lg:col-span-7 bg-surface border border-ink p-6 sm:p-8 open-corner space-y-5"
          >
            <div className="border-b border-fog pb-4">
              <p className="font-mono text-xs text-slate">Pre-arrival clinical intake</p>
              <p className="text-lg font-semibold text-ink mt-0.5">
                Complete procedure consent & safety screen
              </p>
            </div>

            {patientSavedMsg && (
              <div className="bg-emerald-700/10 border border-emerald-700/30 p-3.5 text-xs text-emerald-950 flex items-center justify-between gap-4">
                <span>{patientSavedMsg}</span>
                {!lockedPatientMode && (
                  <button
                    type="button"
                    onClick={() => setMode('clinic_board')}
                    className="font-mono underline shrink-0"
                  >
                    View chair board
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Scheduled appointment</label>
              {lockedPatientMode && lockedVisit ? (
                <div className="bg-paper border border-fog px-3 py-2.5 text-sm font-semibold">
                  {lockedVisit.appointmentTime} — {lockedVisit.patientName} (
                  {lockedVisit.procedureName})
                </div>
              ) : (
                <select
                  value={selectedVisitId}
                  onChange={(e) => setSelectedVisitId(e.target.value)}
                  className="w-full bg-paper border border-fog px-3 py-2.5 text-sm"
                >
                  {visits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.appointmentTime} — {v.patientName} ({v.procedureName})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-ink">
                Safety disclosure — check any condition that currently applies:
              </p>
              {CONTRAINDICATION_OPTIONS.map((opt) => (
                <label
                  key={opt}
                  className="flex items-center gap-2.5 bg-paper border border-fog p-3 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedFlags.includes(opt)}
                    onChange={() => toggleFlag(opt)}
                    className="accent-ink"
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-ink">
                  Informed procedure consent signature (draw below)
                </label>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="font-mono text-[11px] text-slate underline"
                >
                  Clear pad
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={520}
                height={110}
                onMouseDown={startDraw}
                onMouseMove={moveDraw}
                onMouseUp={endDraw}
                onMouseLeave={endDraw}
                onTouchStart={startDraw}
                onTouchMove={moveDraw}
                onTouchEnd={endDraw}
                className="w-full h-28 bg-paper border border-fog cursor-crosshair touch-none"
              />
            </div>

            <label className="flex items-center gap-2.5 bg-paper border border-fog p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={payDeposit}
                onChange={(e) => setPayDeposit(e.target.checked)}
                className="accent-ink"
              />
              <span>Authorize required chair reservation deposit on file</span>
            </label>

            <button
              type="submit"
              className="w-full bg-ink text-paper py-3 text-sm font-medium hover:bg-ink/90 transition-colors"
            >
              Sign consent & confirm chair clearance
            </button>
          </form>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-ink/60 z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-ink max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-fog pb-3">
              <h3 className="text-lg font-semibold">Bulk import daily clinic schedule CSV</h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="font-mono text-xs text-slate hover:text-ink"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-slate leading-relaxed">
              Upload your daily or weekly schedule (`.csv`). TAVLO flags missing consents, unpaid
              deposits, and medication contraindications across every treatment room immediately.
            </p>

            <div className="bg-paper border border-fog p-3.5 flex items-center justify-between">
              <span className="font-mono text-xs text-ink">Need the column format?</span>
              <button
                type="button"
                onClick={() => downloadTextFile('tavlo-intake-template.csv', INTAKE_TEMPLATE_CSV)}
                className="font-mono text-xs text-signal-deep underline"
              >
                Download sample CSV template
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={csvReplace}
                onChange={(e) => setCsvReplace(e.target.checked)}
                className="accent-ink"
              />
              <span>Replace current demo appointments with my uploaded CSV</span>
            </label>

            <label className="flex flex-col items-center justify-center border border-dashed border-ink bg-paper p-6 cursor-pointer hover:bg-fog/30 text-center space-y-2">
              <Upload className="w-5 h-5 text-ink" strokeWidth={1.5} />
              <span className="text-xs font-medium text-ink">
                Click to select `.csv` clinic schedule
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCsvUpload(f);
                }}
              />
            </label>
          </div>
        </div>
      )}

      {/* Sell Package Modal */}
      {showAddPkg && (
        <div className="fixed inset-0 bg-ink/60 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePkg}
            className="bg-surface border border-ink max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-fog pb-3">
              <h3 className="text-lg font-semibold">Enroll patient in prepaid series</h3>
              <button
                type="button"
                onClick={() => setShowAddPkg(false)}
                className="font-mono text-xs text-slate"
              >
                Close
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Patient full name</label>
                <input
                  value={pkgPatient}
                  onChange={(e) => setPkgPatient(e.target.value)}
                  placeholder="Olivia Bennett"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Series protocol title</label>
                <input
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Total package (USD)</label>
                  <input
                    type="number"
                    min={100}
                    value={pkgValue}
                    onChange={(e) => setPkgValue(Number(e.target.value))}
                    className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Included sessions</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={pkgSessions}
                    onChange={(e) => setPkgSessions(Number(e.target.value))}
                    className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowAddPkg(false)}
                className="border border-fog px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button type="submit" className="bg-ink text-paper px-4 py-2 text-xs font-medium">
                Record prepaid package
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
