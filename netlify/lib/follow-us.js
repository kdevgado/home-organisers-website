import { google } from 'googleapis';

export const FOLLOW_US_CONSENT = 'I agree to receive freebies, organising tips and promotional updates from Home Organisers Australia.';
export const FOLLOW_US_SOURCE = 'Follow Us page';

// Append a signup history entry, not an authoritative mailing/subscription status.
export async function saveFollowUsSignup(data, { env = process.env, googleApi = google } = {}) {
  const spreadsheetId = env.FOLLOW_US_SPREADSHEET_ID?.trim();
  let credentials;
  try { credentials = JSON.parse(env.FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY || ''); } catch {
    throw new Error('Follow Us storage is not configured');
  }
  if (!spreadsheetId || !/^[\w-]+$/.test(spreadsheetId) || credentials?.type !== 'service_account'
    || typeof credentials.client_email !== 'string' || !credentials.client_email.trim()
    || typeof credentials.private_key !== 'string' || !credentials.private_key.trim()) {
    throw new Error('Follow Us storage is not configured');
  }

  const auth = new googleApi.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    transporterOptions: { timeout: 5000, retry: false },
  });
  const sheets = googleApi.sheets({ version: 'v4', auth });
  const receivedAt = new Date().toISOString();
  const response = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "'Signups'!A:F",
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    includeValuesInResponse: false,
    requestBody: {
      majorDimension: 'ROWS',
      values: [[data.name, data.email, data.phone || '', receivedAt, FOLLOW_US_CONSENT, FOLLOW_US_SOURCE]],
    },
  }, { timeout: 8000, retry: false });
  // Never report success without confirmation that one complete row was saved.
  if (response.data?.updates?.updatedRows !== 1 || response.data.updates.updatedCells !== 6) {
    throw new Error('Follow Us storage was not confirmed');
  }
  return { receivedAt };
}
