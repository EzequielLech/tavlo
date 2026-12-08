import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Download,
  Plus,
  Printer,
  Wrench,
} from 'lucide-react';
import { evaluateFleetAssetHealth } from '../lib/engine';
import { AssetCategory, ProductId, RouteView } from '../lib/types';
import { downloadCsvFile, useTavloStore } from '../lib/useTavloStore';

interface FleetViewProps {
  onNavigate: (view: RouteView, product?: ProductId) => void;
}

export const FleetView: React.FC<FleetViewProps> = ({ onNavigate }) => {
  const { assets, workOrders, addFleetAsset, submitDriverDvir, completeWorkOrder } =
    useTavloStore();
  const [mode, setMode] = useState<'dispatch_console' | 'driver_dvir'>('dispatch_console');
  const [showAddAsset, setShowAddAsset] = useState(false);

  // Driver DVIR Walkaround state
  const [dvirAssetId, setDvirAssetId] = useState<string>(assets[0]?.id ?? '');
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

  const evaluations = assets.map((a) => ({
    asset: a,
    eval: evaluateFleetAssetHealth(a),
  }));

  const outOfServiceCount = evaluations.filter((e) => e.eval.status === 'OUT_OF_SERVICE').length;
  const pmDueCount = evaluations.filter((e) => e.eval.status === 'PM_DUE').length;
  const inServiceCount = evaluations.filter((e) => e.eval.status === 'IN_SERVICE').length;
  const openOrders = workOrders.filter((w) => w.status === 'open');
  const totalOpenMaintUsd = openOrders.reduce(
    (sum, w) => sum + w.partsCostUsd + w.laborCostUsd,
    0
  );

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
      ? `${failedItems.join(', ')}${defectNotes.trim() ? ` â€” ${defectNotes.trim()}` : ''}`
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
        : `Pre-trip DVIR cleared for ${selectedAsset.unitCode}. Unit authorized for dispatch.`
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
              02 / TAVLO FLEET Â· DOT Pre-Trip DVIR & Engine-Hour Maintenance OS
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.02em]">
            Fleet & heavy equipment uptime board
          </h1>
          <p className="text-sm text-slate max-w-2xl">
            Tracks service trucks by odometer miles and heavy machinery by engine hours. Any safety
            defect filed during a driver&apos;s pre-trip DVIR automatically locks the unit out of
            dispatch and generates a shop work order.
          </p>
        </div>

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
              Driver 60s DVIR walkaround
            </button>
          </div>

          <button
            onClick={() => onNavigate('checkout', 'fleet')}
            className="bg-signal text-white px-4 py-2.5 text-xs font-medium hover:bg-signal-deep transition-colors"
          >
            Deploy Fleet ($249/mo)
          </button>
        </div>
      </div>

      {mode === 'dispatch_console' ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-ink text-paper p-5 open-corner">
              <p className="font-mono text-xs text-paper/60">Units cleared for dispatch</p>
              <p className="text-3xl font-semibold tabular-nums mt-2">
                {inServiceCount} / {assets.length}
              </p>
              <p className="text-xs text-paper/70 mt-2">
                {outOfServiceCount} locked out Â· {pmDueCount} approaching PM interval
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

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 no-print">
            <p className="font-mono text-xs text-slate">
              FMCSA Part 396 DVIR & preventative service schedule
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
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
                <span>Print vehicle history</span>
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

          {/* Asset Roster Table */}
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
                </tr>
              </thead>
              <tbody className="divide-y divide-fog text-sm">
                {evaluations.map(({ asset, eval: ev }) => (
                  <tr key={asset.id} className="hover:bg-paper/40 align-top">
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs bg-ink text-paper px-2 py-0.5">
                          {asset.unitCode}
                        </span>
                        <span className="font-semibold text-ink">{asset.name}</span>
                      </div>
                      <p className="font-mono text-[11px] text-slate mt-1">
                        {asset.vinOrSerial} Â· Last DVIR: {asset.lastDvirAt ?? 'Pending today'}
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
                    <td className="py-4 px-4">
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
                      <p className="text-xs text-slate mt-1">{ev.reasons.join(' Â· ')}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Shop Work Orders Section */}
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
                      Parts: ${wo.partsCostUsd} Â· Labor: ${wo.laborCostUsd} Â· Logged by{' '}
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
        </>
      ) : (
        /* Driver Mobile Pre-Trip DVIR Walkaround */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <p className="font-mono text-xs text-signal-deep">Field operator mobile link</p>
            <h2 className="text-2xl font-semibold">Driver 60-second pre-trip DVIR walkaround</h2>
            <p className="text-sm text-slate leading-relaxed">
              Operators scan the cab QR decal at the start of shift, enter current odometer or
              hour-meter reading, and tap through FMCSA safety items. Unchecking any safety item or
              noting a defect immediately locks the unit out of dispatch and alerts the shop.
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
                <button
                  type="button"
                  onClick={() => setMode('dispatch_console')}
                  className="font-mono underline shrink-0"
                >
                  Open dispatch board
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Select unit</label>
                <select
                  value={selectedAsset?.id ?? ''}
                  onChange={(e) => handleSelectDvirUnit(e.target.value)}
                  className="w-full bg-paper border border-fog px-3 py-2.5 text-sm"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.unitCode} â€” {a.name}
                    </option>
                  ))}
                </select>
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
