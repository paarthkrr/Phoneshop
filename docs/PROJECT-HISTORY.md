# Mobile Recellr: what's been built, what's left, and why

The running record of the work on this repo with Claude (Oct–Dec 2026). Newest first.
`CLAUDE.md` has the rules and the deploy routine.

## Owner's decisions to keep
- **Dec 2026 pivot:** no phone sales in Australia. Website = repairs + buying phones +
  accessories. /shop, /used-phones-sydney and the refurbished-grades guide redirect to the
  accessories sale. Next ~1.5 months: clear $2–4k of old accessories (clearance on the
  website, in store with repairs, eBay/Marketplace/bundles, Google free listings), then
  new-model accessories from a supplier with Google Ads. Shopify was considered and
  parked: the site already has an accessories shop; the missing piece is online card
  payment (Stripe, needs the owner's account).
- **Licence:** buying/selling used phones needs an NSW second-hand dealer licence; until
  it arrives the shop does repairs only. The website keeps its buy/sell pages as they are
  ("website waise rakh, order accept nahi karenge").
- **Opening animation:** the burgundy reveal (`INTRO_VARIANT = 12`, added by the owner on
  12 Oct) is live; the older "phones merge" intro (11) still works. Preview either with
  `?intro=11` / `?intro=12`. The "luxury animations" added 19 Oct were reverted by the
  owner the same day. The home page "scroll to look inside" phone animation works.
- **Railway auto-deploy** from GitHub is parked; deploys are done by hand (see CLAUDE.md).
- **Fake reviews:** refused; only legitimate review requests (QR card, follow-up email).
- **WhatsApp:** one-tap WhatsApp from staff phones. Fully automatic WhatsApp/SMS needs the
  WhatsApp Business API or an SMS provider (paid per message, Spam Act consent): the
  owner's call, not done.
- **AI assistant:** uses the server's existing AI key (the one the website chat "Mate"
  uses). Claude via the Anthropic SDK (`claude-opus-5-5`) or Groq as fallback.

## Shipped (PR numbers)
- **#92 Ask AI + Ask your data.** "✨ Ask AI" button / Ctrl+K on every portal screen: type or
  speak (English/Hindi) e.g. "Ann 0400… ka iPhone 13 screen $189 kal 5 baje dev ko do"; it
  becomes an editable preview (book a repair, add customer, reminder, expense, search,
  open a screen), saved only on "Do it". Reports: "Ask your data" answers from totals only,
  no customer details sent. Backend `ai.js` (`/ai/command`, `/ai/ask`).
- **#91** Emails: "part arrived" and "warranty ends in a week". Doorstep: route per
  technician on Google Maps, days off, "On my way 20/40 min" WhatsApp. Stock: change many
  prices at once. Repair prices: new device types, exact price per model shown on the
  website. Catalog CSV export/import. Real Code 128 barcode generator.
- **#90** Repair job: before/after photos and customer damage photos (staff-only
  `job_photos` table), on-screen signature on intake terms, shelf/bin, staff notes thread,
  6-point QC before "ready", technician skills + daily targets + best-fit suggestion, job
  templates. Reports: technicians, top models/repairs, parts spend by supplier, customers
  new/repeat/lapsed, on-time rate. Register: discounts need a reason (staff limit %),
  emailed receipts, quick-sell best accessories. Till: correct a closed day with a reason.
  Website: customer can add damage photos after a repair request.
- **#89** Register > Sales: refunds (part/full, back in stock) and undo a mistaken sale
  (till, profit and reports adjust). New job: past-customer picker, passcode (wiped when the
  job closes). Doorstep visit edit + technician note. One follow-up email a week after
  collection (with opt-out).
- **#88** "My day" for technicians; parts per job from needed → ordered → arrived → fitted
  and a cross-job "parts to order" list; pickup time; cancel/delete a job; website repair
  requests New/Contacted/Closed; automatic "ready to collect" email and reminders at 3 and
  7 days (`pickup-reminders.js`); edit/delete for parts, phone models (hide built-ins),
  expenses. Found by a click-every-button audit: status change crashed on older jobs.
- **#87** Customers: profiles built from every repair, request, trade-in, sale and order,
  matched by phone/email (before, only trade-ins and sales counted, so the page looked
  empty), with add/edit/tags/consent/notes/reminders/message/merge/remove/CSV and segments.
  First load: no more white flash (React rendered nothing on its first pass; now keeps
  the pre-built page; CSS/loader no longer downloaded twice; lighter main bundle).
  Promise times with hour and quick picks.
- **#86** Flow boards for trade-ins, stock and web orders; doorstep visits calendar by
  technician and day with clash warnings.
- **#85** Repair Bench as a board (time at each step) with bench stats.
- **#74–#84** Theme tokens + dark mode + brand colours; fewer-step website flows; customer
  message templates (WhatsApp/text/email) and Google review requests; daily summary email;
  aged-stock price drops and Marketplace listing copy; editable repair prices; website
  funnel analytics; repair price approval link; SEO (11 Sydney search pages, guides, llms.txt,
  areas page, schema, Core Web Vitals); Postgres moved to Singapore.

## Still open (from the 147-item gap audit)
Not built yet; all buildable without new accounts:
- Parts: supplier list (contacts, lead times), purchase orders with partial deliveries,
  return faulty part to supplier (RMA), stocktake with variance report.
- Customers: store credit, device registry per customer (IMEI + history), "phone is 2
  years old" follow-ups, business customers (company, ABN, invoice to company).
- Register: gift cards/vouchers, lay-by.
- Team: clock in/out and hours, commission on sales.
- Website: booking real free slots per technician, customer account page (my repairs,
  invoices, warranty), chat hand-off to WhatsApp with the job number.
- Power BI-style insights dashboard (charts, trends, forecasts) beyond the Reports tab.

Needs the owner (account, cost or decision): automatic WhatsApp/SMS, missed-call text-back,
card terminal (Square/Tyro/Stripe), Xero/MYOB, Afterpay/Zip at the counter, live Google
reviews widget (Places API key), live supplier price feeds, a second shop location.
After the licence: police/register reporting, seller ID rules, hold period before resale.

## Where things live (frontend/src)
Repair Bench `repair-tickets.jsx` (+ `tech-day.jsx`, `job-extras.jsx`, `bench-settings.jsx`,
`doorstep-calendar.jsx`, `tech-time.jsx`); Register `pos-inventory.jsx` (+ `sales-tab.jsx`,
`pos-extras.jsx`, `flow-board.jsx`); Customers & reports `crm-dashboard.jsx` (+
`customers-tab.jsx`, `customers.js`, `repair-reports.jsx`); Pricing `admin-pricing-console.jsx`;
Dashboard `daily-dashboard.jsx`; Till `till-reconciliation.jsx`; AI `ai-assistant.jsx`;
website pages `home.jsx`, `repairs.jsx`, `seo-landing.jsx`, `storefront.jsx`.
