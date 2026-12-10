// Vercel Serverless Function: routes buyer messages & checkout notifications
// straight to the private EzequielLech/tavlo-inbox repository (zero phone exposure).

interface InquiryPayload {
  kind?: string;
  companyName?: string;
  workEmail?: string;
  product?: string;
  country?: string;
  message?: string;
  backendOrderId?: string;
  engagementMode?: string;
  totalUsd?: number;
  txHash?: string;
}

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  let body: InquiryPayload = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  } catch {
    return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
  }

  const company = (body.companyName || 'Direct Prospect').trim().slice(0, 120);
  const email = (body.workEmail || '').trim().slice(0, 160);
  const product = (body.product || 'general').trim().slice(0, 40);
  const message = (body.message || '').trim().slice(0, 2000);
  const kind = (body.kind || 'inquiry').trim().slice(0, 40);

  if (!email && !message) {
    return res.status(400).json({ ok: false, error: 'Email or message required' });
  }

  const token = (process.env.GITHUB_INBOX_TOKEN || '').trim();
  const repo = (process.env.GITHUB_INBOX_REPO || 'EzequielLech/tavlo-inbox').trim();

  if (!token) {
    return res.status(202).json({ ok: true, stored: 'fallback_only' });
  }

  const prefix = kind === 'checkout' ? 'ORDER' : 'MSG';
  const title = `[${prefix}] ${company} (${product.toUpperCase()}) — ${email || 'no-email'}`;
  const issueBody = [
    `### TAVLO Inbound ${kind === 'checkout' ? 'Checkout / Provisioning Request' : 'Direct Buyer Message'}`,
    '',
    `- **Company / Organization:** ${company}`,
    `- **Work Email:** ${email || 'Not provided'}`,
    `- **Product / Vertical:** ${product}`,
    body.country ? `- **Jurisdiction:** ${body.country}` : null,
    body.engagementMode ? `- **Engagement Mode:** ${body.engagementMode}` : null,
    typeof body.totalUsd === 'number' ? `- **Quoted Total (USD):** $${body.totalUsd}` : null,
    body.backendOrderId ? `- **Railway Order ID:** \`${body.backendOrderId}\`` : null,
    body.txHash ? `- **TX Hash:** \`${body.txHash}\`` : null,
    '',
    '#### Buyer Message / Notes',
    message || '_No additional notes provided._',
    '',
    `_Captured at ${new Date().toISOString()}_`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  try {
    const ghResp = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'TAVLO-Message-Desk/1.0',
      },
      body: JSON.stringify({
        title,
        body: issueBody,
      }),
    });

    if (!ghResp.ok) {
      const errText = await ghResp.text();
      return res.status(502).json({ ok: false, error: 'Inbox relay error', detail: errText.slice(0, 200) });
    }

    const issue = (await ghResp.json()) as { number?: number; html_url?: string };
    return res.status(200).json({ ok: true, ticketNumber: issue.number });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err) });
  }
}
