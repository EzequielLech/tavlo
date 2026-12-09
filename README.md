# TAVLO — Operational Software for High-Liability Businesses

**Build what matters.** TAVLO designs and operates focused multi-tenant systems of record where one missed insurance certificate, failed roadside DOT inspection, or unscreened clinical visit costs thousands.

## Production Vertical Systems

| System | Route | Target Operators (US / UK / CA / AU) | Core Operational Gate | Pricing |
|---|---|---|---|---|
| **TAVLO Shield** | `/shield` | Commercial & Residential General Contractors | ACORD 25 COI ($1M/$2M GL), Workers' Comp, Additional Insured & W-9 Pay-App Hold Engine + Zero-Login Subcontractor Upload Link | **$299/mo** (+$499 white-glove migration) |
| **TAVLO Fleet** | `/fleet` | Commercial Fleets, HVAC, Septic & Heavy Equipment (5–35 units) | Dual Odometer-Mile & Engine-Hour PM Triggers + 60-Second Driver Pre-Trip DVIR Automatic Out-of-Service Lockout | **$249/mo** (+$499 white-glove migration) |
| **TAVLO Intake** | `/intake` | Cash-Pay MedSpas, Physical Therapy & Specialty Clinics | Pre-Visit Contraindication Screener, Canvas E-Signature Informed Consent, Deposit Gate & Multi-Session Deferred Package Ledger | **$349/mo** (+$499 white-glove migration) |

## Architecture & Security

- **Frontend:** React 19, TypeScript 5.8 (strict), Vite 6, Tailwind CSS (TAVLO Brand System v2.0: `Ink #0A0A0B`, `Paper #F4F2EC`, `Signal #FF4D00`, `Manrope` + `Geist Mono`).
- **Database & Multi-Tenant Isolation:** PostgreSQL + Row-Level Security (`supabase/migrations/001_tavlo_multi_tenant_rls.sql`) enforcing strict `org_id` tenant boundaries across every operational table.
- **Global Settlement:** Non-custodial treasury settlement (`USDC` / `USDT` on Base, Arbitrum, Polygon, Solana, Ethereum + `BTC` with 10% instant settlement discount) and Merchant-of-Record Corporate Card / ACH invoicing.

## Verification

```bash
npm test
npm run build
```

## Official Channels

- **Platform:** https://tavlo-studio.vercel.app
- **Instagram:** https://www.instagram.com/tavlohq/ (`@tavlohq`)
- **Contact:** `ezequiellich44@gmail.com`
