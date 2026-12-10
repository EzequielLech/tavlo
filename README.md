# TAVLO — Operational Software for High-Liability Businesses

**Build what matters.** TAVLO engineers focused, multi-tenant systems of record for physical operations where a single expired insurance certificate, missed brake defect, or unscreened clinical contraindication costs thousands in a single afternoon.

- **Live Production Platform:** [https://tavlo-studio.vercel.app](https://tavlo-studio.vercel.app)
- **Direct Tenant Provisioning & 48h Setup ($249–$349/mo):** [https://tavlo-studio.vercel.app/checkout](https://tavlo-studio.vercel.app/checkout)
- **Commercial White-Label Agency Resale License ($99 One-Time · Instant 1-Click Wallet Unlock):** [Unlock Unlimited Client Resale Rights ($99) →](https://chainguard-studio-production.up.railway.app/paygate/pay?merchant=0x4Ed4D0750453C027FA8398067d5af980Bcc9B6eD&amount=99&network=base&title=TAVLO+v2.3+Commercial+White-Label+Agency+License&issue_pass=1&billing_days=3650)
- **Instagram:** [@tavlohq](https://www.instagram.com/tavlohq/)

---

## 1. Production Vertical Operating Systems

| System | Live Workspace | Isolated Zero-Login External Portal | Target Operators (US / UK / CA / AU / UAE / EU) | Core Compliance & Financial Gate | Flat Organization License |
|---|---|---|---|---|---|
| **01 · TAVLO Shield** | [`/shield`](https://tavlo-studio.vercel.app/shield) | [`/shield?portal=vendor`](https://tavlo-studio.vercel.app/shield?portal=vendor) | Commercial & Custom General Contractors | Automatic pay-application hold when ACORD 25 GL ($1M/$2M), Workers' Comp, Additional Insured (CG 20 10 / 20 37), or W-9 lapses | **$299/mo** (+$499 48h migration, waived on annual) |
| **02 · TAVLO Fleet** | [`/fleet`](https://tavlo-studio.vercel.app/fleet) | [`/fleet?portal=dvir`](https://tavlo-studio.vercel.app/fleet?portal=dvir) | Civil, Excavation, HVAC, Septic & Commercial Fleets (5–35 units) | Dual odometer-mile & heavy-equipment engine-hour PM triggers + 60-second cab QR DVIR automatic Out-of-Service lockout | **$249/mo** (+$499 48h migration, waived on annual) |
| **03 · TAVLO Intake** | [`/intake`](https://tavlo-studio.vercel.app/intake) | [`/intake?portal=patient`](https://tavlo-studio.vercel.app/intake?portal=patient) | Cash-Pay MedSpas, Cosmetic Dental & Specialty Clinics | 48-hour pre-visit medication red-flag screening, canvas e-signature informed consent, deposit verification & multi-session package liability ledger | **$349/mo** (+$499 48h migration, waived on annual) |

---

## 2. Multi-Tenant Architecture & Security Boundaries

```mermaid
flowchart LR
  subgraph External["Zero-Login Scoped Magic Links"]
    V["Subcontractor (?portal=vendor)"]
    D["Fleet Operator (?portal=dvir)"]
    P["Clinic Patient (?portal=patient)"]
  end

  subgraph Core["TAVLO Engine (React 19 + Strict TypeScript 5.8)"]
    CSV["RFC-4180 Bulk CSV Importer"]
    Gate["Deterministic Compliance & Lockout Rules"]
    Checkout["Global Settlement (USDC -10% / Corporate Invoice)"]
  end

  subgraph DB["PostgreSQL Multi-Tenant Boundary"]
    RLS["Row-Level Security (org_id isolation)"]
  end

  V --> Gate
  D --> Gate
  P --> Gate
  CSV --> Gate
  Gate --> RLS
  Checkout --> RLS
```

### Key Engineering Capabilities (`v2.3.0`)
- **Strict PostgreSQL Row-Level Security (`RLS`):** Defined in [`supabase/migrations/001_tavlo_multi_tenant_rls.sql`](supabase/migrations/001_tavlo_multi_tenant_rls.sql), isolating every tenant organization (`org_id`) at the database policy layer.
- **Role-Isolated External Portals (`?portal=vendor|dvir|patient`):** Strips internal navigation, financial exposure, retainage figures, and sibling records when subcontractors, drivers, or patients open their mobile magic link.
- **RFC-4180 Bulk CSV Migration (`src/lib/csvImporter.ts`):** Import existing Procore/Excel subcontractor rosters, fleet unit sheets, or clinic schedules in seconds, plus one-click clean CSV template downloads and carrier audit exports.
- **Frictionless International B2B Settlement (`/checkout`):**
  - **Full Production Tenant** (Monthly + $499 48h white-glove migration, or Annual with 17% savings + setup fee waived).
  - **48h Turnkey Setup Kickoff** ($499 flat dedicated engineering migration).
  - **Dual Settlement Rails:** Direct non-custodial `USDC` / `USDT` (Base, Arbitrum, Polygon, Solana, Ethereum) & `BTC` with an automatic **10% treasury discount**, or Commercial Card / ACH Invoice.

---

## 3. Local Development & Verification

```bash
npm install
npm test        # Runs Vitest deterministic compliance, pricing & CSV suite
npm run build   # Runs strict TypeScript (tsc -b) + Vite production bundle
```

---

## 4. Direct Engineering & Commercial Desk

- **Web:** [https://tavlo-studio.vercel.app](https://tavlo-studio.vercel.app)
- **Provisioning:** [https://tavlo-studio.vercel.app/checkout](https://tavlo-studio.vercel.app/checkout)
- **Instagram:** [https://www.instagram.com/tavlohq/](https://www.instagram.com/tavlohq/)
- **Email:** `ezequiellich44@gmail.com`
