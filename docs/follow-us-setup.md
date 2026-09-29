# Follow Us signup storage

The Follow Us form saves each valid, consented submission to a private Google
Sheet before sending the existing owner email notification. There is no new
public endpoint, subscriber directory or campaign sender.

## Private spreadsheet

Use the **HomeOrg Follow Us Signups** spreadsheet created in the connected owner's
Google Drive, inside **ChatGPT**. Its **Signups** tab already has these headers in
row 1, a frozen header and filters. For a replacement sheet, create the same tab
and headers in this exact order:

| Column | Heading | Stored value |
| --- | --- | --- |
| A | Name | Trimmed name |
| B | Email | Trimmed email |
| C | Phone | Optional phone, blank when omitted |
| D | Signup timestamp (UTC) | Server-generated ISO timestamp |
| E | Consent wording | Exact agreement wording shown on the form |
| F | Source | Follow Us page |

Keep this tab as an append-only signup history. Do not rename it, move columns,
remove the header, or add other tables in columns A:F. Values are appended with
the Sheets API's `RAW` input mode, preserving leading zeroes, plus signs and
formula-like text as strings. The sheet contains no sample subscribers.

## Google and Netlify configuration

1. In the HomeOrg Google Cloud project, enable **Google Sheets API**.
2. Create a dedicated service account, such as `homeorg-follow-us`. It does not
   need project-wide Editor access or domain-wide delegation. Create a JSON key
   using [Google's service-account key instructions](https://docs.cloud.google.com/iam/docs/keys-create-delete).
3. In the spreadsheet's Share dialog, keep General access **Restricted**. Give
   **Editor** access to the key's `client_email`. Access should be limited to the
   owner and this service account. The newly created sheet initially has owner
   access only; service-account sharing remains to be completed.
4. Add these variables in the site's Netlify environment settings, in the
   production context with **Functions** scope (or all scopes if scoped variables
   are unavailable):

   - `FOLLOW_US_SPREADSHEET_ID`: the ID between `/d/` and `/edit` in the sheet URL.
   - `FOLLOW_US_GOOGLE_SERVICE_ACCOUNT_KEY`: the entire JSON key, not its filename
     or a base64 encoding. Preserve the JSON-escaped newlines inside `private_key`.

5. Keep the existing Gmail OAuth variables for owner notifications. Do not reuse
   the optional calendar service account, put keys in `netlify.toml`, expose them
   with a `PUBLIC_` prefix, or commit downloaded key files. Configure a separate
   test sheet and account if enabling this feature on preview deployments.
6. Deploy the implementation after configuring the variables. Runtime variables
   must be available to the deployed function; see
   [Netlify's function environment-variable guidance](https://docs.netlify.com/build/functions/environment-variables/).

No Google Cloud or Netlify credentials were provisioned during implementation.
The private sheet is prepared, but the deployed feature requires the configuration
above. An Astro dev/preview server alone does not run Netlify Functions.

## Behaviour and operational checks

- The existing JSON request fields, validation, consent checkbox, honeypot and
  rate limits remain in place. Spam is silently discarded without a sheet write.
- A valid signup gets HTTP 200 with `success: true` only after Google confirms one
  complete six-cell row. The response also has `notificationSent: true/false`.
- Storage/configuration failure returns HTTP 503. The form preserves entered
  details and consent, displays a retry message and sends no owner notification.
- After a confirmed save, missing Gmail settings, OAuth failure or notification
  delivery failure still returns signup success. Check function logs for
  `Follow Us signup saved; owner notification failed`, then repair Gmail settings.
- Storage errors log `Follow Us storage failed`. Logs omit submitted details,
  credential values and raw provider errors. Check configuration, API activation,
  sheet permissions and tab name when investigating.
- The client prevents simultaneous double submissions. Intentional repeats are
  separate history rows. Appends do not automatically retry. If Google accepts a
  write but the response is lost, retrying can create a duplicate; this is not an
  exactly-once storage system.
- Before preparing a campaign, copy the history to a working mailing list,
  trim/lowercase email addresses and deduplicate by email. Keep the original
  history intact. Apply all known opt-outs; a repeat signup must not automatically
  override an unsubscribe. When importing an exported CSV into Excel, choose text
  columns to preserve phone formatting and avoid reinterpreting formula-like text.

After configuration and deployment, use one owner-controlled signup to verify
the row and owner notification, including a blank phone. Live verification sends
a real notification; automated checks use mocked Google and email services.

## Email updates and unsubscribe

The sheet records signups, not current subscription status. It has no inferred
`active` field and is not synchronised with Gmail unsubscribe records.

The Follow Us page retains the existing email-based opt-out instructions. Track
and honour those requests before sending updates. Automatic unsubscribe remains
pending until the sending workflow is confirmed.

If the sending account has an eligible Google Workspace plan, Gmail Mail Merge
can use a prepared spreadsheet, add unsubscribe links and exclude opted-out
recipients from subsequent mail merges sent by that account. Ordinary Gmail
messages do not apply that exclusion, and Gmail does not provide a full list of
unsubscribed recipients. Check eligibility and the workflow in
[Google's Mail Merge documentation](https://support.google.com/mail/answer/12921167?hl=en).

## Local verification

Run `npm test`, `npm run lint`, `npm run check`, `npm run build`, then
`npm run test:e2e -- --grep "requested homepage"`.
Tests exercise the actual Sheets adapter with mocked API responses, including
storage failures, optional phone, repeat submissions, formula-like text and email
failure after saving. Browser checks verify preserved input on failure and reset
after a confirmed save. They do not contact the private spreadsheet or send email.
