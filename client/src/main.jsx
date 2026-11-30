import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../public/style.css';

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

function CheckoutDialog({ config, order, setOrder, shouldOpen, onOpen, onOpened }) {
  const dialogRef = useRef(null);
  const orderFormRef = useRef(null);
  const reviewFormRef = useRef(null);
  const [message, setMessage] = useState('');
  const [paid, setPaid] = useState(false);
  const [reviewSent, setReviewSent] = useState(false);

  const checkStatus = useCallback(async (currentOrder = order) => {
    if (!currentOrder) return false;
    try {
      const status = await api('/api/status', currentOrder);
      if (status.status === 'paid') {
        setPaid(true);
        setMessage(status.delivery === 'sent'
          ? 'Payment confirmed. Your PDF email has been accepted by our mail server. Check your inbox and spam folder.'
          : 'Payment confirmed. Your PDF is being prepared for email delivery. Please keep your payment reference.');
        return status.delivery === 'sent';
      }
      setMessage('Payment confirmation pending. Do not pay again until you check your payment status.');
    } catch {
      setMessage('Unable to retrieve status. Contact support if you paid.');
    }
    return false;
  }, [order]);

  useEffect(() => {
    if (!shouldOpen || !dialogRef.current || dialogRef.current.open) return;
    dialogRef.current.showModal();
    onOpened();
    if (!config.ready && !order) setMessage('Checkout is not configured yet. No payment will be collected.');
  }, [config.ready, onOpened, order, shouldOpen]);

  useEffect(() => {
    if (!order) return undefined;
    checkStatus(order);
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      if (await checkStatus(order) || attempts >= 40) window.clearInterval(timer);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [order, checkStatus]);

  const close = () => dialogRef.current.close();

  async function submitOrder(event) {
    event.preventDefault();
    if (!config.ready) {
      setMessage('Checkout not yet configured. No payment collected.');
      return;
    }
    if (order) {
      await checkStatus(order);
      setMessage((current) => `${current} If you have not paid, reopen the website in a new session to start a new checkout.`);
      return;
    }
    if (typeof window.Razorpay !== 'function') {
      setMessage('Razorpay checkout could not load. Please try again later.');
      return;
    }

    const form = orderFormRef.current;
    const data = Object.fromEntries(new FormData(form));
    data.consent = form.elements.consent.checked;
    const payButton = document.querySelector('#pay');
    payButton.disabled = true;
    try {
      const gatewayOrder = await api('/api/orders', data);
      const currentOrder = { orderId: gatewayOrder.orderId, token: gatewayOrder.token };
      setOrder(currentOrder);
      sessionStorage.setItem('egOrder', JSON.stringify(currentOrder));
      const checkout = new window.Razorpay({
        key: gatewayOrder.key,
        amount: gatewayOrder.amount,
        currency: gatewayOrder.currency,
        order_id: gatewayOrder.orderId,
        name: 'ExportGuide',
        description: 'Indian Product Export Guide PDF',
        prefill: { name: data.name, email: data.email },
        theme: { color: '#247a58' },
        handler: async (response) => {
          if (!dialogRef.current.open) dialogRef.current.showModal();
          setMessage('Verifying payment…');
          try {
            await api('/api/verify', { ...response, token: currentOrder.token });
          } catch {
            setMessage('Awaiting confirmation from Razorpay. Do not pay again.');
          }
          await checkStatus(currentOrder);
        },
        modal: {
          ondismiss: () => {
            if (!dialogRef.current.open) dialogRef.current.showModal();
            setMessage('Checkout closed. Check payment status before trying again.');
            checkStatus(currentOrder);
          },
        },
      });
      close();
      checkout.open();
    } catch (error) {
      setMessage(error.message);
    } finally {
      payButton.disabled = false;
    }
  }

  async function submitReview(event) {
    event.preventDefault();
    try {
      const form = reviewFormRef.current;
      await api('/api/reviews', {
        ...Object.fromEntries(new FormData(form)),
        ...order,
        consent: form.elements.consent.checked,
      });
      setReviewSent(true);
      setMessage('Thank you. Your verified purchaser review has been published.');
    } catch (error) {
      setMessage(error.message);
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
        <h2>Get your ExportGuide.</h2>
        <div className="total"><b>Digital PDF</b><strong>₹49</strong></div>
        <form id="orderForm" ref={orderFormRef} hidden={paid} onSubmit={submitOrder}>
          <label>Full name<input name="name" required maxLength="100" autoComplete="name" /></label>
          <label>Email address<input name="email" type="email" required maxLength="254" autoComplete="email" /></label>
          <small>Double-check your email. This is where the PDF will be sent.</small>
          <label className="consent">
            <input name="consent" type="checkbox" required />
            <span>I accept the <a href="/policies.html" target="_blank" rel="noreferrer">purchase, privacy and refund policies</a>.</span>
          </label>
          <button type="submit" id="pay">Pay ₹49 via Razorpay</button>
        </form>
        <p id="message" role="status">{message}</p>
        {paid && !reviewSent && (
          <form id="reviewForm" ref={reviewFormRef} onSubmit={submitReview}>
            <h3>Share your experience</h3>
            <label>Public display name<input name="name" required maxLength="70" /></label>
            <label>City (optional)<input name="city" maxLength="80" /></label>
            <label>Rating<select name="rating">{[5, 4, 3, 2, 1].map((rating) => <option key={rating}>{rating}</option>)}</select></label>
            <label>Review<textarea name="text" required minLength="10" maxLength="1200" /></label>
            <label className="consent"><input name="consent" type="checkbox" required /> I agree to publish my review and display details.</label>
            <button type="submit">Submit review</button>
          </form>
        )}
      </dialog>
    </>
  );
}

function App() {
  const [config, setConfig] = useState({});
  const [launchNote, setLaunchNote] = useState('');
  const [reviews, setReviews] = useState([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [order, setOrder] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('egOrder') || 'null');
    } catch {
      return null;
    }
  });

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
    api('/api/reviews')
      .then((result) => { if (active) setReviews(result); })
      .catch(() => { if (active) setReviews([]); });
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
              <div className="float f1">✉ <b>Delivered to your inbox</b></div>
              <div className="float f2">✓ <b>One-time payment</b></div>
            </div>
          </div>
        </section>
        <div className="trust"><div className="wrap four">
          <div><b>01 / ODOP discoveries</b><small>District-led product opportunities</small></div>
          <div><b>02 / GI knowledge</b><small>Protected regional products</small></div>
          <div><b>03 / Digital delivery</b><small>Guide sent securely by email</small></div>
          <div><b>04 / Research resources</b><small>Official links and verification</small></div>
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
        <section id="reviews" className="sample section"><div className="wrap">
          <div className="eyebrow">REAL READER EXPERIENCES</div><h2>Feedback you can trust.</h2>
          <p className="intro">{reviews.length
            ? `${(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length).toFixed(1)} / 5 from ${reviews.length} published verified purchaser reviews`
            : 'Verified purchaser reviews will appear here as readers share their feedback.'}</p>
          {reviews.length
            ? <div className="reviews">{reviews.map((review, index) => <article key={`${review.name}-${index}`}><div className="stars">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</div><p>{review.text}</p><b>{review.name}{review.city ? ` · ${review.city}` : ''}</b><div className="verified">Verified purchaser</div></article>)}</div>
            : <div className="panel">No reviews have been published yet. Purchased the guide? You can submit feedback from your order confirmation.</div>}
        </div></section>
        <section className="wrap section"><div className="eyebrow">SIMPLE AND TRANSPARENT</div><h2>Three steps to your inbox.</h2>
          <div className="three steps"><article><strong>01</strong><h3>Enter your email</h3><p>Tell us where to send your guide.</p></article><article><strong>02</strong><h3>Pay ₹49</h3><p>Complete payment on Razorpay.</p></article><article><strong>03</strong><h3>Receive your PDF</h3><p>After confirmed payment, we email the guide.</p></article></div>
        </section>
        <section className="offer"><div className="wrap split">
          <div><div className="eyebrow light">DISCOVER BEFORE YOU EXPORT</div><h2>India's products are extraordinary. Find their market.</h2><p>Use a focused guide to explore origin, category, positioning and export potential.</p></div>
          <div className="price-card"><div className="eyebrow">DIGITAL PDF / ONE-TIME PAYMENT</div><h3>The Indian Product Export Guide</h3><strong className="bigprice">₹49</strong><hr /><div className="total"><span>Total payable</span><b>₹49.00</b></div><button onClick={openCheckout}>Get the guide →</button><small>Razorpay hosted checkout · UPI / cards where available</small></div>
        </div></section>
        <section id="faq" className="wrap section"><div className="eyebrow">HAVE QUESTIONS?</div><h2>Frequently asked questions.</h2>
          <div className="faq">
            <details open><summary>Is this a subscription?</summary><p>No. It is a one-time ₹49 digital purchase.</p></details>
            <details><summary>How will I receive my PDF?</summary><p>We send it to your email after Razorpay confirms the captured payment.</p></details>
            <details><summary>What if the email is missing?</summary><p>Check spam and promotions. Contact the support address below with your payment reference if needed.</p></details>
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
        order={order}
        setOrder={setOrder}
        shouldOpen={checkoutOpen}
        onOpen={openCheckout}
        onOpened={() => setCheckoutOpen(false)}
      />
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
