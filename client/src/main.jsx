import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../public/style.css';
import './download.css';

const chapters = [
  'ODOP product discovery',
  'Understanding GI tags',
  'Regional craft opportunities',
  'Agricultural and food products',
  'Market and buyer research',
  'Product quality and compliance',
  'Pricing for global markets',
  'Export documentation',
  'Shipping and logistics',
  'Your opportunity roadmap',
];

const products = [
  ['🌿', 'ODOP products', 'One District One Product selections across Indian districts'],
  ['🏆', 'GI-tagged goods', 'Geographical indications rooted in a region and its traditions'],
  ['🏺', 'Art & handicrafts', 'Woodwork, paintings, pottery, metalwork and weaving'],
  ['🌾', 'Agricultural produce', 'Fruits, spices, grains, tea, coffee and processed foods'],
  ['🧵', 'Textiles & apparel', 'Handlooms, cotton, silk, embroidery and fashion goods'],
  ['💎', 'Traditional jewellery', 'Region-specific craft, beads, metals and accessories'],
  ['🌶', 'Indian flavours', 'Spices, condiments, packaged foods and wellness goods'],
  ['🌱', 'Sustainable products', 'Jute, bamboo, natural fibre and reusable goods'],
  ['⚙', 'Manufactured goods', 'Engineering, leather, components and industrial products'],
];

const resources = [
  ['ODOP', 'District product research', 'https://odop.cdfifamily.com/'],
  ['GI Registry', 'Registered indications', 'https://ipindia.gov.in/registered-gls.htm'],
  ['DGFT', 'Foreign trade', 'https://www.dgft.gov.in/'],
  ['APEDA', 'Agricultural exports', 'https://apeda.gov.in/'],
  ['ICEGATE', 'Customs and shipping', 'https://www.icegate.gov.in/'],
];

async function api(url, body) {
  const response = await fetch(url, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({ error: 'Request failed' }));
  if (!response.ok) throw new Error(result.error || 'Request failed');
  return result;
}

function Logo() {
  return <a className="logo" href="#"><span className="logo-mark">EG</span>export<span>guide.</span></a>;
}

function ProductCards() {
  return (
    <div className="product-grid">
      {products.map(([icon, title, description]) => (
        <article key={title}>
          <span aria-hidden="true">{icon}</span>
          <h3>{title}</h3>
          <small>{description}</small>
        </article>
      ))}
    </div>
  );
}

function getSavedDownload() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('egDownload') || 'null');
    if (
      typeof saved?.token === 'string'
      && saved.token.length < 2048
      && Number.isInteger(saved.expiresAt)
    ) return saved;
    sessionStorage.removeItem('egDownload');
  } catch {
    return null;
  }
  return null;
}

