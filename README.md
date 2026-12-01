# ExportGuide

React product guide with Razorpay checkout and direct post-payment PDF downloads. It has no customer database, login, order history, email collection, or admin panel. Razorpay processes payments; a private Vercel Blob store holds the product PDF.

## Local setup

1. Install Node.js 22.13 or newer and run `npm install`.
2. Copy `.env.example` to `.env`. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `DOWNLOAD_TOKEN_SECRET`, and `BLOB_PDF_PATH`.
3. Create a **private** Vercel Blob store and create a read/write token for local development. Set it as `BLOB_READ_WRITE_TOKEN` in `.env`.
4. Upload your PDF with `npm run upload:guide -- /absolute/path/to/your-guide.pdf`. Set `BLOB_PDF_PATH` to the pathname printed by the uploader.
5. Run `npm run build`, then `npm start` and open http://localhost:3000. Use Razorpay test keys until the purchase and download flow has been verified.

Generate a download signing secret with `openssl rand -hex 32`. Never commit `.env` or share your Razorpay or Blob secrets.

## Deploy to Vercel

1. Import this repository into Vercel. Use the repository root as the project root. `vercel.json` configures the Vite build, static output and API rewrites.
2. Create and connect a **private** Vercel Blob store to the Vercel project. Upload the product PDF as `product/indian-product-export-guide.pdf` (or update `BLOB_PDF_PATH` to match its pathname). The private Blob store contains the guide only, not customer data.
3. Add these environment variables to Vercel for Production (and Preview if needed): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `DOWNLOAD_TOKEN_SECRET`, `BLOB_PDF_PATH`, and optionally `SUPPORT_EMAIL`. Connecting the Blob store supplies its runtime access configuration.
4. Deploy and test with Razorpay test keys. Confirm a captured INR 49 payment produces a working download. Switch to live Razorpay keys only after a successful end-to-end test.
5. Add `www.exportguide.in` under the Vercel project's **Settings → Domains**, then copy the exact DNS records Vercel provides into your domain registrar. Vercel may also recommend a redirect or DNS record for the apex domain.

No database, SMTP server, background worker, or payment webhook is used. A signed download URL expires after 30 minutes. The browser may keep that temporary link in session storage so the buyer can retry the download during the session. Razorpay handles payment processing and may collect information required by its checkout; Vercel may process routine request metadata.

## Development and validation

- `npm run dev` starts Vite for frontend work; run `npm start` separately for the local API and static server.
- `npm run build` builds the React site into `public/app`.
- `npm test` checks payment validation and download-token signing/expiry.

The deployment cannot process real payments until valid Razorpay credentials and the actual guide PDF are configured.
