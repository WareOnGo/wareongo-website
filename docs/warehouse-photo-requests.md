# Warehouse photo requests

Cards without usable photos show the approved WareOnGo logo, “Want a closer look?” and “Request photos” treatment. This also appears when all supplied image sources fail. Clicking the button opens the existing contact form with the same fields and company-name validation as a warehouse enquiry.

The button uses the approved 184 × 44px size, 44px logo and 16px/14px text scale within the existing 16:9 image area. It is independently clickable above the card link and receives keyboard focus when the dialog closes. Freshness information moves into a reserved row below the specifications for these cards, keeping it clear of the photo action on small screens.

## Lead delivery

The existing `POST /enquiries` endpoint receives the source `warehouse-card-<warehouse ID>-request-photos`, alongside the normal contact fields and optional Google click attribution. The source is persisted in the enquiry record and sent to Sheets, email and CRM. The backend adds `Request photos for warehouse #<warehouse ID>` to the email and CRM details, and retains the warehouse link in CRM. No database migration or additional endpoint is required.

The Bangalore and micromarket ad pages use their existing shared contact dialog. Photo requests preserve this warehouse-specific source instead of replacing it with the general campaign source; the campaign/page context remains available through GA4, `gclid` and `pagePath`.

## GA4 contract

The existing analytics transport sends:

| Event | Trigger |
| --- | --- |
| `cta_click` | The photo request button is activated. |
| `form_open` | The enquiry dialog opens for that warehouse. |
| `lead_form_start`, `form_attempt` | The user starts filling or submits the form. |
| `form_validation_error`, `form_error` | Validation or submission fails. |
| `form_close` | The dialog closes without a successful submission. |
| `generate_lead` | The backend accepts the enquiry; emitted once by the existing lead hook. |

The photo-request context carries `cta_id: request_photos`, `label: Request photos`, `warehouse_id`, `form_id: warehouse_card_enquiry`, `lead_type: warehouse_enquiry`, and the existing page/list/placement context. A saved lead also carries the returned `lead_id`. These use the existing parameter allowlist; no contact values or raw server errors are sent to GA4.

This keeps photo requests within the existing warehouse lead funnel and distinguishes them by `cta_id`. Opening or cancelling the form and failed submissions do not generate a lead. This follows Google's [recommended `generate_lead` event](https://developers.google.com/analytics/devguides/collection/ga4/reference/events#generate_lead).

## Verification

- Website unit checks: warehouse-card rendering and independent controls, contact payload/attribution, analytics transport.
- Backend checks: mandatory company name, persisted photo source, readable CRM/email details, warehouse link, Sheets delivery and existing lead delivery failure handling.
- Browser checks: desktop and small mobile layouts, form validation, failed submission and retry, exactly one successful lead event, keyboard focus, switching warehouses/intents, failed photos and shared ad-page forms.
- TypeScript, targeted lint and a Vite production bundle build.
- Full production SSG pipeline: all 20 build steps passed in an isolated copy of current `main` plus the three photo-request frontend files, using a fresh install from its lockfile. The API used local read-only fixtures; the IndexNow notification was excluded. Unrelated pending repository changes were excluded.
- Production browser verification at 320px and 1440px: finalized HTML and critical styling, hydration without React errors, the existing form, focus restoration, and the real Google tag's outgoing `generate_lead` request. Exactly one lead carried `request_photos`, the warehouse ID and returned enquiry ID. Collection requests and form submissions were intercepted locally.

The browser suite is `wareongo-evals/tests/specs/warehouse-card-photos.spec.ts`; use `playwright.cards.config.ts` with `--project=cards-chromium`. Tests intercept submissions and analytics rather than creating live leads.

The production audit is `wareongo-evals/tests/support/check-photo-request-build.mjs`. Its output identifies the isolated site; set `WEBSITE_DIR` to that path and `EVAL_STATIC_SERVER=true EVAL_PHOTO_REQUEST_AUDIT=true` when running `playwright.analytics-transport.config.ts` with `--grep 'production photo request'`. Evidence and screenshots are in `listing-image-mvps/implementation/production-build.json`, `production-ga4-transport.json`, and `production-photo-card-*.png`.

## Release

Deploy the frontend and backend changes, including the new `utils/warehouseEnquirySource.js`. No database migration is required. The feature is ready for deployment based on these checks; this audit does not certify other pending workspace changes. No deployment or live lead submission was performed. After deployment, verify one real photo request reaches the configured CRM/email/Sheets destinations and GA4 property with the correct warehouse ID. GA4 property settings and live destination receipt were not changed or verified by the local audit.
