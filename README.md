# ExportGuide - India to the world

Single-server Node.js 22.13+ project. Responsive React landing page, Razorpay hosted checkout, SQLite persistent orders, SMTP PDF fulfilment with retry worker, and buyer-verified reviews. No admin panel, fabricated reviews, or actual PDF supplied.

## Local setup
1. Install Node.js 22 LTS (22.13 or higher). Open this folder in a terminal.
2. `npm install`
3. Build the React website with `npm run build`.
4. `cp .env.example .env` (Windows: copy the file manually). Configure values privately; do not commit .env.
5. `npm start` then open http://localhost:3000. Preview mode is intentionally enabled until the launch requirements are met.
6. Place the actual PDF at `private/exportguide.pdf`, outside public. Confirm the file fits your SMTP attachment limits. Add genuine cover and sample images and update the React app in `client/src/main.jsx`; confirm the suggested topics against the PDF. Finalize policy text and business/support details. Remove draft notices only after review.
7. Use Razorpay test keys first. Set auto-capture in Razorpay. Set webhook URL to `https://YOUR-DOMAIN/api/webhook` and subscribe to `payment.captured` and `order.paid`. Use the configured webhook secret. For local testing use a trusted HTTPS tunnel and set PUBLIC_ORIGIN to its exact origin. Set LAUNCH_READY=true only after completing the setup. Test keys are visibly marked; switch to live keys only after end-to-end testing.
8. Configure SMTP host, port, credentials and verified sender. Port 587 uses STARTTLS; port 465 use SMTP_SECURE=true. Configure SPF/DKIM/DMARC for your domain. Use an SMTP test inbox when testing. Test successful and failed payment, cancelled checkout, duplicate webhook, invalid signature, incorrect amount, delivery failure and retry. Confirm PDF attachment opens.

## Deployment
Use a persistent single-instance Node hosting service or VPS with HTTPS reverse proxy and durable private volume for database/PDF. Set PUBLIC_ORIGIN to your exact HTTPS origin, without trailing slash. Set TRUST_PROXY=1 only behind exactly one trusted reverse proxy; restrict direct access to the app port. Do not host private files via the proxy. Keep the process running continuously; the delivery/reconciliation workers require it. Back up SQLite consistently using SQLite backup tooling, not a raw copy during writes. Test restoring backups. Do not expose .env or private directory. SQLite is chosen instead of MySQL to simplify a single-instance deployment. Migrate to a managed DB/queue for multiple instances.

## Operational notes
Amount is fixed server-side at 4900 paise. Checkout callback HMAC and captured payment API verification, signed raw-body webhooks, durable order state, periodic recent-order reconciliation. Duplicate callbacks/webhooks cannot create a second fulfilment record. SMTP acceptance is not a guarantee of inbox delivery. If process crashes during sending, exact-once email cannot be guaranteed with ordinary SMTP. Automatic retries max five. Reconciliation covers up to 25 recent created orders per run, within 24h; check Razorpay dashboard for older/unreconciled payments. Refunds are handled manually in Razorpay; order records are managed through the database. Cancelled payment orders remain created, not classified as failed. Reviews require the purchaser's session token and consent, then appear publicly as verified-purchaser feedback. No actual payment or SMTP credentials included. Test integration on your own merchant/test account before launch.

## Validation
`npm run build` compiles the React app into `public/app`, which Express serves. `npm test` runs local signature and captured-payment tests. `node --check server.js` checks syntax. Real gateway and SMTP behaviour must be tested with configured accounts. Use `npm run dev` for frontend development and `npm start` for the Express API.
