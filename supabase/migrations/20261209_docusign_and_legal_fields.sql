-- Add legal entity & DocuSign contract tracking columns to crm_leads
ALTER TABLE public.crm_leads
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS kvk_number text,
  ADD COLUMN IF NOT EXISTS vat_number text,
  ADD COLUMN IF NOT EXISTS docusign_envelope_id text,
  ADD COLUMN IF NOT EXISTS docusign_status text,
  ADD COLUMN IF NOT EXISTS docusign_transaction_id text,
  ADD COLUMN IF NOT EXISTS docusign_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS docusign_signed_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_crm_leads_docusign_envelope_id
  ON public.crm_leads (docusign_envelope_id)
  WHERE docusign_envelope_id IS NOT NULL;