function CheckoutDialog({ config, shouldOpen, onOpen, onOpened }) {
  const dialogRef = useRef(null);
  const [message, setMessage] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [download, setDownload] = useState(getSavedDownload);
  const [downloadExpired, setDownloadExpired] = useState(() => (
    download && download.expiresAt <= Math.floor(Date.now() / 1000)
  ));
  const [paymentResponse, setPaymentResponse] = useState(null);

  useEffect(() => {
    if (!shouldOpen || !dialogRef.current || dialogRef.current.open) return;
    dialogRef.current.showModal();
    onOpened();
    if (!config.ready) setMessage('Checkout is not configured yet. No payment was started.');
    else setMessage('');
  }, [config.ready, onOpened, shouldOpen]);

  useEffect(() => {
    if (!download) return undefined;
    const timeout = window.setTimeout(() => {
      setDownloadExpired(true);
      setMessage('Your download link expired. Please contact support if you already paid.');
    }, Math.max(0, download.expiresAt * 1000 - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [download]);

  const close = () => dialogRef.current.close();

  async function verifyPayment(response) {
    setMessage('Verifying payment with Razorpay…');
    try {
      const result = await api('/api/verify', response);
      const entitlement = { token: result.token, expiresAt: result.expiresAt };
      setDownload(entitlement);
      setDownloadExpired(false);
      try {
        sessionStorage.setItem('egDownload', JSON.stringify(entitlement));
      } catch {
        setMessage('Your download is ready. Keep this page open until you save the PDF.');
      }
      setPaymentResponse(null);
      setMessage('Payment verified. Your download is available for the next 30 minutes.');
    } catch (error) {
      setMessage(`${error.message} If payment succeeded, retry verification before paying again.`);
    }
  }

  async function startCheckout() {
    if (!config.ready) {
      setMessage('Checkout not yet configured. No payment collected.');
      return;
    }
    if (typeof window.Razorpay !== 'function') {
      setMessage('Razorpay checkout could not load. Please try again later.');
      return;
    }

    setIsPaying(true);
    try {
      const gatewayOrder = await api('/api/orders', {});
      const checkout = new window.Razorpay({
        key: gatewayOrder.key,
        amount: gatewayOrder.amount,
        currency: gatewayOrder.currency,
        order_id: gatewayOrder.orderId,
        name: 'ExportGuide',
        description: 'Indian Product Export Guide PDF',
        theme: { color: '#247a58' },
        handler: (response) => {
          setPaymentResponse(response);
          if (!dialogRef.current.open) dialogRef.current.showModal();
          verifyPayment(response);
        },
        modal: {
          ondismiss: () => {
            if (!download && !dialogRef.current.open) dialogRef.current.showModal();
            if (!download) setMessage('Checkout closed. If your payment completed, finish verification before trying to pay again.');
          },
        },
      });
      close();
      checkout.open();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsPaying(false);
    }
  }

  async function downloadGuide() {
    if (!download || isDownloading || downloadExpired) return;
    setIsDownloading(true);
    try {
      const response = await fetch('/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: download.token }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({ error: 'Download request failed.' }));
        throw new Error(result.error || 'Download request failed.');
      }
      const fileUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = fileUrl;
      link.download = 'Indian-Product-Export-Guide.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
      setMessage('Your PDF download has started.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <>
      <div className="sticky">
        <b>₹49 <small>one time</small></b>
        <button onClick={onOpen}>Get the guide →</button>
      </div>
      <dialog id="checkout" ref={dialogRef}>
        <button className="close" type="button" onClick={close} aria-label="Close">×</button>
        <div className="eyebrow">ORDER SUMMARY</div>
        <h2>Get your digital guide.</h2>
        <div className="total"><b>Digital PDF</b><strong>₹49</strong></div>
        {!download && <p>Pay securely with Razorpay. After payment is verified, download the PDF directly—no ExportGuide account or email form.</p>}
        {!download && <button type="button" onClick={startCheckout} disabled={!config.ready || isPaying}>{isPaying ? 'Opening secure checkout…' : 'Pay ₹49 via Razorpay'}</button>}
        {download && <button className="download-link" type="button" onClick={downloadGuide} disabled={isDownloading || downloadExpired}>{downloadExpired ? 'Download link expired' : isDownloading ? 'Preparing your download…' : 'Download your guide →'}</button>}
        {downloadExpired && config.support && <small>Need help? <a href={`mailto:${config.support}`}>Contact support</a>.</small>}
        {paymentResponse && !download && <button type="button" className="verify-again" onClick={() => verifyPayment(paymentResponse)}>Retry payment verification</button>}
        <small><a href="/policies.html" target="_blank" rel="noreferrer">Purchase, privacy and refund policies</a></small>
        <p id="message" role="status">{message}</p>
        <small>Razorpay processes your payment. ExportGuide does not save customer or payment details.</small>
      </dialog>
    </>
  );
}

function App() {
  const [config, setConfig] = useState({});
  const [launchNote, setLaunchNote] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api('/api/config')
      .then((result) => {
        if (!active) return;
        setConfig(result);
        if (!result.ready || result.testMode) {
          setLaunchNote(!result.ready
            ? 'Preview mode: checkout opens after the seller completes setup.'
            : 'Razorpay test mode: no real money is collected.');
        }
      })
      .catch(() => {
        if (active) setLaunchNote('Unable to connect to the server. Please try again later.');
      });
    return () => { active = false; };
  }, []);

  const openCheckout = () => setCheckoutOpen(true);

  return (
    <>
      <div className="top">FROM INDIA TO THE WORLD <span> | </span> One-time purchase · ₹49</div>
      <header>
        <nav className="wrap">
          <Logo />
          <div className="links">
            <a href="#products">Opportunities</a><a href="#inside">Inside the guide</a>
            <a href="#resources">Resources</a><a href="#faq">FAQs</a>
          </div>
          <button onClick={openCheckout}>Get the guide →</button>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div className="wrap hero-grid">
            <div>
              <div className="eyebrow light"><span className="dot" /> Discover India's export potential</div>
              <h1>From India's finest<br />to the <em>world.</em></h1>
              <p className="lead">Discover handpicked Indian products with global promise—from ODOP and GI-tagged goods to traditional crafts and agricultural produce.</p>
              <div className="hero-proof">
                <div className="proof-avatars"><span>OD</span><span>GI</span><span>IN</span></div>
                <p><strong>A curated digital guide to Indian products</strong><br />Research-led. Region-focused. Export-ready.</p>
              </div>
              <div className="hero-actions">
                <button className="primary" onClick={openCheckout}>Explore the complete guide →</button>
                <a className="secondary" href="#inside">See what's inside</a>
              </div>
              <div className="hero-price"><strong>₹49</strong><span>one-time purchase<br />Instant digital delivery</span></div>
              <div className="micro"><span>✓ Curated product insights</span><span>✓ Secure checkout</span></div>
              {launchNote && <p id="launchNote" className="launch-note">{launchNote}</p>}
            </div>
            <div className="visual">
              <div className="orbit" />
              <div className="book">
                <span>EXPORTGUIDE / INDIA</span>
                <h2>THE INDIAN<br />EXPORT<br /><em>GUIDE.</em></h2>
                <svg viewBox="0 0 180 180" fill="none" stroke="#f2c77a" strokeWidth="1" aria-hidden="true">
                  <circle cx="90" cy="90" r="65" /><ellipse cx="90" cy="90" rx="35" ry="65" />
                  <ellipse cx="90" cy="90" rx="65" ry="30" />
                  <path d="M25 90H155M90 25V155M40 48Q90 72 140 48M40 132Q90 108 140 132" />
                  <ellipse cx="90" cy="90" rx="83" ry="30" transform="rotate(-30 90 90)" strokeDasharray="4 4" />
                  <circle cx="118" cy="60" r="5" fill="#99f2c2" />
                </svg>
                <small>MADE IN INDIA. SOLD TO THE WORLD.</small>
              </div>
              <div className="float f1">↓ <b>Download after payment</b></div>
              <div className="float f2">✓ <b>One-time payment</b></div>
            </div>
          </div>
        </section>
        <div className="trust"><div className="wrap four">
          <div><b>01 / ODOP discoveries</b><small>District-led product opportunities</small></div>
          <div><b>02 / GI knowledge</b><small>Protected regional products</small></div>
          <div><b>03 / Direct download</b><small>Access the PDF after payment</small></div>
          <div><b>04 / No customer account</b><small>Buy without signing up</small></div>
        </div></div>
        <section id="products" className="wrap section">
          <div className="eyebrow">THE INDIA ADVANTAGE</div><h2>Local heritage. Global demand.</h2>
          <p className="intro">Explore Indian product opportunities across regionally distinctive, protected, traditional and high-potential categories. Market demand and export rules vary by product and destination.</p>
          <ProductCards />
        </section>
        <section className="market"><div className="wrap market-grid">
          <div><div className="eyebrow light">FROM REGION TO THE WORLD</div><h2>Indian origin.<br /><em>International possibility.</em></h2><p>Understand the story, origin and export potential of Indian products—then research buyers, destination requirements and commercial viability.</p></div>
          <div className="destinations"><div className="india">INDIA</div><div>North America</div><div>Europe</div><div>Middle East</div><div>Africa</div><div>Asia Pacific</div></div>
        </div></section>
        <section id="inside" className="wrap section">
          <div className="eyebrow">INSIDE THE DIGITAL GUIDE</div><h2>A practical map to Indian export opportunities.</h2>
          <p className="intro">Discover how to identify products, understand origin-linked categories and evaluate the complete export journey—from research to buyer conversations.</p>
          <div className="chapters">{chapters.map((chapter, index) => <article key={chapter}><small>{String(index + 1).padStart(2, '0')}</small><h3>{chapter}</h3></article>)}</div>
          <div className="center"><button onClick={openCheckout}>Get the complete guide — ₹49 →</button></div>
        </section>
        <section className="sample section"><div className="wrap split">
          <div><div className="eyebrow">PREVIEW BEFORE BUYING</div><h2>Know what you're getting.</h2><p>Use this guide to explore promising Indian product categories and continue with careful, source-based market research.</p><div id="previewImages" className="preview-images" /></div>
          <div className="panel"><h3>Who is this for?</h3><p>Manufacturers, artisans, farmers, traders, entrepreneurs and students looking to understand ODOP, GI, craft and agricultural product opportunities beyond India.</p><hr /><h3>Our purpose</h3><p>Bring India's regional product wealth into one approachable guide. ExportGuide is an independent research resource, not an export agency or a guarantee of sales or income.</p></div>
        </div></section>
        <section className="wrap section" id="resources">
          <div className="eyebrow">VERIFY FROM THE SOURCE</div><h2>Research India's product ecosystem.</h2>
          <p className="intro">Continue from the guide using official and recognised resources covering districts, origin-linked products, foreign trade and agricultural exports.</p>
          <div className="resources">{resources.map(([name, description, href]) => <a key={name} href={href} target="_blank" rel="noopener noreferrer">{name}<small>{description}</small></a>)}</div>
        </section>
        <section className="sample section" id="privacy"><div className="wrap split">
          <div><div className="eyebrow">BUILT FOR YOUR PRIVACY</div><h2>Simple purchase. Direct download.</h2><p>No ExportGuide account or email form. After Razorpay confirms your payment, download the guide straight to your device.</p></div>
          <div className="panel"><h3>No customer database</h3><p>ExportGuide does not create customer accounts or store names, email addresses, or payment details. Razorpay processes payment information under its own privacy terms.</p><hr /><h3>Secure download</h3><p>Your PDF link is temporary and only issued after the payment is verified.</p></div>
        </div></section>
        <section className="wrap section"><div className="eyebrow">SIMPLE AND TRANSPARENT</div><h2>Three steps to your guide.</h2>
          <div className="three steps"><article><strong>01</strong><h3>Open secure checkout</h3><p>Pay once through Razorpay.</p></article><article><strong>02</strong><h3>Payment is verified</h3><p>We confirm the payment with Razorpay.</p></article><article><strong>03</strong><h3>Download your PDF</h3><p>Save the guide directly to your device.</p></article></div>
        </section>
        <section className="offer"><div className="wrap split">
          <div><div className="eyebrow light">DISCOVER BEFORE YOU EXPORT</div><h2>India's products are extraordinary. Find their market.</h2><p>Use a focused guide to explore origin, category, positioning and export potential.</p></div>
          <div className="price-card"><div className="eyebrow">DIGITAL PDF / ONE-TIME PAYMENT</div><h3>The Indian Product Export Guide</h3><strong className="bigprice">₹49</strong><hr /><div className="total"><span>Total payable</span><b>₹49.00</b></div><button onClick={openCheckout}>Get the guide →</button><small>Razorpay hosted checkout · UPI / cards where available</small></div>
        </div></section>
        <section id="faq" className="wrap section"><div className="eyebrow">HAVE QUESTIONS?</div><h2>Frequently asked questions.</h2>
          <div className="faq">
            <details open><summary>Is this a subscription?</summary><p>No. It is a one-time ₹49 digital purchase.</p></details>
            <details><summary>How will I receive my PDF?</summary><p>After Razorpay confirms payment, a temporary download button appears. Save the PDF directly to your device.</p></details>
            <details><summary>Does ExportGuide store my personal information?</summary><p>ExportGuide does not ask for your name or email, create an account, or store customer or payment details. Razorpay processes the payment.</p></details>
            <details><summary>Is ExportGuide government approved?</summary><p>No. This is an independent educational resource.</p></details>
            <details><summary>Does it guarantee export orders or income?</summary><p>No. Results depend on product, market, regulations and execution.</p></details>
            <details><summary>Can I request a refund?</summary><p>See our refund and delivery policy below.</p></details>
          </div>
        </section>
      </main>
      <footer><div className="wrap"><Logo /><p>Discover local excellence. Explore global markets.</p>
        {config.business && <p>{config.business}</p>}{config.address && <p>{config.address}</p>}
        {config.support && <p>Support: <a href={`mailto:${config.support}`}>{config.support}</a></p>}
        <div className="footlinks"><a href="/policies.html#privacy">Privacy</a><a href="/policies.html#terms">Terms</a><a href="/policies.html#refund">Refund & delivery</a></div>
        <small>Independent educational resource. Not affiliated with ODOP, GI Registry or any government agency.</small>
      </div></footer>
      <CheckoutDialog
        config={config}
        shouldOpen={checkoutOpen}
        onOpen={openCheckout}
        onOpened={() => setCheckoutOpen(false)}
      />
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
