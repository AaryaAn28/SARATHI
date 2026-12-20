import React, { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Loader2, Mail, Paperclip, Send, Server, X } from 'lucide-react';
import { API_ORIGIN, api, extractApiError } from '../lib/api';

interface MailPackagePreview {
  dispatch_id?: string;
  recipient_email?: string;
  subject?: string;
  smtp_status?: string;
  smtp_detail?: string;
  eml_filename?: string;
  eml_download_url?: string;
  mailto_url?: string;
  attachments?: string[];
}

export function MailDispatchModal({
  open,
  onClose,
  cityId,
  cityName,
  scenario,
  renderBlobUri,
  initialPackage,
}: {
  open: boolean;
  onClose: () => void;
  cityId: string;
  cityName: string;
  scenario: any;
  renderBlobUri?: string | null;
  initialPackage?: MailPackagePreview | null;
}) {
  const [recipientEmail, setRecipientEmail] = useState(initialPackage?.recipient_email || 'disaster-ops@sarathi.local');
  const [subject, setSubject] = useState(initialPackage?.subject || '');
  const [note, setNote] = useState('');
  const [showSmtp, setShowSmtp] = useState(false);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<MailPackagePreview | null>(initialPackage || null);

  if (!open) return null;

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setErr(null);
    try {
      const res = await api.post('/exports/mail-report', {
        city_id: cityId,
        scenario,
        recipient_email: recipientEmail.trim() || 'disaster-ops@sarathi.local',
        subject: subject.trim() || null,
        note,
        budget_usd_k: 160,
        include_ai: true,
        render_blob_uri: renderBlobUri || null,
        smtp_host: smtpHost.trim() || null,
        smtp_port: Number(smtpPort) || 587,
        smtp_user: smtpUser.trim() || null,
        smtp_password: smtpPassword || null,
        sender_email: senderEmail.trim() || null,
      });
      setResult(res.data);
    } catch (ex) {
      setErr(extractApiError(ex, 'Failed to build mail dispatch package.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="ct-card max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto ct-popover-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="ct-eyebrow inline-flex items-center gap-1">
              <Mail className="w-3 h-3" /> Model &amp; Resilience Dispatch
            </span>
            <h2 className="font-display text-lg mt-1.5">Mail Built Model Package &mdash; {cityName}</h2>
            <p className="text-xs opacity-75 mt-0.5 leading-relaxed">
              Packages the Neon Executive PDF (with 3D screenshots), per-device outage &amp; ML CSV dataset, and Krypton 3D RTX render into an RFC-2822 <code>.eml</code> file, mail draft, or optional TLS SMTP send.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close mail composer"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleDispatch} className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-semibold opacity-80">Recipient Email</label>
            <input
              type="email"
              required
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="authority@city-resilience.org"
              className="ct-input w-full px-3 py-2 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold opacity-80">Subject Override (optional)</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={`[CASCADETWIN] ${cityName} — Device Outages & Resilience Plan`}
              className="ct-input w-full px-3 py-2 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold opacity-80">Operator Note (optional)</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Include key restoration priority or structure context..."
              className="ct-input w-full px-3 py-2 text-xs resize-none"
            />
          </div>

          <div className="ct-surface-sub p-3 space-y-2">
            <button
              type="button"
              onClick={() => setShowSmtp((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold"
            >
              <span className="inline-flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5" /> Optional Live TLS SMTP Credentials (leave blank for .eml + mailto:)
              </span>
              <span className="text-[11px] opacity-70">{showSmtp ? 'Hide' : 'Configure SMTP'}</span>
            </button>
            {showSmtp && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-black/10 dark:border-white/10">
                <input
                  type="text"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="SMTP Host (e.g. smtp.gmail.com)"
                  className="ct-input px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(Number(e.target.value))}
                  placeholder="Port (587)"
                  className="ct-input px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="SMTP Username"
                  className="ct-input px-2.5 py-1.5 text-xs"
                />
                <input
                  type="password"
                  value={smtpPassword}
                  onChange={(e) => setSmtpPassword(e.target.value)}
                  placeholder="App Password / Token"
                  className="ct-input px-2.5 py-1.5 text-xs"
                />
                <input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="From Email (optional)"
                  className="ct-input px-2.5 py-1.5 text-xs sm:col-span-2"
                />
              </div>
            )}
          </div>

          {err && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/12 border border-rose-500/35 text-rose-600 dark:text-rose-300">
              {err}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="ct-btn-ghost px-3.5 py-2 text-xs">
              Close
            </button>
            <button type="submit" disabled={sending} className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {sending ? 'Packaging...' : smtpHost && smtpUser ? 'Build & Send via SMTP' : 'Build Mail Package (.eml)'}
            </button>
          </div>
        </form>

        {result && (
          <div className="ct-surface-sub p-4 space-y-3 border-emerald-500/35 text-xs">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">
                  {result.smtp_status === 'SENT_VIA_SMTP' ? 'Email Sent via TLS SMTP' : 'Mail Dispatch Package Ready'}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">{result.smtp_detail}</div>
              </div>
            </div>

            {result.attachments && result.attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {result.attachments.map((att) => (
                  <span
                    key={att}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/5 dark:bg-white/10"
                  >
                    <Paperclip className="w-3 h-3" /> {att}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {result.eml_download_url && (
                <a
                  href={`${API_ORIGIN}${result.eml_download_url}`}
                  download={result.eml_filename || 'cascadetwin_dispatch.eml'}
                  className="ct-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download .EML (All Attachments)
                </a>
              )}
              {result.mailto_url && (
                <a href={result.mailto_url} className="ct-btn-ghost px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5" /> Open Mail App (mailto:)
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
