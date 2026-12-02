import { google } from 'googleapis';

export const CONTACT_SOURCE = 'Contact form';

// Called only after parseEnquiry has validated and trimmed the submission.
export async function saveContactEnquiry(data, { env = process.env, googleApi = google } = {}) {
  const spreadsheetId = env.CONTACT_SPREADSHEET_ID?.trim();
  let credentials;
  try { credentials = JSON.parse(env.CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY || ''); } catch {
    throw new Error('Contact storage is not configured');
  }
  if (!spreadsheetId || !/^[\w-]+$/.test(spreadsheetId) || credentials?.type !== 'service_account'
    || typeof credentials.client_email !== 'string' || !credentials.client_email.trim()
    || typeof credentials.private_key !== 'string' || !credentials.private_key.trim()) {
    throw new Error('Contact storage is not configured');
  }

  const auth = new googleApi.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    transporterOptions: { timeout: 5000, retry: false },
  });
  const sheets = googleApi.sheets({ version: 'v4', auth });
  const receivedAt = new Date().toISOString();
  const services = Array.isArray(data.services) ? data.services.join(', ') : data.services || data.service || '';
  const row = [receivedAt, data.name, data.email, data.phone || '', data.address || data.suburb || '',
    data.contact_method || '', data.enquiry_role || '', services, data.booking_date || '',
    data.referral_source || '', data.message || '', CONTACT_SOURCE];
  const response = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "'Enquiries'!A:L",
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    includeValuesInResponse: false,
    requestBody: { majorDimension: 'ROWS', values: [row] },
  }, { timeout: 8000, retry: false });
  if (response.data?.updates?.updatedRows !== 1 || response.data.updates.updatedCells !== row.length) {
    throw new Error('Contact storage was not confirmed');
  }
  return { receivedAt };
}
