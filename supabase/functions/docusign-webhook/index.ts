import { corsHeaders, getSupabaseAdmin, updateLeadDocusignState } from '../_shared/docusign.ts';

async function verifyHmacSignature(secret: string, rawBody: string, headerSig: string | null): Promise<boolean> {
  if (!headerSig) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const expectedB64 = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return expectedB64 === headerSig.trim();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const rawBody = await req.text();
    const hmacSecret = Deno.env.get('DOCUSIGN_HMAC_SECRET')?.trim();
    if (hmacSecret) {
      const sigHeader = req.headers.get('X-DocuSign-Signature-1');
      const valid = await verifyHmacSignature(hmacSecret, rawBody, sigHeader);
      if (!valid) {
        return new Response(JSON.stringify({ error: 'Invalid HMAC signature' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const payload = JSON.parse(rawBody);
    const envelopeId =
      payload?.data?.envelopeId ||
      payload?.envelopeId;
    const status =
      payload?.data?.envelopeSummary?.status ||
      payload?.status;

    if (!envelopeId || !status) {
      return new Response(JSON.stringify({ ok: true, ignored: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = getSupabaseAdmin();
    const { data: lead } = await supabase
      .from('crm_leads')
      .select('id')
      .eq('docusign_envelope_id', envelopeId)
      .maybeSingle();

    if (lead?.id) {
      const updates: Record<string, unknown> = { docusign_status: status };
      if (status === 'completed') {
        updates.stage = 'contract_signed';
        updates.docusign_signed_at = new Date().toISOString();
      }
      await updateLeadDocusignState(
        lead.id,
        updates,
        `[DOCUSIGN_WEBHOOK] Envelope ${envelopeId} updated to ${status}`
      );
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Webhook error';
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
