import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseEnquiry } from '../../netlify/lib/enquiry.js';
import { saveContactEnquiry } from '../../netlify/lib/contact-enquiries.js';
import { saveFollowUsSignup, FOLLOW_US_CONSENT, FOLLOW_US_SOURCE } from '../../netlify/lib/follow-us.js';
// Exercise the real handler and Sheets adapter with mocked external services.
export function server({ failMail = false, failAcknowledgement = false, failStorage = false,
  failOAuth = false, storageUpdates, envOverrides = {} } = {}) {
  const sent = [];
  const saved = [];
  const appends = [];
  const calls = [];
  const logs = [];
  const env = {
    ...Object.fromEntries(["GMAIL_USER", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"].map(key => [key, 'test'])),
    FOLLOW_US_SPREADSHEET_ID: 'test-sheet',
    FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({ type: 'service_account', client_email: 'test@example.iam.gserviceaccount.com', private_key: 'mock-key' }),
    CONTACT_SPREADSHEET_ID: 'contact-test-sheet',
    CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({ type: 'service_account', client_email: 'contact@example.iam.gserviceaccount.com', private_key: 'contact-mock-key' }),
    ...envOverrides,
  };
  const googleApi = {
    auth: {
      JWT: class { constructor(options) { this.options = options; } },
      OAuth2: class {
        setCredentials() {}
        async getAccessToken() {
          calls.push('oauth');
          if (failOAuth) throw new Error('private provider error');
          return { token: 'test' };
        }
      },
    },
    sheets: ({ auth }) => ({ spreadsheets: { values: { async append(params, options) {
      calls.push('storage');
      appends.push({ params, options, auth: auth.options });
      if (failStorage) throw new Error('private provider error');
      saved.push(params.requestBody.values[0]);
      return { data: { updates: storageUpdates || { updatedRows: 1, updatedCells: params.requestBody.values[0].length } } };
    } } } }),
  };
  const context = vm.createContext({
    console: { error(message) { logs.push(message); } },
    parseEnquiry,
    saveContactEnquiry: data => saveContactEnquiry(data, { env, googleApi }),
    saveFollowUsSignup: data => saveFollowUsSignup(data, { env, googleApi }),
    FOLLOW_US_CONSENT, FOLLOW_US_SOURCE,
    process: { env },
    google: googleApi,
    nodemailer: { createTransport: () => ({ async sendMail(mail) {
      calls.push('mail');
      if (failMail || (failAcknowledgement && sent.length === 1)) throw new Error("Email unavailable");
      sent.push(mail);
    } }) },
  });
  const source = readFileSync(new URL("../../netlify/functions/send-email.js", import.meta.url), "utf8")
    .replace(/^import .*;\r?\n/gm, "")
    .replace("export async function handler", "async function handler")
    .replace("export const config", "const config");
  vm.runInContext(source, context);
  return {
    sent, saved, appends, calls, logs,
    request: (data, method = "POST") => context.handler({ httpMethod: method, body: JSON.stringify(data) }),
  };
}
