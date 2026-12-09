import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export interface DocusignConfig {
  integrationKey: string;
  userId: string;
  privateKeyPem: string;
  authHost: string;
  accountId?: string;
}

export function getDocusignConfig(): { config: DocusignConfig | null; missing: string[] } {
  const integrationKey = Deno.env.get('DOCUSIGN_INTEGRATION_KEY')?.trim() || '';
  const userId = Deno.env.get('DOCUSIGN_USER_ID')?.trim() || '';
  const privateKeyPem = Deno.env.get('DOCUSIGN_PRIVATE_KEY')?.replace(/\\n/g, '\n').trim() || '';
  const env = (Deno.env.get('DOCUSIGN_ENV')?.trim() || 'demo').toLowerCase();
  const accountId = Deno.env.get('DOCUSIGN_ACCOUNT_ID')?.trim() || undefined;

  const missing: string[] = [];
  if (!integrationKey) missing.push('DOCUSIGN_INTEGRATION_KEY');
  if (!userId) missing.push('DOCUSIGN_USER_ID');
  if (!privateKeyPem) missing.push('DOCUSIGN_PRIVATE_KEY');

  if (missing.length > 0) {
    return { config: null, missing };
  }

  return {
    config: {
      integrationKey,
      userId,
      privateKeyPem,
      authHost: env === 'production' ? 'account.docusign.com' : 'account-d.docusign.com',
      accountId,
    },
    missing: [],
  };
}

function base64UrlEncode(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN (?:RSA )?PRIVATE KEY-----/g, '')
    .replace(/-----END (?:RSA )?PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function getDocusignAccessTokenAndAccount(config: DocusignConfig): Promise<{
  accessToken: string;
  accountId: string;
  baseUri: string;
}> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: config.integrationKey,
    sub: config.userId,
    aud: config.authHost,
    iat: now,
    exp: now + 3600,
    scope: 'signature impersonation',
  };

  const encoder = new TextEncoder();
  const encodedHeader = base64UrlEncode(encoder.encode(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(config.privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    encoder.encode(signingInput)
  );

  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenResp = await fetch(`https://${config.authHost}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenResp.ok) {
    const errText = await tokenResp.text();
    throw new Error(`DocuSign JWT token exchange failed (${tokenResp.status}): ${errText}`);
  }

  const tokenData = await tokenResp.json();
  const accessToken = tokenData.access_token as string;

  // Resolve account_id and base_uri dynamically via /oauth/userinfo
  const userInfoResp = await fetch(`https://${config.authHost}/oauth/userinfo`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!userInfoResp.ok) {
    const errText = await userInfoResp.text();
    throw new Error(`DocuSign /oauth/userinfo failed (${userInfoResp.status}): ${errText}`);
  }

  const userInfo = await userInfoResp.json();
  const accounts: Array<{ account_id: string; is_default: string | boolean; base_uri: string }> =
    userInfo.accounts || [];

  const targetAccount =
    (config.accountId && accounts.find((a) => a.account_id === config.accountId)) ||
    accounts.find((a) => a.is_default === true || a.is_default === 'true') ||
    accounts[0];

  if (!targetAccount) {
    throw new Error('No DocuSign accounts found in /oauth/userinfo response');
  }

  return {
    accessToken,
    accountId: targetAccount.account_id,
    baseUri: targetAccount.base_uri.replace(/\/$/, ''),
  };
}

export function getSupabaseAdmin() {
  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  return createClient(url, serviceRoleKey);
}

export async function updateLeadDocusignState(
  leadId: string,
  updates: Record<string, unknown>,
  fallbackNoteLine?: string
) {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();

  const { error } = await supabase
    .from('crm_leads')
    .update({ ...updates, updated_at: now })
    .eq('id', leadId);

  if (error && (error.message?.includes('column') || error.code === 'PGRST204')) {
    const { data: lead } = await supabase
      .from('crm_leads')
      .select('notes')
      .eq('id', leadId)
      .single();

    const safeUpdates: Record<string, unknown> = { updated_at: now };
    if (updates.stage) safeUpdates.stage = updates.stage;
    if (fallbackNoteLine) {
      safeUpdates.notes = lead?.notes ? `${fallbackNoteLine}\n---\n${lead.notes}` : fallbackNoteLine;
    }

    await supabase.from('crm_leads').update(safeUpdates).eq('id', leadId);
  }
}
