import {
  corsHeaders,
  getDocusignConfig,
  getDocusignAccessTokenAndAccount,
  updateLeadDocusignState,
} from '../_shared/docusign.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { config, missing } = getDocusignConfig();
    if (!config) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `DocuSign secrets not configured: ${missing.join(', ')}`,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { lead_id, envelope_id } = await req.json();
    if (!lead_id || !envelope_id) {
      return new Response(
        JSON.stringify({ success: false, error: 'lead_id and envelope_id are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { accessToken, accountId, baseUri } = await getDocusignAccessTokenAndAccount(config);

    const resp = await fetch(
      `${baseUri}/restapi/v2.1/accounts/${accountId}/envelopes/${encodeURIComponent(envelope_id)}`,
      {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      }
    );

    const data = await resp.json();
    if (!resp.ok) {
      return new Response(
        JSON.stringify({ success: false, error: data?.message || 'Failed to fetch envelope status' }),
        { status: resp.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const status = (data.status as string) || 'sent';
    const updates: Record<string, unknown> = { docusign_status: status };
    if (status === 'completed') {
      updates.stage = 'contract_signed';
      updates.docusign_signed_at = data.completedDateTime || new Date().toISOString();
    }

    await updateLeadDocusignState(
      lead_id,
      updates,
      `[DOCUSIGN] Envelope ${envelope_id} status: ${status}`
    );

    return new Response(
      JSON.stringify({ success: true, status }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return new Response(
      JSON.stringify({ success: false, error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
