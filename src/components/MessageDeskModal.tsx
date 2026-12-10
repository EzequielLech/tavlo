import React, { useState } from 'react';
import { CheckCircle2, Mail, MessageSquare, Send, X } from 'lucide-react';
import { ProductId } from '../lib/types';

interface MessageDeskModalProps {
  open: boolean;
  onClose: () => void;
  defaultProduct?: ProductId;
  defaultCompanyName?: string;
}

const BACKEND_ORDER_ENDPOINT =
  'https://chainguard-studio-production.up.railway.app/api/v1/paygate/b2b-order';

export const MessageDeskModal: React.FC<MessageDeskModalProps> = ({
  open,
  onClose,
  defaultProduct = 'shield',
  defaultCompanyName = '',
}) => {
  const [companyName, setCompanyName] = useState(defaultCompanyName);
  const [workEmail, setWorkEmail] = useState('');
  const [product, setProduct] = useState<ProductId>(defaultProduct);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [ticketNumber, setTicketNumber] = useState<number | null>(null);
  const [sentDone, setSentDone] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workEmail.trim() || !message.trim()) return;
    setSending(true);

    let backendOrderId: string | undefined;

    try {
      const r = await fetch(BACKEND_ORDER_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          package_id: 'custom_499',
          client_name: `[TAVLO MSG ${product.toUpperCase()}] ${companyName.trim() || 'Direct Prospect'}`,
          contact_handle: workEmail.trim(),
          project_url: `tavlo:${product}`,
          requirements: message.trim().slice(0, 950),
        }),
      });
      if (r.ok) {
        const d = (await r.json()) as { order?: { order_id?: string } };
        backendOrderId = d.order?.order_id;
      }
    } catch {
      // Primary inbox relay still runs below
    }

    try {
      const msgResp = await fetch('/api/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'inquiry',
          companyName: companyName.trim() || 'Direct Prospect',
          workEmail: workEmail.trim(),
          product,
          message: message.trim(),
          backendOrderId,
        }),
      });
      if (msgResp.ok) {
        const md = (await msgResp.json()) as { ticketNumber?: number };
        if (md.ticketNumber) setTicketNumber(md.ticketNumber);
      }
    } catch {
      // Handled gracefully
    }

    setSending(false);
    setSentDone(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Direct Engineering Message Desk"
    >
      <div className="bg-surface border border-ink max-w-lg w-full p-6 sm:p-8 open-corner-lg space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close message desk"
          className="absolute top-4 right-4 text-slate hover:text-ink p-1"
        >
          <X className="w-5 h-5" strokeWidth={1.5} />
        </button>

        <div className="space-y-1.5 border-b border-fog pb-4">
          <div className="flex items-center gap-2 font-mono text-xs text-signal-deep">
            <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>TAVLO DIRECT DESK · NO CALL CENTER · EMAIL REPLY</span>
          </div>
          <h2 className="text-xl font-semibold text-ink">
            Message engineering & sales directly
          </h2>
          <p className="text-xs text-slate">
            Questions about CSV migration, Commercial Invoices, USDC settlement, or custom
            workflows? Send a note straight to our active desk — replies come directly from{' '}
            <span className="font-mono text-ink">ezequiellich44@gmail.com</span>.
          </p>
        </div>

        {sentDone ? (
          <div className="space-y-4 py-2">
            <div className="bg-emerald-700/10 border border-emerald-700/30 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" strokeWidth={1.5} />
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-ink">
                  Message delivered to TAVLO Engineering Desk
                  {ticketNumber ? ` (#${ticketNumber})` : ''}
                </p>
                <p className="text-slate">
                  We received your note for <strong className="text-ink">{workEmail}</strong> and
                  will reply directly by email.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2">
              <a
                href={`mailto:ezequiellich44@gmail.com?subject=${encodeURIComponent(
                  `[TAVLO Inquiry] ${companyName || product}`
                )}&body=${encodeURIComponent(message)}`}
                className="text-xs font-mono text-ink underline inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Also open in email client</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setSentDone(false);
                  setMessage('');
                  onClose();
                }}
                className="bg-ink text-paper px-4 py-2 text-xs font-medium hover:bg-ink/90"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Company / Clinic name</label>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme Builders LLC"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Work email *</label>
                <input
                  type="email"
                  required
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="ops@company.com"
                  className="w-full bg-paper border border-fog px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">System</label>
              <select
                value={product}
                onChange={(e) => setProduct(e.target.value as ProductId)}
                className="w-full bg-paper border border-fog px-3 py-2 text-sm"
              >
                <option value="shield">01 · TAVLO Shield ($299/mo — Subcontractor COI & W-9)</option>
                <option value="fleet">02 · TAVLO Fleet ($249/mo — DVIR & Engine-Hour PM)</option>
                <option value="intake">03 · TAVLO Intake ($349/mo — Clinic Clearance & Packages)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Message / Request *</label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us your roster size, preferred billing rail (Commercial Invoice or USDC -10%), or ask a technical question..."
                className="w-full bg-paper border border-fog px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full bg-signal text-white py-3 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-signal-deep transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" strokeWidth={1.5} />
              <span>{sending ? 'Routing to Engineering Desk...' : 'Send direct message'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
