import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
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
  Wrench,
} from 'lucide-react';
import { FLEET_TEMPLATE_CSV, importFleetAssetsFromCsv } from '../lib/csvImporter';
import { evaluateFleetAssetHealth } from '../lib/engine';
import { AssetCategory, FleetHealthStatus, ProductId, RouteView } from '../lib/types';
import { downloadCsvFile, downloadTextFile, useTavloStore } from '../lib/useTavloStore';

interface FleetViewProps {
  onNavigate: (view: RouteView, product?: ProductId) => void;
}

export const FleetView: React.FC<FleetViewProps> = ({ onNavigate }) => {
  const {
    assets,
    workOrders,
    addFleetAsset,
    bulkImportFleetAssets,
    deleteFleetAsset,
    clearFleetWorkspace,
    submitDriverDvir,
    completeWorkOrder,
  } = useTavloStore();

  const params = new URLSearchParams(window.location.search);
  const lockedDriverMode = params.get('portal') === 'dvir';
  const paramAssetId = params.get('assetId') || '';

  const [mode, setMode] = useState<'dispatch_console' | 'driver_dvir'>(
    lockedDriverMode ? 'driver_dvir' : 'dispatch_console'
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | FleetHealthStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvReplace, setCsvReplace] = useState(false);
  const [importBanner, setImportBanner] = useState('');
  const [copiedUnitId, setCopiedUnitId] = useState('');

  // Driver DVIR Walkaround state
  const [dvirAssetId, setDvirAssetId] = useState<string>(paramAssetId || assets[0]?.id || '');
  const selectedAsset = assets.find((a) => a.id === dvirAssetId) ?? assets[0];
  const [driverName, setDriverName] = useState<string>(selectedAsset?.assignedOperator ?? '');
  const [dvirMiles, setDvirMiles] = useState<number>(selectedAsset?.odometerMiles ?? 0);
  const [dvirHours, setDvirHours] = useState<number>(selectedAsset?.engineHours ?? 0);
  const [brakesOk, setBrakesOk] = useState(true);
  const [hydraulicsOk, setHydraulicsOk] = useState(true);
  const [tiresLightsOk, setTiresLightsOk] = useState(true);
  const [defectNotes, setDefectNotes] = useState('');
  const [dvirFeedback, setDvirFeedback] = useState('');

  // New Asset Modal state
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitCat, setUnitCat] = useState<AssetCategory>('truck');
  const [unitVin, setUnitVin] = useState('');
  const [unitOp, setUnitOp] = useState('');
  const [unitMiles, setUnitMiles] = useState(22400);
  const [unitHours, setUnitHours] = useState(640);

  useEffect(() => {
    if (paramAssetId) {
      const found = assets.find((a) => a.id === paramAssetId);
      if (found) {
        setDvirAssetId(found.id);
        setDriverName(found.assignedOperator);
        setDvirMiles(found.odometerMiles);
        setDvirHours(found.engineHours);
      }
    }
  }, [paramAssetId, assets]);

  const evaluations = assets.map((a) => ({
    asset: a,
    eval: evaluateFleetAssetHealth(a),
  }));

  const visibleEvaluations = evaluations.filter(({ asset, eval: ev }) => {
    if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        asset.unitCode.toLowerCase().includes(q) ||
        asset.name.toLowerCase().includes(q) ||
        asset.vinOrSerial.toLowerCase().includes(q) ||
        asset.assignedOperator.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const outOfServiceCount = evaluations.filter((e) => e.eval.status === 'OUT_OF_SERVICE').length;
  const pmDueCount = evaluations.filter((e) => e.eval.status === 'PM_DUE').length;
  const inServiceCount = evaluations.filter((e) => e.eval.status === 'IN_SERVICE').length;
  const openOrders = workOrders.filter((w) => w.status === 'open');
  const totalOpenMaintUsd = openOrders.reduce(
    (sum, w) => sum + w.partsCostUsd + w.laborCostUsd,
    0
  );

  const handleCopyDriverLink = (assetId: string) => {
    const link = `${window.location.origin}/fleet?portal=dvir&assetId=${encodeURIComponent(assetId)}`;
    navigator.clipboard?.writeText(link);
    setCopiedUnitId(assetId);
    setTimeout(() => setCopiedUnitId(''), 2200);
  };

  const handleCsvUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = importFleetAssetsFromCsv(String(reader.result || ''));
      if (parsed.length === 0) {
        setImportBanner('No valid units found in CSV. Check the sample template columns.');
        return;
      }
      bulkImportFleetAssets(parsed, csvReplace);
      setImportBanner(`Imported ${parsed.length} fleet units and evaluated odometer/hour-meter PMs.`);
      setShowImportModal(false);
    };
    reader.readAsText(file);
  };

  const handleSelectDvirUnit = (id: string) => {
    setDvirAssetId(id);
    const found = assets.find((a) => a.id === id);
    if (found) {
      setDriverName(found.assignedOperator);
      setDvirMiles(found.odometerMiles);
      setDvirHours(found.engineHours);
    }
  };

  const handleDvirSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) return;
    const failedItems: string[] = [];
    if (!brakesOk) failedItems.push('Air/service brake system');
    if (!hydraulicsOk) failedItems.push('Hydraulic lines/cylinders');
    if (!tiresLightsOk) failedItems.push('Tires, wheel lugs, or DOT lighting');

    const hasDefect = failedItems.length > 0 || defectNotes.trim().length > 0;
    const summary = hasDefect
      ? `${failedItems.join(', ')}${defectNotes.trim() ? ` — ${defectNotes.trim()}` : ''}`
      : '';

    submitDriverDvir({
      assetId: selectedAsset.id,
      operatorName: driverName,
      odometerMiles: dvirMiles,
      engineHours: dvirHours,
      defectFound: hasDefect,
      defectSummary: summary,
    });

    setDvirFeedback(
      hasDefect
        ? `Unit ${selectedAsset.unitCode} locked OUT OF SERVICE and critical shop work order opened.`
        : `Pre-trip DVIR cleared for ${selectedAsset.unitCode}. Unit authorized for shift.`
    );
    setDefectNotes('');
    setBrakesOk(true);
    setHydraulicsOk(true);
    setTiresLightsOk(true);
  };

  const handleExportDotCsv = () => {
    downloadCsvFile(
      'tavlo-fleet-dot-audit.csv',
      [
        'Unit Code',
        'Asset Name',
        'Category',
        'VIN / Serial',
        'Operator',
        'Odometer Miles',
        'PM Due Miles',
        'Engine Hours',
        'PM Due Hours',
        'DOT Annual Expiry',
        'Operational Status',
        'Inspection Notes',
      ],
      assets.map((a) => {
        const ev = evaluateFleetAssetHealth(a);
        return [
          a.unitCode,
          a.name,
          a.category,
          a.vinOrSerial,
          a.assignedOperator,
          a.odometerMiles,
          a.pmDueMiles,
          a.engineHours,
          a.pmDueHours,
          a.dotAnnualExpiry,
          ev.status,
          ev.reasons.join(' | '),
        ];
      })
    );
  };

  const handleCreateAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitCode.trim() || !unitName.trim()) return;
    addFleetAsset({
      unitCode: unitCode.trim().toUpperCase(),
      name: unitName.trim(),
      category: unitCat,
      vinOrSerial: unitVin.trim() || 'VIN-PENDING',
      assignedOperator: unitOp.trim() || 'Unassigned',
      odometerMiles: unitCat === 'heavy_equipment' ? 0 : Number(unitMiles) || 0,
      pmDueMiles: unitCat === 'heavy_equipment' ? 0 : (Number(unitMiles) || 0) + 5000,
      engineHours: Number(unitHours) || 0,
      pmDueHours: (Number(unitHours) || 0) + 250,
      dotAnnualExpiry: '2027-08-15',
      lockedOutOfService: false,
    });
    setUnitCode('');
    setUnitName('');
    setUnitVin('');
    setUnitOp('');
    setShowAddAsset(false);
  };

  return (
    <div className="space-y-8 pb-20 pt-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-fog pb-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-signal inline-block" />
            <span className="font-mono text-xs text-slate">
              {lockedDriverMode
                ? 'FIELD OPERATOR CAB QR · Isolated 60-Second Pre-Trip DVIR'
                : '02 / TAVLO FLEET · DOT Pre-Trip DVIR & Engine-Hour Maintenance OS'}
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.02em]">
            {lockedDriverMode
              ? `Pre-trip walkaround${selectedAsset ? ` — ${selectedAsset.unitCode}` : ''}`
              : 'Fleet & heavy equipment uptime board'}
          </h1>
          <p className="text-sm text-slate max-w-2xl">
            {lockedDriverMode
              ? 'Log current odometer or engine-hour reading and verify FMCSA safety items before shift. Shop labor budgets and fleet financials remain hidden from cab links.'
              : 'Tracks service trucks by odometer miles and heavy machinery by engine hours. Any safety defect filed during a driver’s pre-trip DVIR locks the unit out of dispatch automatically.'}
          </p>
        </div>

        {!lockedDriverMode && (
          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <div className="inline-flex border border-ink bg-surface p-0.5">
              <button
                onClick={() => setMode('dispatch_console')}
                className={`px-3.5 py-2 text-xs font-medium transition-colors ${
                  mode === 'dispatch_console' ? 'bg-ink text-paper' : 'text-ink hover:bg-fog/50'
                }`}
              >
                Fleet dispatch & shop
              </button>
              <button
                onClick={() => {
                  setMode('driver_dvir');
                  setDvirFeedback('');
                }}
                className={`px-3.5 py-2 text-xs font-medium transition-colors ${
                  mode === 'driver_dvir' ? 'bg-ink text-paper' : 'text-ink hover:bg-fog/50'
                }`}
              >
                Cab DVIR walkaround
              </button>
            </div>

            <button
              onClick={() => onNavigate('checkout', 'fleet')}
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

      {mode === 'dispatch_console' && !lockedDriverMode ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-ink text-paper p-5 open-corner">
              <p className="font-mono text-xs text-paper/60">Units cleared for dispatch</p>
              <p className="text-3xl font-semibold tabular-nums mt-2">
                {inServiceCount} / {assets.length}
              </p>
              <p className="text-xs text-paper/70 mt-2">
                {outOfServiceCount} locked out · {pmDueCount} approaching PM interval
              </p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Out-of-service lockouts</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-signal-deep">
                {outOfServiceCount}
              </p>
              <p className="text-xs text-slate mt-2">Blocked until mechanic signs off work order</p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">PM intervals due (&lt;350 mi / 15 hrs)</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-ink">{pmDueCount}</p>
              <p className="text-xs text-slate mt-2">Dual odometer + hydraulic hour triggers</p>
            </div>

            <div className="bg-surface border border-fog p-5">
              <p className="font-mono text-xs text-slate">Open shop queue estimate</p>
              <p className="text-3xl font-semibold tabular-nums mt-2 text-ink">
                ${totalOpenMaintUsd.toLocaleString('en-US')}
              </p>
              <p className="text-xs text-slate mt-2">{openOrders.length} active shop work orders</p>
            </div>
          </div>

          {/* Search, Filter & Bulk CSV Toolbar */}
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
                  placeholder="Filter by unit code, make/model, VIN/serial, or operator"
                  className="w-full bg-paper border border-fog pl-9 pr-3 py-2 text-xs text-ink focus:outline-none focus:border-ink"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowImportModal(true)}
                  className="border border-ink bg-paper px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:bg-fog/40"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Import fleet CSV</span>
                </button>
                <button
                  onClick={handleExportDotCsv}
                  className="border border-fog bg-surface px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:border-ink"
                >
                  <Download className="w-3.5 h-3.5 text-slate" strokeWidth={1.5} />
                  <span>DOT audit CSV</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="border border-fog bg-surface px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 hover:border-ink"
                >
                  <Printer className="w-3.5 h-3.5 text-slate" strokeWidth={1.5} />
                  <span>Print history</span>
                </button>
                <button
                  onClick={() => setShowAddAsset(true)}
                  className="bg-ink text-paper px-4 py-2 text-xs font-medium inline-flex items-center gap-2 hover:bg-ink/90"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Register unit</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-fog">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: `All units (${assets.length})` },
                    { id: 'OUT_OF_SERVICE', label: `Out of service (${outOfServiceCount})` },
                    { id: 'PM_DUE', label: `PM due (${pmDueCount})` },
                    { id: 'IN_SERVICE', label: `Cleared (${inServiceCount})` },
                  ] as { id: 'ALL' | FleetHealthStatus; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2.5 py-1 text-[11px] font-mono border ${
                      statusFilter === st.id
                        ? 'bg-ink text-paper border-ink'
                        : 'bg-paper text-slate border-fog hover:border-ink'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {assets.length > 0 && (
                <button
                  onClick={clearFleetWorkspace}
                  className="font-mono text-[11px] text-slate hover:text-signal-deep underline"
                >
                  Clear demo units & start clean roster
                </button>
              )}
            </div>
          </div>

          {/* Asset Roster Table */}
          {visibleEvaluations.length === 0 ? (
            <div className="bg-surface border border-fog p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-ink">No fleet units in current filter</p>
              <p className="text-xs text-slate max-w-md mx-auto">
                Upload your current truck and heavy-equipment CSV list to evaluate odometer and
                engine-hour maintenance intervals immediately.
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  onClick={() => setShowImportModal(true)}
                  className="bg-ink text-paper px-4 py-2 text-xs font-medium"
                >
                  Import fleet CSV
                </button>
                <button
                  onClick={() => setShowAddAsset(true)}
                  className="border border-ink px-4 py-2 text-xs font-medium"
                >
                  Register unit
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-surface border border-fog overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-fog bg-paper/60 font-mono text-[11px] text-slate">
                    <th className="py-3.5 px-4 font-normal">Unit & VIN / serial</th>
                    <th className="py-3.5 px-4 font-normal">Operator</th>
                    <th className="py-3.5 px-4 font-normal">Odometer interval</th>
                    <th className="py-3.5 px-4 font-normal">Engine hours interval</th>
                    <th className="py-3.5 px-4 font-normal">DOT annual</th>
                    <th className="py-3.5 px-4 font-normal">Dispatch status</th>
                    <th className="py-3.5 px-4 font-normal text-right no-print">Cab QR link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fog text-sm">
                  {visibleEvaluations.map(({ asset, eval: ev }) => (
                    <tr key={asset.id} className="hover:bg-paper/40 align-top">
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs bg-ink text-paper px-2 py-0.5">
                            {asset.unitCode}
                          </span>
                          <span className="font-semibold text-ink">{asset.name}</span>
                        </div>
                        <p className="font-mono text-[11px] text-slate mt-1">
                          {asset.vinOrSerial} · Last DVIR: {asset.lastDvirAt ?? 'Pending today'}
                        </p>
                      </td>
                      <td className="py-4 px-4 text-xs text-ink">{asset.assignedOperator}</td>
                      <td className="py-4 px-4 font-mono text-xs tabular-nums">
                        {asset.category === 'heavy_equipment' ? (
                          <span className="text-slate">Tracked by hrs</span>
                        ) : (
                          <div>
                            <div>{asset.odometerMiles.toLocaleString('en-US')} mi</div>
                            <div className="text-slate">
                              Next PM: {asset.pmDueMiles.toLocaleString('en-US')} mi
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4 font-mono text-xs tabular-nums">
                        <div>{asset.engineHours.toLocaleString('en-US')} hrs</div>
                        <div className="text-slate">
                          Next PM: {asset.pmDueHours.toLocaleString('en-US')} hrs
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono text-xs tabular-nums">
                        {asset.dotAnnualExpiry}
                      </td>
                      <td className="py-4 px-4 max-w-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-0.5 border ${
                            ev.status === 'OUT_OF_SERVICE'
                              ? 'bg-signal/10 text-signal-deep border-signal/40'
                              : ev.status === 'PM_DUE'
                              ? 'bg-amber-500/10 text-amber-900 border-amber-600/30'
                              : 'bg-emerald-700/10 text-emerald-900 border-emerald-700/30'
                          }`}
                        >
                          {ev.status === 'OUT_OF_SERVICE' ? (
                            <AlertOctagon className="w-3 h-3" strokeWidth={1.5} />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} />
                          )}
                          {ev.status.replace(/_/g, ' ')}
                        </span>
                        <p className="text-xs text-slate mt-1">{ev.reasons.join(' · ')}</p>
                      </td>
                      <td className="py-4 px-4 text-right no-print">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleCopyDriverLink(asset.id)}
                            title="Copy isolated cab QR DVIR link for driver"
                            className="font-mono text-[11px] text-ink hover:text-signal-deep inline-flex items-center gap-1 underline"
                          >
                            {copiedUnitId === asset.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" strokeWidth={1.5} />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Link2 className="w-3 h-3" strokeWidth={1.5} />
                                <span>Copy cab link</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => deleteFleetAsset(asset.id)}
                            title="Remove unit"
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

          {/* Shop Work Orders Section */}
          {workOrders.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Shop work orders & lockout resolution</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {workOrders.map((wo) => (
                  <div
                    key={wo.id}
                    className="bg-surface border border-fog p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-ink">
                            {wo.unitCode}
                          </span>
                          <span
                            className={`font-mono text-[11px] px-2 py-0.5 border ${
                              wo.status === 'completed'
                                ? 'border-emerald-700/30 text-emerald-900 bg-emerald-700/10'
                                : wo.severity === 'critical_lockout'
                                ? 'border-signal/40 text-signal-deep bg-signal/10'
                                : 'border-fog text-slate bg-paper'
                            }`}
                          >
                            {wo.status === 'completed'
                              ? 'COMPLETED'
                              : wo.severity === 'critical_lockout'
                              ? 'LOCKOUT DEFECT'
                              : 'SCHEDULED PM'}
                          </span>
                        </div>
                        <span className="font-mono text-xs text-slate">{wo.createdAt}</span>
                      </div>
                      <p className="text-sm text-ink">{wo.summary}</p>
                      <p className="font-mono text-xs text-slate tabular-nums">
                        Parts: ${wo.partsCostUsd} · Labor: ${wo.laborCostUsd} · Logged by{' '}
                        {wo.reportedBy}
                      </p>
                    </div>

                    {wo.status === 'open' && (
                      <button
                        onClick={() => completeWorkOrder(wo.id)}
                        className="self-start inline-flex items-center gap-2 bg-ink text-paper px-3.5 py-2 text-xs font-medium hover:bg-ink/90 no-print"
                      >
                        <Wrench className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Mechanic sign-off & return unit to service</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        /* Driver Mobile Pre-Trip DVIR Walkaround */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <p className="font-mono text-xs text-signal-deep">
              {lockedDriverMode
                ? 'Isolated cab QR session (dispatcher financials hidden)'
                : 'Field operator mobile link'}
            </p>
            <h2 className="text-2xl font-semibold">Driver 60-second pre-trip DVIR walkaround</h2>
            <p className="text-sm text-slate leading-relaxed">
              Operators scan the cab QR decal (`?portal=dvir`), enter current odometer or hour-meter
              reading, and tap through FMCSA safety items. Unchecking any safety item immediately
              locks the unit out of dispatch and alerts the shop.
            </p>
          </div>

          <form
            onSubmit={handleDvirSubmit}
            className="lg:col-span-7 bg-surface border border-ink p-6 sm:p-8 open-corner space-y-5"
          >
            <div className="border-b border-fog pb-4">
              <p className="font-mono text-xs text-slate">FMCSA 49 CFR 396.11 log</p>
              <p className="text-lg font-semibold text-ink mt-0.5">Submit pre-trip inspection</p>
            </div>

            {dvirFeedback && (
              <div className="bg-paper border border-ink p-3.5 text-xs text-ink flex items-center justify-between gap-4">
                <span>{dvirFeedback}</span>
                {!lockedDriverMode && (
                  <button
                    type="button"
                    onClick={() => setMode('dispatch_console')}
                    className="font-mono underline shrink-0"
                  >
                    Open dispatch board
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Unit</label>
                {lockedDriverMode && selectedAsset ? (
                  <div className="bg-paper border border-fog px-3 py-2.5 text-sm font-semibold">
                    {selectedAsset.unitCode} — {selectedAsset.name}
                  </div>
                ) : (
                  <select
                    value={selectedAsset?.id ?? ''}
                    onChange={(e) => handleSelectDvirUnit(e.target.value)}
                    className="w-full bg-paper border border-fog px-3 py-2.5 text-sm"
                  >
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.unitCode} — {a.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Operator name</label>
                <input
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Current odometer (miles)</label>
                <input
                  type="number"
                  min={0}
                  value={dvirMiles}
                  onChange={(e) => setDvirMiles(Number(e.target.value))}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Current hour-meter (hrs)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={dvirHours}
                  onChange={(e) => setDvirHours(Number(e.target.value))}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-ink">
                Uncheck any failed safety subsystem to trigger automatic lockout:
              </p>
              <label className="flex items-center gap-2.5 bg-paper border border-fog p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={brakesOk}
                  onChange={(e) => setBrakesOk(e.target.checked)}
                  className="accent-ink"
                />
                <span>Service brakes, parking brake, and air/hydraulic lines passed</span>
              </label>
              <label className="flex items-center gap-2.5 bg-paper border border-fog p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={hydraulicsOk}
                  onChange={(e) => setHydraulicsOk(e.target.checked)}
                  className="accent-ink"
                />
                <span>Boom/loader hydraulics, PTO pump, and couplers leak-free</span>
              </label>
              <label className="flex items-center gap-2.5 bg-paper border border-fog p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={tiresLightsOk}
                  onChange={(e) => setTiresLightsOk(e.target.checked)}
                  className="accent-ink"
                />
                <span>Tires, wheel lugs, mirrors, and DOT signaling lights operational</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Defect description (leave blank if unit passed all checks)
              </label>
              <input
                value={defectNotes}
                onChange={(e) => setDefectNotes(e.target.value)}
                placeholder="e.g., Left stabilizer cylinder weeping hydraulic oil"
                className="w-full bg-paper border border-fog px-3 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-ink text-paper py-3 text-sm font-medium hover:bg-ink/90 transition-colors"
            >
              Sign & file DVIR log
            </button>
          </form>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-ink/60 z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-ink max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-fog pb-3">
              <h3 className="text-lg font-semibold">Bulk import fleet & equipment CSV</h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="font-mono text-xs text-slate hover:text-ink"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-slate leading-relaxed">
              Upload your vehicle and heavy-iron roster (`.csv`). TAVLO computes remaining miles,
              remaining hydraulic/engine hours, and DOT annual inspection status immediately.
            </p>

            <div className="bg-paper border border-fog p-3.5 flex items-center justify-between">
              <span className="font-mono text-xs text-ink">Need the column format?</span>
              <button
                type="button"
                onClick={() => downloadTextFile('tavlo-fleet-template.csv', FLEET_TEMPLATE_CSV)}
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
              <span>Replace current demo fleet with my uploaded CSV</span>
            </label>

            <label className="flex flex-col items-center justify-center border border-dashed border-ink bg-paper p-6 cursor-pointer hover:bg-fog/30 text-center space-y-2">
              <Upload className="w-5 h-5 text-ink" strokeWidth={1.5} />
              <span className="text-xs font-medium text-ink">Click to select `.csv` fleet list</span>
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

      {/* Add Fleet Unit Modal */}
      {showAddAsset && (
        <div className="fixed inset-0 bg-ink/60 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAsset}
            className="bg-surface border border-ink max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-fog pb-3">
              <h3 className="text-lg font-semibold">Register commercial vehicle or machine</h3>
              <button
                type="button"
                onClick={() => setShowAddAsset(false)}
                className="font-mono text-xs text-slate"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Unit code</label>
                <input
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                  placeholder="TRK-19"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                  required
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1">Make & model</label>
                <input
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="2025 Isuzu NPR-HD Landscape Dump"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Asset class</label>
                <select
                  value={unitCat}
                  onChange={(e) => setUnitCat(e.target.value as AssetCategory)}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                >
                  <option value="truck">Commercial truck</option>
                  <option value="heavy_equipment">Heavy equipment (hours only)</option>
                  <option value="trailer">DOT trailer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">VIN or serial</label>
                <input
                  value={unitVin}
                  onChange={(e) => setUnitVin(e.target.value)}
                  placeholder="JALC4W168S700912"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Operator</label>
                <input
                  value={unitOp}
                  onChange={(e) => setUnitOp(e.target.value)}
                  placeholder="C. Miller"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Odometer mi</label>
                <input
                  type="number"
                  value={unitMiles}
                  onChange={(e) => setUnitMiles(Number(e.target.value))}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Engine hrs</label>
                <input
                  type="number"
                  value={unitHours}
                  onChange={(e) => setUnitHours(Number(e.target.value))}
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowAddAsset(false)}
                className="border border-fog px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button type="submit" className="bg-ink text-paper px-4 py-2 text-xs font-medium">
                Save unit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
