import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  INITIAL_FLEET_ASSETS,
  INITIAL_FLEET_WORK_ORDERS,
  INITIAL_INTAKE_PACKAGES,
  INITIAL_INTAKE_VISITS,
  INITIAL_SHIELD_SUBS,
} from './seedData';
import {
  FleetAsset,
  FleetWorkOrder,
  IntakePackage,
  IntakeVisit,
  ProvisioningOrder,
  ShieldSubcontractor,
} from './types';

const STORAGE_KEY = 'tavlo_platform_v2_state';

interface PersistedState {
  subs: ShieldSubcontractor[];
  releasedPayAppIds: string[];
  assets: FleetAsset[];
  workOrders: FleetWorkOrder[];
  visits: IntakeVisit[];
  packages: IntakePackage[];
  orders: ProvisioningOrder[];
}

interface TavloStoreContextValue extends PersistedState {
  addSubcontractor: (sub: Omit<ShieldSubcontractor, 'id'>) => void;
  bulkImportSubcontractors: (imported: ShieldSubcontractor[], replaceExisting?: boolean) => void;
  deleteSubcontractor: (id: string) => void;
  clearShieldWorkspace: () => void;
  submitSubcontractorCoi: (
    id: string,
    payload: {
      glLimitUsd: number;
      glExpiry: string;
      wcExpiry: string;
      w9Verified: boolean;
      additionalInsuredVerified: boolean;
      coiFileName: string;
    }
  ) => void;
  releaseSubPayApp: (id: string) => void;
  addFleetAsset: (asset: Omit<FleetAsset, 'id'>) => void;
  bulkImportFleetAssets: (imported: FleetAsset[], replaceExisting?: boolean) => void;
  deleteFleetAsset: (id: string) => void;
  clearFleetWorkspace: () => void;
  submitDriverDvir: (payload: {
    assetId: string;
    operatorName: string;
    odometerMiles: number;
    engineHours: number;
    defectFound: boolean;
    defectSummary: string;
  }) => void;
  completeWorkOrder: (workOrderId: string) => void;
  submitPatientClearance: (
    visitId: string,
    payload: {
      contraindicationFlags: string[];
      signatureDataUrl: string;
      payDepositNow: boolean;
    }
  ) => void;
  clearContraindicationHold: (visitId: string, practitionerNote: string) => void;
  addIntakeVisit: (visit: Omit<IntakeVisit, 'id'>) => void;
  bulkImportIntakeVisits: (imported: IntakeVisit[], replaceExisting?: boolean) => void;
  deleteIntakeVisit: (id: string) => void;
  clearIntakeWorkspace: () => void;
  redeemPackageSession: (packageId: string) => void;
  addIntakePackage: (pkg: Omit<IntakePackage, 'id' | 'redeemedSessions'>) => void;
  recordProvisioningOrder: (order: Omit<ProvisioningOrder, 'id' | 'createdAt'>) => ProvisioningOrder;
  resetDemoWorkspace: () => void;
}

const defaultState: PersistedState = {
  subs: INITIAL_SHIELD_SUBS,
  releasedPayAppIds: [],
  assets: INITIAL_FLEET_ASSETS,
  workOrders: INITIAL_FLEET_WORK_ORDERS,
  visits: INITIAL_INTAKE_VISITS,
  packages: INITIAL_INTAKE_PACKAGES,
  orders: [],
};

const TavloStoreContext = createContext<TavloStoreContextValue | null>(null);

