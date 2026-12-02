import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { server } from "./helpers/mail-server.mjs";

const signup = { form_type: "follow-us", name: "Guest", email: "guest@example.com", consent: true };

test("promotional sign-up is saved before one owner notification, with consent and optional phone", async () => {
  const { request, sent, saved, calls, appends } = server();
  const response = await request(signup);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { success: true, notificationSent: true });
  assert.deepEqual(calls, ['storage', 'oauth', 'mail']);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0].slice(0, 3), [signup.name, signup.email, '']);
  assert.match(saved[0][3], /^\d{4}-\d{2}-\d{2}T/);
  const page = readFileSync(new URL('../src/pages/follow-us.astro', import.meta.url), 'utf8');
  assert.ok(page.includes(saved[0][4]), 'record the consent wording shown on the form');
  assert.equal(saved[0][5], 'Follow Us page');
  assert.equal(appends[0].params.range, "'Signups'!A:F");
  assert.equal(appends[0].params.insertDataOption, 'INSERT_ROWS');
  assert.equal(appends[0].params.valueInputOption, 'RAW');
  assert.deepEqual(appends[0].auth.scopes, ['https://www.googleapis.com/auth/spreadsheets']);
  assert.equal(appends[0].options.retry, false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "test");
  assert.equal(sent[0].replyTo, signup.email);
  assert.match(sent[0].subject, /Follow Us/);
  assert.match(sent[0].text, /Consent: Agreed/);
  assert.match(sent[0].text, /Phone: Not provided/);
  assert.ok(sent[0].text.includes(saved[0][3]));
  assert.doesNotMatch(sent[0].text, /consultation|Preferred date/);
});

test("invalid details or missing explicit consent do not send email", async () => {
  const { request, sent, appends } = server();
  for (const change of [
    { name: "   " }, { name: {} }, { email: "invalid" }, { email: "a@b.com\r\n" },
    { consent: false }, { consent: "true" }, { consent: undefined }, { phone: {} },
  ]) assert.equal((await request({ ...signup, ...change })).statusCode, 400);
  assert.equal(sent.length, 0);
  assert.equal(appends.length, 0);
});

test("honeypot submissions are discarded", async () => {
  const { request, sent, appends } = server();
  assert.equal((await request({ ...signup, website: "spam" })).statusCode, 200);
  assert.equal(sent.length, 0);
  assert.equal(appends.length, 0);
});

test("storage failures or incomplete confirmations never send a notification or report success", async () => {
  for (const options of [{ failStorage: true }, { storageUpdates: {} }, { storageUpdates: { updatedRows: 1, updatedCells: 5 } }]) {
    const app = server(options);
    const response = await app.request(signup);
    assert.equal(response.statusCode, 503);
    assert.equal(JSON.parse(response.body).success, undefined);
    assert.equal(app.sent.length, 0);
    assert.deepEqual(app.calls, ['storage']);
    assert.deepEqual(app.logs, ['send-email: Follow Us storage failed']);
    assert.doesNotMatch(response.body, /private provider|guest@example/);
  }
});

test("missing or malformed Sheets configuration fails closed without external writes", async () => {
  for (const envOverrides of [
    { FOLLOW_US_SPREADSHEET_ID: '' }, { FOLLOW_US_SPREADSHEET_ID: 'https://example.com' },
    { FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY: '' }, { FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY: '{' },
    { FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY: 'null' }, { FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY: '{}' },
    { FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({ type: 'service_account', client_email: 'test@example.com', private_key: '' }) },
  ]) {
    const app = server({ envOverrides });
    assert.equal((await app.request(signup)).statusCode, 503);
    assert.deepEqual(app.calls, []);
  }
});

test("mail, OAuth and Gmail configuration failures preserve a successfully stored signup", async () => {
  for (const options of [{ failMail: true }, { failOAuth: true }, { envOverrides: { GMAIL_USER: '' } }]) {
    const app = server(options);
    const response = await app.request(signup);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { success: true, notificationSent: false });
    assert.equal(app.saved.length, 1);
    assert.equal(app.sent.length, 0);
    assert.deepEqual(app.logs, ['send-email: Follow Us signup saved; owner notification failed']);
  }
});

