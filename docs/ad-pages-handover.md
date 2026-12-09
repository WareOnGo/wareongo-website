# Google Ads landing-page handover

The 9 December 2026 Marketing handover covers `/bangalore`, `/bangalore/peenya`,
`/bangalore/nelamangala`, `/bangalore/hoskote`,
`/bangalore/electronic-city-jigani-bommasandra`, `/bangalore/sheds` and `/hosur`.
They use the shared ad template, also used by the existing Hyderabad campaign.
Ordinary website layouts are unchanged.

The ad footer includes the homepage Contact Us phone and email above the legal
links. On screens below 768px, the contact bar appears after one viewport of
scrolling. It yields to the footer, overlapping submit buttons and focused form
fields. The existing desktop WhatsApp button remains. Call uses the confirmed
Contact Us number, `+917400184225`; WhatsApp retains the campaign number,
`919180327074`, and the page-specific message and analytics attribution.

Metadata, the hero summary and inventory body copy use the same exact count.
Bangalore reads the warehouse API's exact city total, independent of editorial
statistics overrides. Area pages retain their existing inventory rules, including
union deduplication and excluded neighboring markets. The initial HTML uses a
fresh build snapshot. Browser mount and window focus refresh from live inventory;
a failed or aborted refresh retains the last complete snapshot. Empty inventory
is represented as zero. Older numeric metadata claims are resolved at render time;
new copy can use `{listings}`. Rent and response-time figures are not replaced.

All campaigns appear directly under Ad pages in the CMS using existing records.
The optional `copy.introText` renders beneath the inventory summary. Missing or
blank intro text adds nothing, and a local page never inherits Bangalore's intro.
H1 and FAQs continue through the existing draft/approval/build workflow.

## Rollout and validation

Deploy the backend content readers, then the website, then the CMS editor.
No SQL migration, reseeding, URL change, robots change or tracking-tag change is
required. Publishing remains a separate deployment action.

Run `npm run test:ad-pages` in the website, backend and CMS. In the website also
run TypeScript, `test:lead-submissions` and `test:analytics`; in the CMS run
`test:ai-writing`, `test:agent-cms` and `test:deploy`.

For the database and browser checks, provide a disposable PostgreSQL database
at localhost, named `cms_micromarket_ad_test`, owned by `cms_test`, then run from
the CMS:

```sh
CMS_TEST_DATABASE_URL=postgresql://cms_test:password@127.0.0.1:55449/cms_micromarket_ad_test npm run test:ad-pages:postgres
CMS_TEST_DATABASE_URL=postgresql://cms_test:password@127.0.0.1:55449/cms_micromarket_ad_test npm run test:ad-handover:e2e
```

The E2E runner resets only the ad tables in that explicitly guarded test database,
builds isolated production CMS and website copies, intercepts the lead submission,
and blocks external browser requests. It checks all seven routes at phone and
desktop widths, inventory changes after build, CMS draft privacy and publication,
and approved copy in rebuilt HTML and hydrated pages. Screenshots and a JSON report
are saved in the printed `/tmp/wareongo-cms-preview-e2e-*` directory. The fixtures
use the production content controllers against local PostgreSQL and controlled
warehouse inventory. This does not deploy or send production leads.
