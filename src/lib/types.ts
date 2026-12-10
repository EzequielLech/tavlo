export type ProductId = 'shield' | 'fleet' | 'intake';

export type RouteView = 'home' | 'shield' | 'fleet' | 'intake' | 'checkout';

// 1. TAVLO SHIELD — General Contractor Subcontractor COI, W-9 & Pay-App Compliance
export interface ShieldSubcontractor {
  id: string;
  legalName: string;
  trade: string;
  contactEmail: string;
  stateLicense: string;
  projectName: string;
  pendingPayAppUsd: number;
  w9Verified: boolean;
  additionalInsuredVerified: boolean;
  glLimitUsd: number;
  glExpiry: string; // YYYY-MM-DD
  wcExpiry: string; // YYYY-MM-DD
  coiFileName?: string;
  coiUploadedAt?: string;
}

export type ShieldComplianceStatus = 'VERIFIED' | 'EXPIRING_SOON' | 'HOLD_PAY_APP';

export interface ShieldEvaluation {
  status: ShieldComplianceStatus;
  canReleasePayApp: boolean;
  reasons: string[];
  minDaysRemaining: number;
}

// 2. TAVLO FLEET — Commercial Fleet & Heavy Equipment DOT / Engine-Hour PM OS
export type AssetCategory = 'truck' | 'heavy_equipment' | 'trailer';

export interface FleetAsset {
  id: string;
  unitCode: string;
  name: string;
  category: AssetCategory;
  vinOrSerial: string;
  assignedOperator: string;
  odometerMiles: number;
  pmDueMiles: number;
  engineHours: number;
  pmDueHours: number;
  dotAnnualExpiry: string; // YYYY-MM-DD
  lockedOutOfService: boolean;
  lastDvirAt?: string;
}

export interface FleetWorkOrder {
  id: string;
  assetId: string;
  unitCode: string;
  source: 'dvir_defect' | 'scheduled_pm' | 'manual';
  summary: string;
  severity: 'critical_lockout' | 'routine';
  partsCostUsd: number;
  laborCostUsd: number;
  status: 'open' | 'completed';
  reportedBy: string;
  createdAt: string;
}

export type FleetHealthStatus = 'IN_SERVICE' | 'PM_DUE' | 'OUT_OF_SERVICE';

export interface FleetEvaluation {
  status: FleetHealthStatus;
  reasons: string[];
  milesRemaining: number;
  hoursRemaining: number;
  dotDaysRemaining: number;
}

// 3. TAVLO INTAKE — Specialty Clinic & MedSpa Chair-Readiness, Contraindications & Packages
export interface IntakeVisit {
  id: string;
  patientName: string;
  patientEmail: string;
  procedureName: string;
  practitionerName: string;
  appointmentTime: string;
  roomLabel: string;
  consentSigned: boolean;
  signatureDataUrl?: string;
  depositPaidUsd: number;
  depositRequiredUsd: number;
  contraindicationFlags: string[];
  consumableLotNumber: string;
  clinicalNote?: string;
}

export type ChairReadinessStatus =
  | 'READY_FOR_CHAIR'
  | 'CONTRAINDICATION_HOLD'
  | 'MISSING_CONSENT'
  | 'DEPOSIT_DUE';

export interface IntakePackage {
  id: string;
  patientName: string;
  packageTitle: string;
  totalValueUsd: number;
  totalSessions: number;
  redeemedSessions: number;
  lastRedeemedAt?: string;
}

// 4. INTERNATIONAL CHECKOUT & TENANT PROVISIONING
export type EngagementMode = 'production_tenant' | 'paid_sprint_setup';
export type BillingCycle = 'monthly' | 'annual';
export type PaymentRail = 'usdc_instant' | 'corporate_invoice';

export type CryptoNetworkId = 'base' | 'arbitrum' | 'polygon' | 'solana' | 'ethereum' | 'bitcoin';

export interface CryptoNetworkOption {
  id: CryptoNetworkId;
  label: string;
  asset: string;
  address: string;
  confirmationNote: string;
}

export interface ProvisioningOrder {
  id: string;
  backendOrderId?: string;
  engagementMode: EngagementMode;
  companyName: string;
  workEmail: string;
  country: string;
  product: ProductId;
  cycle: BillingCycle;
  rail: PaymentRail;
  network?: CryptoNetworkId;
  txHash?: string;
  cardCheckoutUrl?: string;
  deploymentNotes?: string;
  totalUsd: number;
  createdAt: string;
}