test("formula-like text and phone leading zeroes remain raw strings; repeat signups append history", async () => {
  const app = server();
  for (const phone of ['0412345678', '+61412345678', '=1+1']) {
    assert.equal((await app.request({ ...signup, name: '=1+1', phone })).statusCode, 200);
    const row = app.saved.at(-1);
    assert.equal(row[0], '=1+1');
    assert.equal(row[2], phone);
    assert.ok(row.every(value => typeof value === 'string'));
    assert.equal(app.appends.at(-1).params.valueInputOption, 'RAW');
  }
  assert.equal(app.saved.length, 3);
});

test("consultations accept legacy addresses or suburbs and the expired competition rejects entries", async () => {
  const { request, sent, appends } = server({ envOverrides: { FOLLOW_US_SPREADSHEET_ID: '' } });
  const contact = { name: "Guest", email: "guest@example.com" };
  assert.equal((await request(contact)).statusCode, 400);
  assert.equal((await request({ ...contact, address: "12 Test Street" })).statusCode, 200);
  assert.match(sent[0].text, /Address: 12 Test Street/);
  assert.equal(sent.length, 2);
  assert.equal((await request({ ...contact, suburb: "Shepparton" })).statusCode, 200);
  assert.match(sent[2].text, /Suburb\/Town: Shepparton/);
  assert.equal((await request({ ...contact, service: "Competition Entry", suburb: "Shepparton" })).statusCode, 410);
  assert.equal(appends.length, 2);
  assert.ok(appends.every(({ params }) => params.spreadsheetId === 'contact-test-sheet'));
});

function client(fetch) {
  let submit;
  let resets = 0;
  const elements = Object.fromEntries(Object.entries({ name: " Guest ", email: " guest@example.com ", phone: "", website: "" })
    .map(([key, value]) => [key, { value }]));
  elements.consent = { checked: true };
  const button = { disabled: true };
  const status = { dataset: {} };
  const form = {
    elements,
    querySelector: () => button,
    addEventListener: (_, fn) => { submit = fn; },
    reportValidity: () => elements.consent.checked,
    setAttribute() {}, removeAttribute() {},
    reset() { resets++; },
  };
  const context = vm.createContext({
    document: { getElementById: (id) => id === "follow-us-form" ? form : status },
    fetch,
    AbortSignal,
  });
  vm.runInContext(readFileSync(new URL("../public/js/follow-us.js", import.meta.url), "utf8"), context);
  return { elements, button, status, resets: () => resets, submit: () => submit({ preventDefault() {} }) };
}

test("client validates consent, trims details and prevents duplicate sends", async () => {
  let finish;
  const requests = [];
  const app = client((url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return new Promise((resolve) => { finish = resolve; });
  });
  app.elements.consent.checked = false;
  await app.submit();
  assert.equal(requests.length, 0);
  app.elements.consent.checked = true;
  const pending = app.submit();
  assert.equal(app.button.disabled, true);
  await app.submit();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.name, "Guest");
  assert.equal(requests[0].body.form_type, "follow-us");
  finish({ ok: true, json: async () => ({ success: true }) });
  await pending;
  assert.equal(app.resets(), 1);
  assert.match(app.status.textContent, /Your signup has been saved/);
  assert.equal(app.button.disabled, false);
});

test("client preserves details on failure and allows a retry", async () => {
  let attempts = 0;
  const app = client(async () => ({ ok: ++attempts > 1, json: async () => ({ success: true }) }));
  await app.submit();
  assert.equal(app.resets(), 0);
  assert.equal(app.status.dataset.error, "true");
  assert.equal(app.button.disabled, false);
  await app.submit();
  assert.equal(app.resets(), 1);
  assert.equal(app.status.dataset.error, "false");
});
