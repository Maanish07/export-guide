import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../public/style.css';
import './success.css';

function getEntitlement() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
  let entitlement = token ? { token } : null;
  if (!entitlement) {
    try {
      entitlement = JSON.parse(sessionStorage.getItem('egDownload') || 'null');
    } catch {
      entitlement = null;
    }
  }

  if (window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }

  return typeof entitlement?.token === 'string' && entitlement.token.length < 2048
    ? entitlement
    : null;
}

async function api(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({ error: 'Request failed.' }));
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

function DeliveryPage() {
  const [entitlement] = useState(getEntitlement);
  const [guideUrl, setGuideUrl] = useState('');
  const [status, setStatus] = useState(entitlement ? 'loading' : 'missing');
  const [message, setMessage] = useState(entitlement ? 'Checking your payment…' : 'No verified purchase was found in this browser session.');
  const [support, setSupport] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/config')
      .then((response) => response.json())
      .then((config) => {
        if (active) setSupport(config.support || '');
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!entitlement) return undefined;
    if (
      Number.isInteger(entitlement.expiresAt)
      && entitlement.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      setStatus('error');
      setMessage('This delivery link has expired. If you already paid, please contact support.');
      return undefined;
    }

    let active = true;
    api('/api/guide-link', { token: entitlement.token })
      .then(({ url }) => {
        const parsed = new URL(url);
        if (
          parsed.protocol !== 'https:'
          || !['drive.google.com', 'docs.google.com'].includes(parsed.hostname)
        ) throw new Error('The Google Drive link is not configured correctly. Please contact support.');
        if (!active) return;
        setGuideUrl(parsed.href);
        setStatus('ready');
        setMessage('Your payment is confirmed. Your PDF is ready.');
      })
      .catch((error) => {
        if (active) {
          setStatus('error');
          setMessage(error.message);
        }
      });
    return () => { active = false; };
  }, [entitlement]);

  return (
    <div className="delivery-page">
      <header className="delivery-header">
        <a className="logo" href="/"><span className="logo-mark">EG</span>export<span>guide.</span></a>
        <span>INDIA TO THE WORLD</span>
      </header>
      <main className="delivery-main">
        <section className="delivery-card" aria-live="polite">
          <div className={`delivery-mark${guideUrl ? ' is-ready' : ''}`} aria-hidden="true">
            {guideUrl ? '✓' : 'EG'}
          </div>
          <div className="eyebrow">YOUR DIGITAL GUIDE</div>
          <h1>{status === 'ready' ? 'Your guide is ready.' : status === 'loading' ? 'Verifying your payment…' : status === 'missing' ? 'We couldn’t find your purchase.' : 'Your guide link needs attention.'}</h1>
          <p className="delivery-message" role="status">{message}</p>
          {guideUrl && (
            <>
              <a className="drive-button" href={guideUrl} target="_blank" rel="noopener noreferrer">
                Open your PDF on Google Drive <span aria-hidden="true">↗</span>
              </a>
              <p className="delivery-hint">On Google Drive, use the download icon to save the PDF to your device.</p>
              <p className="delivery-expiry">This delivery page is available for 30 minutes. Please save your guide now.</p>
            </>
          )}
          {!guideUrl && support && status !== 'loading' && (
            <a className="support-link" href={`mailto:${support}`}>Contact support</a>
          )}
          {!guideUrl && <a className="home-link" href="/">Return to ExportGuide</a>}
          <p className="drive-notice">Your payment is verified before this page reveals the link. Google Drive links may be shared by anyone who receives them.</p>
        </section>
      </main>
      <footer className="delivery-footer">
        <a href="/policies.html">Purchase, privacy and refund policies</a>
        <span>Razorpay processes your payment.</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<DeliveryPage />);
