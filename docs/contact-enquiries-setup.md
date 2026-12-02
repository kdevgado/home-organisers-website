# Contact form → Google Sheets

The contact endpoint saves every valid enquiry to the **Enquiries** tab in the
private spreadsheet before attempting owner notification and visitor acknowledgement.
It saves submitted forms, not unfinished typing. The homepage and shared Contact
Us buttons are unchanged.

## Prepared spreadsheet

[Open the contact enquiry spreadsheet](https://docs.google.com/spreadsheets/d/1_zknC1Wd13Jmzos7zskQrwPDnbTvLg9ZXjm1yE1YilA/edit)
in the connected owner's **ChatGPT** folder. It has a frozen, filtered header and
these columns in order in `Enquiries!A:L`:

| Column | Heading | Value |
| --- | --- | --- |
| A | Received at (UTC) | Server-generated ISO timestamp |
| B | Name | Customer's name |
| C | Email | Reply email |
| D | Phone | Phone as text, or blank |
| E | Address / location | Address; legacy suburb requests remain accepted |
| F | Preferred contact | Selected reply method |
| G | Enquiring as | Household member, coordinator, etc., or blank |
| H | Services requested | Selected services separated by commas |
| I | Preferred date | Requested date, not an appointment booking |
| J | Referral source | Optional referral source |
| K | Notes | Optional message |
| L | Source | Contact form |

No customer or sample rows were inserted. Keep the tab name and column order;
do not add unrelated tables in A:L. The implementation appends rows using
[`RAW` input mode](https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueInputOption)
to preserve phone formatting and store formula-like input as text. Appending
uses the [Sheets append API](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append).
Keep the original history intact; use a separate tab for manual reporting.
Contact enquiries do not confer marketing consent and are not added to Follow Us.

## Activate after owner approval

1. Enable Google Sheets API in the HomeOrg Google Cloud project.
2. Create/use a service account for contact storage. In the spreadsheet's Share
   dialog, keep General access **Restricted** and grant **Editor** access to the
   account's `client_email`. No project-wide Editor permission is needed.
   An existing Follow Us service account can be used if deliberately granted
   access to this sheet; the contact configuration remains explicit and separate.
3. Set server-only Netlify environment variables, available to Functions in the
   production context:

   ```text
   CONTACT_SPREADSHEET_ID=1_zknC1Wd13Jmzos7zskQrwPDnbTvLg9ZXjm1yE1YilA
   CONTACT_GOOGLE_SERVICE_ACCOUNT_KEY=<entire service-account JSON key>
   ```

   Put the key directly into Netlify's secret settings, not a chat message,
   committed file, `netlify.toml` or `PUBLIC_` variable. Preserve JSON-escaped
   newlines in `private_key`. Existing Gmail OAuth variables still send emails.
4. Deploy only after approval, with both contact variables configured. Missing
   contact storage configuration deliberately returns 503 rather than sending
   an email and falsely confirming a spreadsheet save. Use a separate test
   spreadsheet/account for staging; do not direct preview submissions to customer
   records. Astro preview does not emulate Netlify Functions.
5. On staging, submit one clearly labelled synthetic enquiry with an
   owner-controlled reply inbox. Confirm exactly one row in the expected columns,
   owner notification and visitor acknowledgement. Repeat without optional fields.
   Verify that denied spreadsheet access preserves the form and reports failure.

No service-account key, Google Cloud project change, spreadsheet sharing change,
Netlify variable update, real enquiry submission or deployment was performed in
this session. The connector's access to create the spreadsheet does not give the
website runtime permission to write it. The sheet must be shared with the runtime
service account. The new sheet is owner-only until explicitly shared.

## Failure and retry behaviour

- Validation and honeypot checks run before storage; invalid/spam input creates
  no row. Existing per-IP/domain rate limits remain configured.
- Success requires confirmation of one complete 12-cell row. A save failure or
  incomplete acknowledgement returns 503, sends no emails and preserves the
  customer's input so they can retry or use the displayed direct contact details.
- After saving, owner mail/OAuth/configuration failure returns success with
  `notificationSent: false, acknowledgementSent: false`. Visitor acknowledgement
  failure alone returns `notificationSent: true, acknowledgementSent: false`.
  Neither asks the customer to submit again. Monitor the spreadsheet and function
  logs; saved rows are not an automatic mail-retry queue.
- Storage logs use `send-email: contact storage failed`; failed owner notification
  after saving uses `send-email: contact saved; owner notification failed` (or the
  existing missing-mail-configuration message). Logs omit submitted values and
  raw provider errors. Existing mail configuration messages list variable names,
  never their values.
- Sheets appends have no automatic retries. A lost response after a successful
  write can still produce a duplicate on manual retry. This is append-only
  history, not an exactly-once system. Repeated intentional enquiries remain rows.

## Verification

Automated tests exercise the real storage adapter and handler with mocked Google
and mail transports. Coverage includes column mapping, save-before-email ordering,
invalid input/spam, optional fields, raw strings, incomplete writes, missing
credentials, isolation from Follow Us and mail failures after saving. Browser
checks cover validation, retained input on failures and received/saved messages.
These checks do not prove deployed credentials, inbox receipt or live API access.

Verified locally on 2 December 2026: all 25 backend tests pass, all six targeted
desktop/mobile contact scenarios pass, the production build passes, and Astro
checks 42 files with zero errors, warnings or hints. Synthetic test data stayed
inside mocked transports; no rows or emails were sent to real customers.

Spreadsheet structure and header/width/freeze/filter metadata were checked through
the native Sheets API. A Google-rendered visual check was unavailable, so exact
visual fit remains unverified.
