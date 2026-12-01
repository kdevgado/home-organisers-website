# HomeOrg review — 1 December 2026

## Current revision after owner feedback

The owner requested the original homepage remain unchanged, including its photo
slideshow, original headline, welcome section, service list, section order and
enquiry wording. `src/pages/index.astro` is restored exactly to the version before
the initial review commit. The shared desktop, mobile menu and floating enquiry
buttons now read **Contact Us**, and the original homepage floating button is
restored. Styles introduced for the withdrawn homepage redesign are removed.

The specialised page correction and simpler contact form remain. No deployment
has been performed. The findings and first-pass validation below describe the
initial review; homepage redesign changes and screenshots from that pass are
superseded by this revision. The restored homepage also retains its original
service-card wording pending the owner's NDIS clarification.

Revision validation: production build passes; Git comparison confirms the homepage
source matches the pre-review version. Desktop and mobile homepage/slideshow,
shared button-label and Follow Us checks pass. Responsive checks at 320px, 360px,
768px and 1024px and no-JavaScript fallbacks pass. Initial button-label assertions
were corrected to inspect the text of navigation controls hidden at the current
viewport, then rerun successfully. No production content adjustment was needed
for those assertions.

Current working branch: `main`, as requested by the owner. The former
`improve-homeorg-enquiry-preview` branch is retired; its completed changes are
preserved on `main`. No deployment or production
submission is authorised until the owner approves. Existing page URLs, titles,
descriptions, canonicals, social metadata and original image files are preserved.

## Confirmed findings and changes

| Page URL | Source | Confirmed issue | Preview change |
| --- | --- | --- | --- |
| https://homeorg.com.au/services/specialised/ | `src/pages/services/specialised.astro` | Accessibility/independence heading leads to pre-move, packing and new-home panels and a moving enquiry button. | Replace those panels with practical organising, clearer pathways, reachable storage, labels and household goals. Add a household/support-coordinator enquiry explanation. |
| https://homeorg.com.au/ | `src/pages/index.astro`, `public/styles/global.css` | Six-slide hero followed by a second introduction repeats the enquiry prompt; testimonials sit below several sections and no project comparison appears on the homepage. | One static introduction states the work and service area, followed immediately by the existing pantry comparison and unchanged Nadine testimonial. Remove five hero image elements and slideshow timer. |
| https://homeorg.com.au/ | `src/pages/index.astro` | Homepage service cards describe services without links to their detail pages. | Link each service heading to its existing route. |
| https://homeorg.com.au/ and https://homeorg.com.au/services/ | `src/pages/index.astro`, `src/pages/services.astro` | Cards mention NDIS collaboration without explaining scope. | Retain accessibility and independence details; omit the unconfirmed NDIS claim pending owner confirmation. |
| https://homeorg.com.au/contact/ | `src/pages/contact.astro`, `public/js/contact.js` | Full address, phone, referral source and preferred date are all required. The server already permits suburb-only enquiries and optional preferences. | Require name, email, suburb and contact preference; require phone only for phone/SMS replies. Date and referral source become optional. Add optional enquirer role and specialised service choice. |
| https://homeorg.com.au/contact/ | Same files | Booking wording competes with the existing later-confirmation explanation. | Lead with a free 30-minute phone-chat request and repeat that the appointment is confirmed later. Keep success/error announcements and direct contact fallback. |
| All reviewed pages | `src/layouts/Base.astro` and page sources above | Primary enquiry labels vary between contact, booking, consultation and quote. | Use “Request a free 30-minute phone chat” across the reviewed pages and shared enquiry controls. Remove the floating homepage control so it does not cover early evidence. |

