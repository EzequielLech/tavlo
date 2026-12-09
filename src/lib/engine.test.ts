import { describe, expect, it } from 'vitest';
import {
  FLEET_TEMPLATE_CSV,
  INTAKE_TEMPLATE_CSV,
  SHIELD_TEMPLATE_CSV,
  importFleetAssetsFromCsv,
  importIntakeVisitsFromCsv,
  importShieldSubcontractorsFromCsv,
} from './csvImporter';
import {
  computeCheckoutPricing,
  computePackageBalance,
  evaluateClinicVisitReadiness,
  evaluateFleetAssetHealth,
  evaluateSubcontractorCompliance,
} from './engine';
import { FleetAsset, IntakePackage, IntakeVisit, ShieldSubcontractor } from './types';

describe('TAVLO core operational engines & CSV bulk importers', () => {
  it('locks subcontractor pay apps when COI is expired, below $1M GL, or missing W-9', () => {
    const expiredSub: ShieldSubcontractor = {
      id: 'sub-1',
      legalName: 'Apex Framing LLC',
      trade: 'Structural Framing',
      contactEmail: 'ap@apexframing.us',
      stateLicense: 'TX-88412',
      projectName: 'Oakridge Retail Shell',
      pendingPayAppUsd: 18400,
      w9Verified: true,
      additionalInsuredVerified: true,
      glLimitUsd: 2_000_000,
      glExpiry: '2026-11-30',
      wcExpiry: '2027-04-15',
    };

    const evalExpired = evaluateSubcontractorCompliance(expiredSub, '2026-12-08');
    expect(evalExpired.status).toBe('HOLD_PAY_APP');
    expect(evalExpired.canReleasePayApp).toBe(false);

    const verifiedSub: ShieldSubcontractor = {
      ...expiredSub,
      glExpiry: '2027-06-20',
    };
    const evalOk = evaluateSubcontractorCompliance(verifiedSub, '2026-12-08');
    expect(evalOk.status).toBe('VERIFIED');
    expect(evalOk.canReleasePayApp).toBe(true);
  });

  it('flags fleet units OUT_OF_SERVICE on critical DVIR lockout and PM_DUE on engine-hour threshold', () => {
    const excavator: FleetAsset = {
      id: 'flt-1',
      unitCode: 'EX-104',
      name: 'CAT 308 Mini Excavator',
      category: 'heavy_equipment',
      vinOrSerial: 'CAT0308J99214',
      assignedOperator: 'M. Callahan',
      odometerMiles: 0,
      pmDueMiles: 0,
      engineHours: 492.5,
      pmDueHours: 500,
      dotAnnualExpiry: '2027-08-01',
      lockedOutOfService: false,
    };

    const pmEval = evaluateFleetAssetHealth(excavator, '2026-12-08');
    expect(pmEval.status).toBe('PM_DUE');
    expect(pmEval.hoursRemaining).toBe(7.5);

    const lockedEval = evaluateFleetAssetHealth(
      { ...excavator, lockedOutOfService: true },
      '2026-12-08'
    );
    expect(lockedEval.status).toBe('OUT_OF_SERVICE');
  });

  it('evaluates clinic chair readiness and multi-session deferred package balance accurately', () => {
    const visit: IntakeVisit = {
      id: 'vis-1',
      patientName: 'Claire Vance',
      patientEmail: 'claire.v@example.com',
      procedureName: 'BBL Photofacial + Morpheus8',
      practitionerName: 'Dr. H. Sterling',
      appointmentTime: '10:30 AM',
      roomLabel: 'Suite 2',
      consentSigned: true,
      depositPaidUsd: 250,
      depositRequiredUsd: 250,
      contraindicationFlags: ['Isotretinoin within 6 months'],
      consumableLotNumber: 'LOT-M8-4419',
    };

    expect(evaluateClinicVisitReadiness(visit).status).toBe('CONTRAINDICATION_HOLD');

    const cleanVisit = { ...visit, contraindicationFlags: [] };
    expect(evaluateClinicVisitReadiness(cleanVisit).status).toBe('READY_FOR_CHAIR');

    const pkg: IntakePackage = {
      id: 'pkg-1',
      patientName: 'Claire Vance',
      packageTitle: '6-Session Post-Op PT & Laser Protocol',
      totalValueUsd: 2400,
      totalSessions: 6,
      redeemedSessions: 2,
    };
    const balance = computePackageBalance(pkg);
    expect(balance.remainingSessions).toBe(4);
    expect(balance.recognizedRevenueUsd).toBe(800);
    expect(balance.deferredRevenueUsd).toBe(1600);
  });

  it('calculates checkout pricing with white-glove setup waiver on annual and 10% USDC instant discount', () => {
    const monthlyCard = computeCheckoutPricing('shield', 'monthly', 'corporate_invoice');
    expect(monthlyCard.subscriptionUsd).toBe(299);
    expect(monthlyCard.setupUsd).toBe(499);
    expect(monthlyCard.totalDueUsd).toBe(798);

    const monthlyUsdc = computeCheckoutPricing('shield', 'monthly', 'usdc_instant');
    expect(monthlyUsdc.discountUsd).toBe(80);
    expect(monthlyUsdc.totalDueUsd).toBe(718);

    const annualCard = computeCheckoutPricing('shield', 'annual', 'corporate_invoice');
    expect(annualCard.setupUsd).toBe(0);
    expect(annualCard.subscriptionUsd).toBe(2990);
  });

  it('parses RFC-4180 CSV templates cleanly across Shield, Fleet, and Intake', () => {
    const subs = importShieldSubcontractorsFromCsv(SHIELD_TEMPLATE_CSV);
    expect(subs).toHaveLength(3);
    expect(subs[0].legalName).toBe('Ironclad Steel Erection LLC');
    expect(evaluateSubcontractorCompliance(subs[0], '2026-12-08').status).toBe('VERIFIED');
    expect(evaluateSubcontractorCompliance(subs[1], '2026-12-08').status).toBe('HOLD_PAY_APP');

    const fleet = importFleetAssetsFromCsv(FLEET_TEMPLATE_CSV);
    expect(fleet).toHaveLength(3);
    expect(fleet[1].category).toBe('heavy_equipment');
    expect(evaluateFleetAssetHealth(fleet[1], '2026-12-08').status).toBe('PM_DUE');
    expect(evaluateFleetAssetHealth(fleet[2], '2026-12-08').status).toBe('OUT_OF_SERVICE');

    const visits = importIntakeVisitsFromCsv(INTAKE_TEMPLATE_CSV);
    expect(visits).toHaveLength(3);
    expect(evaluateClinicVisitReadiness(visits[0]).status).toBe('READY_FOR_CHAIR');
    expect(evaluateClinicVisitReadiness(visits[1]).status).toBe('CONTRAINDICATION_HOLD');
    expect(evaluateClinicVisitReadiness(visits[2]).status).toBe('MISSING_CONSENT');
  });
});
