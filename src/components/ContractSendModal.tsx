import React, { useState } from 'react';
import { X, FileText, Send, Download, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { CrmLead, ContractFormFields, parseApplicationDetails } from '../types/crm';
import { generateContractPdfBytes, generateContractPdfBase64 } from '../lib/contractPdf';
import { sendDocusignContract } from '../lib/supabase';

interface ContractSendModalProps {
  lead: CrmLead;
  onClose: () => void;
  onSent: () => void;
}

export const ContractSendModal: React.FC<ContractSendModalProps> = ({ lead, onClose, onSent }) => {
  const parsed = parseApplicationDetails(lead);

  const [fields, setFields] = useState<ContractFormFields>({
    legalName: lead.legal_name || parsed?.legalName || '',
    kvkNumber: lead.kvk_number || parsed?.kvkNumber || '',
    vatNumber: lead.vat_number || parsed?.vatNumber || '',
    tradingName: lead.name || '',
    address: `${lead.address}${lead.postal_code ? `, ${lead.postal_code}` : ''}${lead.city ? ` ${lead.city}` : ''}, Netherlands`,
    restaurantEmail: lead.email || parsed?.email || '',
    contactPerson: lead.contact_person || parsed?.applicantName || '',
    contactRole: 'Authorized Signatory',
    commissionRate: lead.commission_rate || 10,
    deliveryModel: parsed?.hasOwnDelivery || 'Restaurant-managed delivery only',
    deliveryZone: `${lead.city || 'Enschede'} & surrounding area`,
    orderAcceptanceMinutes: '10',
    activationDate: '',
    sunmiModelSerial: '',
    sunmiHandoverDate: '',
    refundsProcedure: 'Standard Spoonfull 14-day dispute review',
    customerSupportContacts: lead.email || lead.phone || '',
    liabilityCap: '',
    requireSpoonfullCountersign: true,
  });

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [transactionId] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
    missingVars?: string[];
  } | null>(null);

  const handlePreviewPdf = async () => {
    setIsPreviewing(true);
    try {
      const bytes = await generateContractPdfBytes(fields);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (err: any) {
      setResult({ type: 'error', message: err.message || 'Failed to generate PDF preview' });
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleSendDocusign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fields.restaurantEmail.trim()) {
      setResult({ type: 'error', message: 'Restaurant email is required to send via DocuSign.' });
      return;
    }

    setIsSending(true);
    setResult(null);

    try {
      const pdfBase64 = await generateContractPdfBase64(fields);
      const safeName = (fields.tradingName || 'Restaurant').replace(/[^a-zA-Z0-9_-]/g, '_');
      const res = await sendDocusignContract({
        leadId: lead.id,
        pdfBase64,
        fileName: `Spoonfull_${safeName}_Partnership_Agreement.pdf`,
        contractFields: fields,
        transactionId,
      });

      if (res.success) {
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
        setResult({
          type: 'success',
          message: `Contract sent via DocuSign! Envelope ID: ${res.envelope_id}`,
        });
        onSent();
      } else if (res.configured === false) {
        setResult({
          type: 'warning',
          message: res.error || 'DocuSign secrets are not configured yet on Supabase.',
          missingVars: res.missing_vars,
        });
      } else {
        setResult({
          type: 'error',
          message: res.error || 'Failed to send contract via DocuSign.',
        });
      }
    } catch (err: any) {
      setResult({ type: 'error', message: err.message || 'Unexpected error sending contract' });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white w-full max-w-2xl rounded-xl shadow-2xl border border-[#E9E9E7] flex flex-col max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EDEDEB] bg-[#FAFAFA]">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#FF5A1F]" />
            <h3 className="text-sm font-bold text-[#37352F]">
              Send Spoonfull Partnership Agreement — {lead.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-[#EFEFED] rounded text-[#787774]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSendDocusign} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#787774] mb-1">Trading Name</label>
              <input
                type="text"
                value={fields.tradingName}
                onChange={(e) => setFields({ ...fields, tradingName: e.target.value })}
                className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#787774] mb-1">Legal Entity Name</label>
              <input
                type="text"
                value={fields.legalName}
                onChange={(e) => setFields({ ...fields, legalName: e.target.value })}
                placeholder="e.g. HK Burgers B.V."
                className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#787774] mb-1">KvK Number</label>
              <input
                type="text"
                value={fields.kvkNumber}
                onChange={(e) => setFields({ ...fields, kvkNumber: e.target.value })}
                placeholder="8-digit KvK"
                className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F] font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#787774] mb-1">VAT (BTW) Number</label>
              <input
                type="text"
                value={fields.vatNumber}
                onChange={(e) => setFields({ ...fields, vatNumber: e.target.value.toUpperCase() })}
                placeholder="NL123456789B01"
                className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F] font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#787774] mb-1">
                Signer Name <span className="text-[#D44026]">*</span>
              </label>
              <input
                type="text"
                required
                value={fields.contactPerson}
                onChange={(e) => setFields({ ...fields, contactPerson: e.target.value })}
                placeholder="Full name of authorized signatory"
                className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#787774] mb-1">
                Signer Email (DocuSign) <span className="text-[#D44026]">*</span>
              </label>
              <input
                type="email"
                required
                value={fields.restaurantEmail}
                onChange={(e) => setFields({ ...fields, restaurantEmail: e.target.value })}
                placeholder="owner@restaurant.nl"
                className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#787774] mb-1">Business Address</label>
            <input
              type="text"
              value={fields.address}
              onChange={(e) => setFields({ ...fields, address: e.target.value })}
              className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
            />
          </div>

          <div className="border-t border-[#EDEDEB] pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#787774] mb-2">
              Schedule A — Commercial Terms
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#787774] mb-1">Commission (%)</label>
                <input
                  type="number"
                  value={fields.commissionRate}
                  onChange={(e) => setFields({ ...fields, commissionRate: parseFloat(e.target.value) || 10 })}
                  className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#787774] mb-1">Order Acceptance (min)</label>
                <input
                  type="text"
                  value={fields.orderAcceptanceMinutes}
                  onChange={(e) => setFields({ ...fields, orderAcceptanceMinutes: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#787774] mb-1">Activation Date</label>
                <input
                  type="text"
                  value={fields.activationDate}
                  onChange={(e) => setFields({ ...fields, activationDate: e.target.value })}
                  placeholder="e.g. 15 Dec 2026"
                  className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#787774] mb-1">Delivery Zone</label>
                <input
                  type="text"
                  value={fields.deliveryZone}
                  onChange={(e) => setFields({ ...fields, deliveryZone: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#787774] mb-1">SUNMI Serial (optional)</label>
                <input
                  type="text"
                  value={fields.sunmiModelSerial}
                  onChange={(e) => setFields({ ...fields, sunmiModelSerial: e.target.value })}
                  placeholder="V2s / SN..."
                  className="w-full px-3 py-2 bg-[#F7F6F3] rounded border border-[#EDEDEB] focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={fields.requireSpoonfullCountersign}
              onChange={(e) => setFields({ ...fields, requireSpoonfullCountersign: e.target.checked })}
              className="rounded border-[#D4D4D0] text-[#FF5A1F] focus:ring-[#FF5A1F]"
            />
            <span className="text-[#37352F] font-medium">
              Route to <strong>Oleksandr Filippov</strong> (info@spoonfull.nl) for counter-signature after restaurant signs
            </span>
          </label>

          {result && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                result.type === 'success'
                  ? 'bg-[#D4EEE2] border-[#B3E1CD] text-[#0F7B54]'
                  : result.type === 'warning'
                  ? 'bg-[#FFF8E6] border-[#F3D89B] text-[#8A5A00]'
                  : 'bg-[#FFE2DD] border-[#F5C0B8] text-[#D44026]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {result.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{result.message}</span>
              </div>
              {result.missingVars && result.missingVars.length > 0 && (
                <div className="text-[11px] font-mono bg-white/70 p-2 rounded border border-[#E5C97B]">
                  supabase secrets set {result.missingVars.map((v) => `${v}=...`).join(' ')} DOCUSIGN_ENV=demo
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#EDEDEB]">
            <button
              type="button"
              onClick={handlePreviewPdf}
              disabled={isPreviewing}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4D4D0] bg-white hover:bg-[#F7F6F3] text-[#37352F] font-semibold transition-colors"
            >
              {isPreviewing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Preview Contract PDF</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-[#787774] hover:bg-[#F7F6F3] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white font-semibold shadow-xs transition-colors disabled:opacity-60"
              >
                {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-[#FF5A1F]" />}
                <span>{isSending ? 'Sending via DocuSign...' : 'Send via DocuSign'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
