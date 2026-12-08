import {
  BillingCycle,
  ChairReadinessStatus,
  FleetAsset,
  FleetEvaluation,
  IntakePackage,
  IntakeVisit,
  PaymentRail,
  ProductId,
  ShieldEvaluation,
  ShieldSubcontractor,
} from './types';

const MS_PER_DAY = 86_400_000;

export function daysBetween(targetIsoDate: string, referenceIsoDate: string): number {
  const target = new Date(`${targetIsoDate}T00:00:00Z`).getTime();
  const ref = new Date(`${referenceIsoDate}T00:00:00Z`).getTime();
  return Math.round((target - ref) / MS_PER_DAY);
}

export const MIN_REQUIRED_GL_LIMIT_USD = 1_000_000;

export function evaluateSubcontractorCompliance(
  sub: ShieldSubcontractor,
  referenceIsoDate = '2026-12-08'
): ShieldEvaluation {
  const reasons: string[] = [];
  const glDays = daysBetween(sub.glExpiry, referenceIsoDate);
  const wcDays = daysBetween(sub.wcExpiry, referenceIsoDate);
  const minDaysRemaining = Math.min(glDays, wcDays);

  let hardHold = false;

  if (!sub.w9Verified) {
    hardHold = true;
    reasons.push('Missing verified IRS Form W-9 / Tax ID');
  }
  if (!sub.additionalInsuredVerified) {
    hardHold = true;
    reasons.push('Missing Additional Insured CG 20 10 / 20 37 endorsement');
  }
  if (sub.glLimitUsd < MIN_REQUIRED_GL_LIMIT_USD) {
    hardHold = true;
    reasons.push(`General Liability limit below $1,000,000 minimum ($${sub.glLimitUsd.toLocaleString('en-US')})`);
  }
  if (glDays < 0) {
    hardHold = true;
    reasons.push(`General Liability expired ${Math.abs(glDays)}d ago (${sub.glExpiry})`);
  }
  if (wcDays < 0) {
    hardHold = true;
    reasons.push(`Workers' Compensation expired ${Math.abs(wcDays)}d ago (${sub.wcExpiry})`);
  }

  if (hardHold) {
    return {
      status: 'HOLD_PAY_APP',
      canReleasePayApp: false,
      reasons,
      minDaysRemaining,
    };
  }

  if (glDays <= 30 || wcDays <= 30) {
    if (glDays <= 30) reasons.push(`General Liability renews in ${glDays}d (${sub.glExpiry})`);
    if (wcDays <= 30) reasons.push(`Workers' Comp renews in ${wcDays}d (${sub.wcExpiry})`);
    return {
      status: 'EXPIRING_SOON',
      canReleasePayApp: true,
      reasons,
      minDaysRemaining,
    };
  }

  return {
    status: 'VERIFIED',
    canReleasePayApp: true,
    reasons: ['ACORD 25 COI, Additional Insured, Workers Comp, and W-9 verified'],
    minDaysRemaining,
  };
}

export function evaluateFleetAssetHealth(
  asset: FleetAsset,
  referenceIsoDate = '2026-12-08'
): FleetEvaluation {
  const reasons: string[] = [];
  const milesRemaining = asset.pmDueMiles - asset.odometerMiles;
  const hoursRemaining = Number((asset.pmDueHours - asset.engineHours).toFixed(1));
  const dotDaysRemaining = daysBetween(asset.dotAnnualExpiry, referenceIsoDate);

  let outOfService = false;

  if (asset.lockedOutOfService) {
    outOfService = true;
    reasons.push('Critical DVIR pre-trip defect lockout active');
  }
  if (dotDaysRemaining < 0) {
    outOfService = true;
    reasons.push(`DOT Annual Inspection expired ${Math.abs(dotDaysRemaining)}d ago`);
  }

  if (outOfService) {
    return {
      status: 'OUT_OF_SERVICE',
      reasons,
      milesRemaining,
      hoursRemaining,
      dotDaysRemaining,
    };
  }

  let pmDue = false;
  if (asset.category !== 'heavy_equipment' && milesRemaining <= 350) {
    pmDue = true;
    reasons.push(
      milesRemaining <= 0
        ? `Overdue PM by ${Math.abs(milesRemaining).toLocaleString('en-US')} mi`
        : `PM service due in ${milesRemaining.toLocaleString('en-US')} mi`
    );
  }
  if (asset.pmDueHours > 0 && hoursRemaining <= 15) {
    pmDue = true;
    reasons.push(
      hoursRemaining <= 0
        ? `Overdue hydraulic/engine PM by ${Math.abs(hoursRemaining)} hrs`
        : `Engine-hour PM due in ${hoursRemaining} hrs`
    );
  }
  if (dotDaysRemaining <= 21) {
    pmDue = true;
    reasons.push(`DOT Annual Inspection due in ${dotDaysRemaining}d`);
  }

  if (pmDue) {
    return {
      status: 'PM_DUE',
      reasons,
      milesRemaining,
      hoursRemaining,
      dotDaysRemaining,
    };
  }

  return {
    status: 'IN_SERVICE',
    reasons: ['Cleared for dispatch â€” DOT & PM intervals within tolerance'],
    milesRemaining,
    hoursRemaining,
    dotDaysRemaining,
  };
}

