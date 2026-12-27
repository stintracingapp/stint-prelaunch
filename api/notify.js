// POST /api/notify — adds a launch sign-up to the Stint Klaviyo account.
// Body: { email, firstName?, apps: ["setup" | "pit"], source, website (honeypot) }
// The private key lives only in Vercel's environment (KLAVIYO_PRIVATE_KEY);
// nothing key-like is sent to the browser.

const KLAVIYO = 'https://a.klaviyo.com/api';
const REVISION = '2026-10-15';

// List IDs aren't secret; env vars can override them without a code change.
const LISTS = {
  setup: process.env.KLAVIYO_LIST_SETUP || 'THfLkA', // "Setup Launch"
  pit: process.env.KLAVIYO_LIST_PIT || 'TCCvZc', // "Pit Strategy Launch"
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function klaviyo(path, body) {
  return fetch(KLAVIYO + path, {
    method: 'POST',
    headers: {
      Authorization: 'Klaviyo-API-Key ' + process.env.KLAVIYO_PRIVATE_KEY,
      accept: 'application/vnd.api+json',
      'content-type': 'application/vnd.api+json',
      revision: REVISION,
    },
    body: JSON.stringify(body),
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body || {};

  // Bots fill the hidden field; pretend it worked and do nothing.
  if (body.website) return res.status(200).json({ ok: true });

  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  const firstName = String(body.firstName || '').trim().slice(0, 80);
  const source = String(body.source || 'website').slice(0, 40);
  const apps = Array.isArray(body.apps) ? [...new Set(body.apps)].filter((a) => a in LISTS) : [];

  if (!EMAIL.test(email)) return res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
  if (!apps.length) return res.status(400).json({ ok: false, error: 'Pick at least one app.' });
  if (!process.env.KLAVIYO_PRIVATE_KEY) {
    console.error('notify: KLAVIYO_PRIVATE_KEY is not set');
    return res.status(500).json({ ok: false, error: 'Sign-up is not available right now. Please try again later.' });
  }

  try {
    // 1. Create or update the profile so the first name and source are kept.
    const profile = await klaviyo('/profile-import', {
      data: {
        type: 'profile',
        attributes: {
          email,
          ...(firstName ? { first_name: firstName } : {}),
          properties: { stint_signup_source: source, stint_signup_apps: apps.join(',') },
        },
      },
    });
    if (!profile.ok) throw new Error('profile-import ' + profile.status + ' ' + (await profile.text()).slice(0, 300));

    // 2. Subscribe to each chosen launch list (the lists use double opt-in).
    for (const app of apps) {
      const sub = await klaviyo('/profile-subscription-bulk-create-jobs', {
        data: {
          type: 'profile-subscription-bulk-create-job',
          attributes: {
            custom_source: 'stintracing.app ' + source,
            profiles: {
              data: [{
                type: 'profile',
                attributes: { email, subscriptions: { email: { marketing: { consent: 'SUBSCRIBED' } } } },
              }],
            },
          },
          relationships: { list: { data: { type: 'list', id: LISTS[app] } } },
        },
      });
      if (!sub.ok) throw new Error('subscribe ' + app + ' ' + sub.status + ' ' + (await sub.text()).slice(0, 300));
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('notify:', err.message);
    return res.status(502).json({ ok: false, error: 'Something went wrong. Please try again in a minute.' });
  }
};
