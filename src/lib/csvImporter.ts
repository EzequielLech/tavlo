import { AssetCategory, FleetAsset, IntakeVisit, ShieldSubcontractor } from './types';

/**
 * RFC-4180 compliant CSV parser (handles quoted commas and CRLF/LF).
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '').trim();
  if (!text) return [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function parseBool(val: string | undefined, fallback = false): boolean {
  if (!val) return fallback;
  const v = val.trim().toLowerCase();
  return v === 'yes' || v === 'true' || v === '1' || v === 'y' || v === 'verified' || v === 'signed';
}

function parseNum(val: string | undefined, fallback = 0): number {
  if (!val) return fallback;
  const cleaned = val.replace(/[$,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const SHIELD_TEMPLATE_CSV = [
  'Subcontractor,Trade,StateLicense,Email,Project,PendingPayAppUSD,GLLimitUSD,GLExpiry,WCExpiry,W9Verified,AdditionalInsured',
  '"Ironclad Steel Erection LLC","Structural Steel","TX-STL-8821","compliance@ironcladsteel.us","Downtown Medical Tower",46500,2000000,2027-09-30,2027-09-30,YES,YES',
  '"Gulf Coast Glazing Inc","Curtain Wall & Glass","FL-GLZ-1940","ap@gulfcoastglazing.com","Downtown Medical Tower",31200,2000000,2026-11-15,2027-05-20,YES,NO',
  '"Piedmont Fire Protection","Fire Sprinkler","NC-FPR-4412","office@piedmontfire.us","Eastside Distribution Hub",22800,1000000,2026-12-22,2027-06-15,NO,YES',
].join('\n');

export function importShieldSubcontractorsFromCsv(csvText: string): ShieldSubcontractor[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const dataRows = rows.slice(1);
  const stamp = Date.now();

  return dataRows
    .filter((r) => r[0]?.length > 0)
    .map((r, idx) => ({
      id: `sub-csv-${stamp}-${idx}`,
      legalName: r[0],
      trade: r[1] || 'Specialty Trade',
      stateLicense: r[2] || 'LIC-ON-FILE',
      contactEmail: r[3] || 'compliance@vendor.us',
      projectName: r[4] || 'Active Commercial Job',
      pendingPayAppUsd: parseNum(r[5], 0),
      glLimitUsd: parseNum(r[6], 2_000_000),
      glExpiry: r[7] || '2027-06-30',
      wcExpiry: r[8] || '2027-06-30',
      w9Verified: parseBool(r[9], false),
      additionalInsuredVerified: parseBool(r[10], false),
      coiFileName: 'Imported_CSV_Roster.csv',
    }));
}

export const FLEET_TEMPLATE_CSV = [
  'UnitCode,AssetName,Category,VINOrSerial,Operator,OdometerMiles,PMDueMiles,EngineHours,PMDueHours,DOTAnnualExpiry',
  '"TRK-21","2024 Peterbilt 567 Tri-Axle Dump","truck","1NPCLP0X5RD812304","B. Henderson",64210,64500,2180,2250,2027-07-15',
  '"EX-12","John Deere 85G Midi Excavator","heavy_equipment","1FF085GXKCG309112","L. Morales",0,0,1491.5,1500,2027-09-01',
  '"VAC-08","Freightliner M2 2,500-Gal Septic Vac","truck","3ALACXFC7PDNZ4410","K. Vance",91400,95000,3840,4000,2026-11-20',
].join('\n');

export function importFleetAssetsFromCsv(csvText: string): FleetAsset[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const dataRows = rows.slice(1);
  const stamp = Date.now();

  return dataRows
    .filter((r) => r[0]?.length > 0)
    .map((r, idx) => {
      const rawCat = (r[2] || '').toLowerCase();
      const category: AssetCategory =
        rawCat.includes('heavy') || rawCat.includes('excav') || rawCat.includes('equip')
          ? 'heavy_equipment'
          : rawCat.includes('trail')
          ? 'trailer'
          : 'truck';
      const miles = category === 'heavy_equipment' ? 0 : parseNum(r[5], 0);
      const pmMiles = category === 'heavy_equipment' ? 0 : parseNum(r[6], miles + 5000);
      const hours = parseNum(r[7], 0);
      const pmHours = parseNum(r[8], hours + 250);

      return {
        id: `flt-csv-${stamp}-${idx}`,
        unitCode: r[0].toUpperCase(),
        name: r[1] || 'Commercial Fleet Unit',
        category,
        vinOrSerial: r[3] || 'VIN-ON-FILE',
        assignedOperator: r[4] || 'Assigned Crew',
        odometerMiles: miles,
        pmDueMiles: pmMiles,
        engineHours: hours,
        pmDueHours: pmHours,
        dotAnnualExpiry: r[9] || '2027-06-30',
        lockedOutOfService: false,
      };
    });
}

export const INTAKE_TEMPLATE_CSV = [
  'PatientName,Email,Procedure,Practitioner,Time,Suite,DepositPaidUSD,DepositRequiredUSD,ConsentSigned,Contraindications,ConsumableLot',
  '"Victoria Mercer","v.mercer@client.com","Morpheus8 Full Face + PRP","Dr. Elena Rostova, MD","10:00 AM","Suite 1",250,250,YES,"","M8-LOT-8841"',
  '"Julian Thorne","j.thorne@client.com","Sciton BBL HERO Corrective","Lauren Hayes, NP-C","11:30 AM","Laser Suite B",200,200,YES,"Doxycycline within 7 days","BBL-515-A"',
  '"Natalie Brooks","n.brooks@client.com","Sculptra 2-Vial Structural","Dr. Elena Rostova, MD","02:00 PM","Suite 2",0,300,NO,"","GAL-SCU-7731"',
].join('\n');

export function importIntakeVisitsFromCsv(csvText: string): IntakeVisit[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const dataRows = rows.slice(1);
  const stamp = Date.now();

  return dataRows
    .filter((r) => r[0]?.length > 0)
    .map((r, idx) => ({
      id: `vis-csv-${stamp}-${idx}`,
      patientName: r[0],
      patientEmail: r[1] || 'patient@clinic.com',
      procedureName: r[2] || 'Scheduled Clinical Procedure',
      practitionerName: r[3] || 'Lead Practitioner',
      appointmentTime: r[4] || '09:00 AM',
      roomLabel: r[5] || 'Suite 1',
      depositPaidUsd: parseNum(r[6], 0),
      depositRequiredUsd: parseNum(r[7], 200),
      consentSigned: parseBool(r[8], false),
      contraindicationFlags: r[9] ? r[9].split(';').map((s) => s.trim()).filter(Boolean) : [],
      consumableLotNumber: r[10] || 'LOT-ASSIGNED',
    }));
}
