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
          configured: false,
          missing_vars: missing,
          error: `DocuSign is not configured yet. Set Supabase Edge Function secrets: ${missing.join(', ')}`,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const { lead_id, pdf_base64, file_name, contract_fields, transaction_id } = body;

    if (!lead_id || !pdf_base64 || !contract_fields?.restaurantEmail) {
      return new Response(
        JSON.stringify({
          success: false,
          configured: true,
          error: 'Missing required fields: lead_id, pdf_base64, or restaurantEmail',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { accessToken, accountId, baseUri } = await getDocusignAccessTokenAndAccount(config);

    // Prevent duplicate envelopes using DocuSign transaction_ids lookup
    if (transaction_id) {
      const checkUrl = `${baseUri}/restapi/v2.1/accounts/${accountId}/envelopes?transaction_ids=${encodeURIComponent(
        transaction_id
      )}`;
      const checkResp = await fetch(checkUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      if (checkResp.ok) {
        const existing = await checkResp.json();
        const found = existing?.envelopes?.[0];
        if (found?.envelopeId) {
          return new Response(
            JSON.stringify({
              success: true,
              configured: true,
              envelope_id: found.envelopeId,
              status: found.status || 'sent',
              transaction_id,
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    const signers: Array<Record<string, unknown>> = [
      {
        email: contract_fields.restaurantEmail.trim(),
        name: (contract_fields.contactPerson || contract_fields.tradingName || 'Restaurant Partner').trim(),
        recipientId: '1',
        routingOrder: '1',
        tabs: {
          signHereTabs: [
            {
              anchorString: '/sig_restaurant/',
              anchorUnits: 'pixels',
              anchorXOffset: '0',
              anchorYOffset: '0',
            },
          ],
          dateSignedTabs: [
            {
              anchorString: '/date_restaurant/',
              anchorUnits: 'pixels',
              anchorXOffset: '0',
              anchorYOffset: '0',
            },
          ],
        },
      },
    ];

    if (contract_fields.requireSpoonfullCountersign) {
      const spoonfullEmail = Deno.env.get('DOCUSIGN_SPOONFULL_SIGNER_EMAIL')?.trim() || 'info@spoonfull.nl';
      const spoonfullName = Deno.env.get('DOCUSIGN_SPOONFULL_SIGNER_NAME')?.trim() || 'Oleksandr Filippov';
      signers.push({
        email: spoonfullEmail,
        name: spoonfullName,
        recipientId: '2',
        routingOrder: '2',
        tabs: {
          signHereTabs: [
            {
              anchorString: '/sig_spoonfull/',
              anchorUnits: 'pixels',
              anchorXOffset: '0',
              anchorYOffset: '0',
            },
          ],
          dateSignedTabs: [
            {
              anchorString: '/date_spoonfull/',
              anchorUnits: 'pixels',
              anchorXOffset: '0',
              anchorYOffset: '0',
            },
          ],
        },
      });
    }

    const envelopePayload: Record<string, unknown> = {
      emailSubject: `Spoonfull Restaurant Partnership Agreement — ${contract_fields.tradingName || 'Partner'}`,
      emailBlurb: `Hi ${contract_fields.contactPerson || 'Partner'}, please review and sign your Spoonfull Restaurant Partnership Agreement.`,
      status: 'sent',
      ...(transaction_id ? { transactionId: transaction_id } : {}),
      documents: [
        {
          documentId: '1',
          name: file_name || 'Spoonfull_Partnership_Agreement.pdf',
          fileExtension: 'pdf',
          documentBase64: pdf_base64,
        },
      ],
      recipients: {
        signers,
      },
    };

    const createResp = await fetch(`${baseUri}/restapi/v2.1/accounts/${accountId}/envelopes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(envelopePayload),
    });

    const createData = await createResp.json();
    if (!createResp.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          configured: true,
          error: createData?.message || `DocuSign API error (${createResp.status})`,
        }),
        { status: createResp.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const envelopeId = createData.envelopeId as string;
    const status = (createData.status as string) || 'sent';
    const now = new Date().toISOString();

    await updateLeadDocusignState(
      lead_id,
      {
        legal_name: contract_fields.legalName || null,
        kvk_number: contract_fields.kvkNumber || null,
        vat_number: contract_fields.vatNumber || null,
        docusign_envelope_id: envelopeId,
        docusign_status: status,
        docusign_transaction_id: transaction_id || null,
        docusign_sent_at: now,
      },
      `[DOCUSIGN] Envelope ${envelopeId} sent to ${contract_fields.restaurantEmail} at ${now}`
    );

    return new Response(
      JSON.stringify({
        success: true,
        configured: true,
        envelope_id: envelopeId,
        status,
        transaction_id,
      }),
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
