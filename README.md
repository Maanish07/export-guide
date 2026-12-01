# ExportGuide

React product guide with Razorpay checkout and a payment-gated Google Drive link page. It has no customer database, login, order history, email collection, or admin panel. Razorpay processes payments; the configured Drive link is revealed after server-side payment verification.

## Local setup

1. Install Node.js 22.13 or newer and run `npm install`.
2. Copy `.env.example` to `.env`. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `DOWNLOAD_TOKEN_SECRET`, and `GUIDE_DRIVE_URL`.
3. Upload your PDF to Google Drive and set access to **Anyone with the link**. Copy the file's view/share URL into `GUIDE_DRIVE_URL`.
4. Run `npm run build`, then `npm start` and open http://localhost:3000. Use Razorpay test keys until the purchase and delivery flow has been verified.

Generate a signing secret with `openssl rand -hex 32`. Never commit `.env` or share your Razorpay or signing secrets.

## Deploy to Vercel

1. Import this repository into Vercel. Use the repository root as the project root. `vercel.json` configures the Vite build, static output and API rewrites.
2. Upload the PDF to Google Drive, set access to **Anyone with the link**, and copy its file share URL.
3. Add these environment variables to Vercel for Production (and Preview if needed): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `DOWNLOAD_TOKEN_SECRET`, `GUIDE_DRIVE_URL`, and optionally `SUPPORT_EMAIL`.
4. Deploy and test with Razorpay test keys. Confirm a captured INR 49 payment opens the delivery page and its Google Drive link. Switch to live Razorpay keys only after a successful end-to-end test.
5. Add `www.exportguide.in` under the Vercel project's **Settings → Domains**, then copy the exact DNS records Vercel provides into your domain registrar. Vercel may also recommend a redirect or DNS record for the apex domain.

No database, SMTP server, background worker, or payment webhook is used. A signed access token expires after 30 minutes and is kept in browser session storage. The delivery page asks the server to re-check the payment before showing the configured Drive link. A Drive link set to "Anyone with the link" is shareable after a buyer receives it; payment verification gates access to the page, not subsequent use of Google's link. Razorpay handles payment processing and may collect information required by its checkout; Vercel may process routine request metadata.

## Development and validation

- `npm run dev` starts Vite for frontend work; run `npm start` separately for the local API and static server.
- `npm run build` builds the React site into `public/app`.
- `npm test` checks payment validation, link configuration, and download-token signing/expiry.

The deployment cannot process real payments until valid Razorpay credentials and the actual Google Drive file URL are configured.
