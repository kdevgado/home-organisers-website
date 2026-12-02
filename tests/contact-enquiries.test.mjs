import assert from 'node:assert/strict';
import { test } from 'node:test';
import { server } from './helpers/mail-server.mjs';

const enquiry = { name: 'Test Visitor', email: 'visitor@example.com', phone: '0412345678',
  address: '12 Example Street, Shepparton', contact_method: 'Phone', enquiry_role: 'Household member',
  services: ['Home Decluttering', 'Specialised Needs Support'], referral_source: 'Website',
  booking_date: '2030-12-02', message: 'Help with the pantry.' };

test('contact enquiries save all fields to the contact sheet before sending either email', async () => {
  const app = server();
  const response = await app.request(enquiry);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { success: true, notificationSent: true, acknowledgementSent: true });
  assert.deepEqual(app.calls, ['storage', 'oauth', 'mail', 'mail']);
  const row = app.saved[0];
  assert.match(row[0], /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(row.slice(1), [enquiry.name, enquiry.email, enquiry.phone, enquiry.address,
    enquiry.contact_method, enquiry.enquiry_role, enquiry.services.join(', '), enquiry.booking_date,
    enquiry.referral_source, enquiry.message, 'Contact form']);
  const { params, options, auth } = app.appends[0];
  assert.equal(params.spreadsheetId, 'contact-test-sheet');
  assert.equal(params.range, "'Enquiries'!A:L");
  assert.equal(params.valueInputOption, 'RAW');
  assert.equal(params.insertDataOption, 'INSERT_ROWS');
  assert.equal(params.includeValuesInResponse, false);
  assert.equal(options.retry, false);
  assert.equal(auth.email, 'contact@example.iam.gserviceaccount.com');
  assert.deepEqual(auth.scopes, ['https://www.googleapis.com/auth/spreadsheets']);
  assert.equal(app.sent.length, 2);
});

test('invalid and spam contact submissions never append rows or send mail', async () => {
  const app = server();
  assert.equal((await app.request({ ...enquiry, email: 'invalid' })).statusCode, 400);
  assert.equal((await app.request({ ...enquiry, website: 'spam' })).statusCode, 200);
  assert.deepEqual(app.calls, []);
});

test('failed or incomplete contact storage returns retryable failure without sending emails', async () => {
  for (const options of [{ failStorage: true }, { storageUpdates: {} },
    { storageUpdates: { updatedRows: 1, updatedCells: 11 } },
    { storageUpdates: { updatedRows: 2, updatedCells: 12 } }]) {
    const app = server(options);
    const response = await app.request(enquiry);
    assert.equal(response.statusCode, 503);
    assert.equal(JSON.parse(response.body).success, undefined);
    assert.deepEqual(app.calls, ['storage']);
    assert.equal(app.sent.length, 0);
    assert.deepEqual(app.logs, ['send-email: contact storage failed']);
    assert.doesNotMatch(response.body, /visitor@example|Example Street|private provider/);
  }
});

test('missing or malformed contact configuration does not fall back to the signup sheet', async () => {
  for (const envOverrides of [{ CONTACT_SPREADSHEET_ID: '' },
    { CONTACT_SPREADSHEET_ID: 'https://example.com' }, { CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY: '' },
    { CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY: '{' }, { CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY: 'null' },
    { CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY: '{}' },
    { CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({ type: 'service_account', client_email: 'test@example.com', private_key: '' }) }]) {
    const app = server({ envOverrides });
    assert.equal((await app.request(enquiry)).statusCode, 503);
    assert.deepEqual(app.calls, []);
  }
});

test('mail, OAuth and missing mail configuration do not discard saved contact details', async () => {
  for (const options of [{ failMail: true }, { failOAuth: true }, { envOverrides: { GMAIL_USER: '' } }]) {
    const app = server(options);
    const response = await app.request(enquiry);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { success: true, notificationSent: false, acknowledgementSent: false });
    assert.equal(app.saved.length, 1);
    assert.equal(app.sent.length, 0);
    assert.equal(app.calls[0], 'storage');
  }
});

test('raw contact rows preserve phone zeroes, formula-like notes and optional blanks', async () => {
  const app = server();
  for (const phone of ['0412345678', '+61412345678']) {
    assert.equal((await app.request({ name: '=1+1', email: enquiry.email, phone,
      address: enquiry.address, contact_method: 'Email', message: '=IMPORTXML("https://example.com", "//a")' })).statusCode, 200);
    const row = app.saved.at(-1);
    assert.equal(row[1], '=1+1');
    assert.equal(row[3], phone);
    assert.equal(row[10], '=IMPORTXML("https://example.com", "//a")');
    for (const index of [6, 7, 8, 9]) assert.equal(row[index], '');
    assert.ok(row.every(value => typeof value === 'string'));
    assert.equal(app.appends.at(-1).params.valueInputOption, 'RAW');
  }
  assert.equal(app.saved.length, 2);
});