Live source references: [homepage](https://homeorg.com.au/),
[Services](https://homeorg.com.au/services/),
[Specialised Needs Support](https://homeorg.com.au/services/specialised/),
[Contact](https://homeorg.com.au/contact/),
[existing pantry project](https://homeorg.com.au/gallery/).
The web reader returned an older cached Services response; its old 15-minute
wording is not treated as a confirmed current defect. The local Services source
and returned live response agree on the accessibility/independence service pillar.

## Why the specialised page shows moving content

Git commit `c802dfd` created this route on 4 February 2026. Its title, description
and H1 already said Specialised Needs Support, but its body and enquiry button
contained moving support. This is a source-content mismatch, rather than a bad
navigation destination, CMS lookup, redirect or runtime service selection.
Commit `f556fcb` on 29 September 2026 retained that body while improving its images
and interactions; the earlier audit explicitly records that retention. The new
request authorises correcting the mismatch.

The replacement uses HomeOrg's existing service-card descriptions, the specialised
page introduction, the existing label/flow organising approach and judgement-free
household wording. It makes no claims about NDIS registration, eligibility, plan
management, pricing categories or funding. Owner confirmation is requested for
those claims and for the precise scope of coordinator collaboration.

## Form and delivery

Suburb is enough to discuss service area and arrange first contact. A street
address can be collected later if an in-home visit is arranged. Email remains
required because the existing service sends an acknowledgement. Phone is required
only when the visitor requests a phone/SMS reply. The preferred date is a request,
not a reserved slot; neither frontend nor handler books a calendar appointment.

The existing handler in `netlify/functions/send-email.js` sends owner notification
before returning success and treats acknowledgement failure separately. It already
supports suburb, enquirer role and optional dates; no backend or production
recipient change is needed. The optional date now uses the native browser control,
removing the Flatpickr CDN script and two external stylesheets.

Browser responses and backend transports are mocked during automated checks.
These checks cannot establish inbox receipt, spam placement, OAuth configuration,
Netlify runtime behaviour or deployed rate-limit enforcement. A staging inbox and
non-production sending configuration have been requested; no live submission or
email has been sent. Before publication, send a labelled synthetic enquiry to
that inbox, verify the owner notification and visitor acknowledgement arrive,
check suburb/service/role/date values and reply-to headers, then record the result.
Do not point a test at the current production recipient.

## Review artifacts and validation

Before/after screenshots are local build captures at 390 × 844, with external
providers blocked, under `.audit/review/`. They cover homepage, specialised page
and contact. Social embeds appear blank in these captures because their providers
are blocked. Original project photos and reviews are retained. The photo component
already generates responsive WebP, srcset and intrinsic sizes; this pass retains
that pipeline. No Core Web Vitals or real-device performance claim is made.

Validation:

- `npm test`: all 19 tests pass, including input validation, owner-send failure,
  acknowledgement failure and legacy address/suburb compatibility. Google API
  module loading made the full run slow; a separate isolated run of the six
  existing enquiry regressions also passed with the existing transport mocks.
- `npm run check`: 40 files checked, zero errors, warnings or hints.
- `npm run build`: all 14 static pages and responsive image output built.
- Browser suite: 17 of 18 desktop/mobile scenarios passed initially. The mobile
  page scan encountered missing canonical metadata in a run that overlapped a
  rebuild of the served output; rerunning against the final, stable build passed. All 18
  scenarios have therefore passed, with that rerun disclosed.
- Browser checks cover all 13 public routes, WCAG A/AA axe scans, layout overflow,
  images, internal targets, canonical/schema metadata, sitemap/robots/404,
  keyboard comparisons, service tabs, mobile focus containment/Escape, no-script
  fallback, service-to-enquiry navigation and form validation/error/success states.
  The homepage's enquiry button is confirmed within the 390 × 844 first screen.
- Email-reply enquiries succeed without phone, date or referral source in the
  mocked browser flow; rate-limit/network errors preserve details and focus the
  status announcement. Acknowledgement failure does not invite duplicate sending.
- Extra final layout checks at 320px, 360px, 768px and 1024px pass across the
  homepage, Services, specialised page, gallery and contact, along with the
  no-JavaScript navigation/contact fallback.

Real staging inbox delivery and owner confirmation of any added NDIS wording
remain publication gates. External provider availability, full assistive-technology
conformance and deployed function/rate-limit behaviour are outside local checks.