export function evaluateClinicVisitReadiness(visit: IntakeVisit): {
  status: ChairReadinessStatus;
  summary: string;
} {
  if (visit.contraindicationFlags.length > 0) {
    return {
      status: 'CONTRAINDICATION_HOLD',
      summary: `Medical review required: ${visit.contraindicationFlags.join(', ')}`,
    };
  }
  if (!visit.consentSigned) {
    return {
      status: 'MISSING_CONSENT',
      summary: 'Procedure informed consent signature pending',
    };
  }
  if (visit.depositPaidUsd < visit.depositRequiredUsd) {
    const balance = visit.depositRequiredUsd - visit.depositPaidUsd;
    return {
      status: 'DEPOSIT_DUE',
      summary: `Pre-visit deposit short by $${balance.toLocaleString('en-US')}`,
    };
  }
  return {
    status: 'READY_FOR_CHAIR',
    summary: `Cleared for ${visit.roomLabel} Â· Lot ${visit.consumableLotNumber || 'assigned at chair'}`,
  };
}

export function computePackageBalance(pkg: IntakePackage): {
  remainingSessions: number;
  unitSessionValueUsd: number;
  deferredRevenueUsd: number;
  recognizedRevenueUsd: number;
  canRedeem: boolean;
} {
  const remainingSessions = Math.max(0, pkg.totalSessions - pkg.redeemedSessions);
  const unitSessionValueUsd = pkg.totalValueUsd / pkg.totalSessions;
  const recognizedRevenueUsd = Math.round(unitSessionValueUsd * pkg.redeemedSessions);
  const deferredRevenueUsd = Math.max(0, pkg.totalValueUsd - recognizedRevenueUsd);
  return {
    remainingSessions,
    unitSessionValueUsd: Math.round(unitSessionValueUsd),
    deferredRevenueUsd,
    recognizedRevenueUsd,
    canRedeem: remainingSessions > 0,
  };
}

export const PRODUCT_CATALOG: Record<
  ProductId,
  {
    id: ProductId;
    code: string;
    name: string;
    sector: string;
    tagline: string;
    monthlyUsd: number;
    setupUsd: number;
    unitLimitLabel: string;
    roiAnchor: string;
  }
> = {
  shield: {
    id: 'shield',
    code: '01 / CONSTRUCTION & TRADES',
    name: 'TAVLO Shield',
    sector: 'Commercial & Residential General Contractors (US / UK / AU)',
    tagline: 'Block uninsured subcontractor pay apps before audit day',
    monthlyUsd: 299,
    setupUsd: 499,
    unitLimitLabel: 'Up to 75 active subcontractors & unlimited projects',
    roiAnchor: 'Prevents $15,000â€“$45,000 workers-comp back-charge penalties at annual carrier audit.',
  },
  fleet: {
    id: 'fleet',
    code: '02 / FLEET & HEAVY EQUIPMENT',
    name: 'TAVLO Fleet',
    sector: 'HVAC, Landscaping, Septic & Excavation Fleets (5â€“35 units)',
    tagline: 'DOT pre-trip DVIR lockouts and engine-hour maintenance in one log',
    monthlyUsd: 249,
    setupUsd: 499,
    unitLimitLabel: 'Up to 25 trucks, trailers, skid steers, and excavators',
    roiAnchor: 'Stops one $8,500 hydraulic pump failure or roadside DOT out-of-service citation.',
  },
  intake: {
    id: 'intake',
    code: '03 / SPECIALTY CLINICS & MEDSPAS',
    name: 'TAVLO Intake',
    sector: 'Cash-Pay MedSpas, Physical Therapy & Cosmetic Dental Practices',
    tagline: 'Every chair cleared: consents, red-flag screening, deposits, and packages',
    monthlyUsd: 349,
    setupUsd: 499,
    unitLimitLabel: 'Up to 10 practitioners, unlimited pre-visit clearances & packages',
    roiAnchor: 'Eliminates $400â€“$1,100 unready-chair losses and tracks prepaid multi-session liability.',
  },
};

export function computeCheckoutPricing(
  product: ProductId,
  cycle: BillingCycle,
  rail: PaymentRail
): {
  subscriptionUsd: number;
  setupUsd: number;
  subtotalUsd: number;
  discountUsd: number;
  totalDueUsd: number;
  effectiveMonthlyUsd: number;
} {
  const item = PRODUCT_CATALOG[product];
  const subscriptionUsd = cycle === 'annual' ? item.monthlyUsd * 10 : item.monthlyUsd; // 2 months free on annual
  const setupUsd = cycle === 'annual' ? 0 : item.setupUsd; // White-glove setup waived on annual commitment
  const subtotalUsd = subscriptionUsd + setupUsd;
  const discountUsd = rail === 'usdc_instant' ? Math.round(subtotalUsd * 0.1) : 0; // 10% instant settlement discount
  const totalDueUsd = subtotalUsd - discountUsd;
  const effectiveMonthlyUsd =
    cycle === 'annual' ? Math.round((subscriptionUsd - (rail === 'usdc_instant' ? Math.round(subscriptionUsd * 0.1) : 0)) / 12) : item.monthlyUsd;

  return {
    subscriptionUsd,
    setupUsd,
    subtotalUsd,
    discountUsd,
    totalDueUsd,
    effectiveMonthlyUsd,
  };
}