export const TavloStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState;
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        subs: parsed.subs ?? INITIAL_SHIELD_SUBS,
        releasedPayAppIds: parsed.releasedPayAppIds ?? [],
        assets: parsed.assets ?? INITIAL_FLEET_ASSETS,
        workOrders: parsed.workOrders ?? INITIAL_FLEET_WORK_ORDERS,
        visits: parsed.visits ?? INITIAL_INTAKE_VISITS,
        packages: parsed.packages ?? INITIAL_INTAKE_PACKAGES,
        orders: parsed.orders ?? [],
      };
    } catch {
      return defaultState;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted webviews
    }
  }, [state]);

  const addSubcontractor: TavloStoreContextValue['addSubcontractor'] = (sub) => {
    const next: ShieldSubcontractor = {
      ...sub,
      id: `sub-${Date.now().toString().slice(-5)}`,
    };
    setState((prev) => ({ ...prev, subs: [next, ...prev.subs] }));
  };

  const bulkImportSubcontractors: TavloStoreContextValue['bulkImportSubcontractors'] = (
    imported,
    replaceExisting = false
  ) => {
    setState((prev) => ({
      ...prev,
      subs: replaceExisting ? imported : [...imported, ...prev.subs],
    }));
  };

  const deleteSubcontractor = (id: string) => {
    setState((prev) => ({ ...prev, subs: prev.subs.filter((s) => s.id !== id) }));
  };

  const clearShieldWorkspace = () => {
    setState((prev) => ({ ...prev, subs: [], releasedPayAppIds: [] }));
  };

  const submitSubcontractorCoi: TavloStoreContextValue['submitSubcontractorCoi'] = (
    id,
    payload
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      subs: prev.subs.map((s) =>
        s.id === id
          ? {
              ...s,
              ...payload,
              coiUploadedAt: today,
            }
          : s
      ),
    }));
  };

  const releaseSubPayApp = (id: string) => {
    setState((prev) => ({
      ...prev,
      releasedPayAppIds: prev.releasedPayAppIds.includes(id)
        ? prev.releasedPayAppIds
        : [...prev.releasedPayAppIds, id],
      subs: prev.subs.map((s) => (s.id === id ? { ...s, pendingPayAppUsd: 0 } : s)),
    }));
  };

  const addFleetAsset: TavloStoreContextValue['addFleetAsset'] = (asset) => {
    const next: FleetAsset = {
      ...asset,
      id: `flt-${Date.now().toString().slice(-5)}`,
    };
    setState((prev) => ({ ...prev, assets: [next, ...prev.assets] }));
  };

  const bulkImportFleetAssets: TavloStoreContextValue['bulkImportFleetAssets'] = (
    imported,
    replaceExisting = false
  ) => {
    setState((prev) => ({
      ...prev,
      assets: replaceExisting ? imported : [...imported, ...prev.assets],
    }));
  };

  const deleteFleetAsset = (id: string) => {
    setState((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.id !== id),
      workOrders: prev.workOrders.filter((w) => w.assetId !== id),
    }));
  };

  const clearFleetWorkspace = () => {
    setState((prev) => ({ ...prev, assets: [], workOrders: [] }));
  };

  const submitDriverDvir: TavloStoreContextValue['submitDriverDvir'] = ({
    assetId,
    operatorName,
    odometerMiles,
    engineHours,
    defectFound,
    defectSummary,
  }) => {
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    setState((prev) => {
      const target = prev.assets.find((a) => a.id === assetId);
      if (!target) return prev;

      const updatedAssets = prev.assets.map((a) =>
        a.id === assetId
          ? {
              ...a,
              assignedOperator: operatorName || a.assignedOperator,
              odometerMiles: odometerMiles > 0 ? odometerMiles : a.odometerMiles,
              engineHours: engineHours > 0 ? engineHours : a.engineHours,
              lockedOutOfService: defectFound ? true : a.lockedOutOfService,
              lastDvirAt: stamp,
            }
          : a
      );

      if (!defectFound) {
        return { ...prev, assets: updatedAssets };
      }

      const newOrder: FleetWorkOrder = {
        id: `wo-${Date.now().toString().slice(-5)}`,
        assetId: target.id,
        unitCode: target.unitCode,
        source: 'dvir_defect',
        summary: defectSummary || 'Driver pre-trip DVIR safety defect lockout',
        severity: 'critical_lockout',
        partsCostUsd: 190,
        laborCostUsd: 240,
        status: 'open',
        reportedBy: operatorName || target.assignedOperator,
        createdAt: stamp,
      };

      return {
        ...prev,
        assets: updatedAssets,
        workOrders: [newOrder, ...prev.workOrders],
      };
    });
  };

  const completeWorkOrder = (workOrderId: string) => {
    setState((prev) => {
      const wo = prev.workOrders.find((w) => w.id === workOrderId);
      if (!wo) return prev;

      const updatedOrders = prev.workOrders.map((w) =>
        w.id === workOrderId ? { ...w, status: 'completed' as const } : w
      );

      const otherOpenLockouts = updatedOrders.some(
        (w) => w.assetId === wo.assetId && w.status === 'open' && w.severity === 'critical_lockout'
      );

      const updatedAssets = prev.assets.map((a) => {
        if (a.id !== wo.assetId) return a;
        const advanceMiles =
          wo.source === 'scheduled_pm' && a.category !== 'heavy_equipment'
            ? a.odometerMiles + 5000
            : a.pmDueMiles;
        const advanceHours =
          wo.source === 'scheduled_pm' && a.pmDueHours > 0
            ? Number((a.engineHours + 250).toFixed(1))
            : a.pmDueHours;

        return {
          ...a,
          lockedOutOfService: otherOpenLockouts,
          pmDueMiles: advanceMiles,
          pmDueHours: advanceHours,
        };
      });

      return {
        ...prev,
        assets: updatedAssets,
        workOrders: updatedOrders,
      };
    });
  };

  const submitPatientClearance: TavloStoreContextValue['submitPatientClearance'] = (
    visitId,
    { contraindicationFlags, signatureDataUrl, payDepositNow }
  ) => {
    setState((prev) => ({
      ...prev,
      visits: prev.visits.map((v) =>
        v.id === visitId
          ? {
              ...v,
              contraindicationFlags,
              consentSigned: Boolean(signatureDataUrl) || v.consentSigned,
              signatureDataUrl: signatureDataUrl || v.signatureDataUrl,
              depositPaidUsd: payDepositNow ? v.depositRequiredUsd : v.depositPaidUsd,
            }
          : v
      ),
    }));
  };

  const clearContraindicationHold = (visitId: string, practitionerNote: string) => {
    setState((prev) => ({
      ...prev,
      visits: prev.visits.map((v) =>
        v.id === visitId
          ? {
              ...v,
              contraindicationFlags: [],
              clinicalNote: practitionerNote || 'Medical director reviewed and cleared protocol.',
            }
          : v
      ),
    }));
  };

  const addIntakeVisit: TavloStoreContextValue['addIntakeVisit'] = (visit) => {
    const next: IntakeVisit = {
      ...visit,
      id: `vis-${Date.now().toString().slice(-5)}`,
    };
    setState((prev) => ({ ...prev, visits: [next, ...prev.visits] }));
  };

  const bulkImportIntakeVisits: TavloStoreContextValue['bulkImportIntakeVisits'] = (
    imported,
    replaceExisting = false
  ) => {
    setState((prev) => ({
      ...prev,
      visits: replaceExisting ? imported : [...imported, ...prev.visits],
    }));
  };

  const deleteIntakeVisit = (id: string) => {
    setState((prev) => ({ ...prev, visits: prev.visits.filter((v) => v.id !== id) }));
  };

  const clearIntakeWorkspace = () => {
    setState((prev) => ({ ...prev, visits: [], packages: [] }));
  };

  const redeemPackageSession = (packageId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      packages: prev.packages.map((p) =>
        p.id === packageId && p.redeemedSessions < p.totalSessions
          ? {
              ...p,
              redeemedSessions: p.redeemedSessions + 1,
              lastRedeemedAt: today,
            }
          : p
      ),
    }));
  };

  const addIntakePackage: TavloStoreContextValue['addIntakePackage'] = (pkg) => {
    const next: IntakePackage = {
      ...pkg,
      redeemedSessions: 0,
      id: `pkg-${Date.now().toString().slice(-5)}`,
    };
    setState((prev) => ({ ...prev, packages: [next, ...prev.packages] }));
  };

  const recordProvisioningOrder: TavloStoreContextValue['recordProvisioningOrder'] = (order) => {
    const created: ProvisioningOrder = {
      ...order,
      id: `TVL-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setState((prev) => ({ ...prev, orders: [created, ...prev.orders] }));
    return created;
  };

  const resetDemoWorkspace = () => {
    setState(defaultState);
  };

  return (
    <TavloStoreContext.Provider
      value={{
        ...state,
        addSubcontractor,
        bulkImportSubcontractors,
        deleteSubcontractor,
        clearShieldWorkspace,
        submitSubcontractorCoi,
        releaseSubPayApp,
        addFleetAsset,
        bulkImportFleetAssets,
        deleteFleetAsset,
        clearFleetWorkspace,
        submitDriverDvir,
        completeWorkOrder,
        submitPatientClearance,
        clearContraindicationHold,
        addIntakeVisit,
        bulkImportIntakeVisits,
        deleteIntakeVisit,
        clearIntakeWorkspace,
        redeemPackageSession,
        addIntakePackage,
        recordProvisioningOrder,
        resetDemoWorkspace,
      }}
    >
      {children}
    </TavloStoreContext.Provider>
  );
};

export function useTavloStore(): TavloStoreContextValue {
  const ctx = useContext(TavloStoreContext);
  if (!ctx) throw new Error('useTavloStore must be used inside TavloStoreProvider');
  return ctx;
}

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
