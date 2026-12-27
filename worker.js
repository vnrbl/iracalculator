/**
 * IRACALCULATOR — Edge Canonical Redirect & Security Header Worker
 * Enforces single-hop 301 redirects:
 * - http://iracalculator.online/*      -> https://iracalculator.online/*
 * - http://www.iracalculator.online/*  -> https://iracalculator.online/*
 * - https://www.iracalculator.online/* -> https://iracalculator.online/*
 *
 * Streams static asset responses directly from env.ASSETS without buffering
 * and explicitly applies all production security & cache headers matching public/_headers.
 */

const APEX_HOST = 'iracalculator.online';
const WWW_HOST = 'www.iracalculator.online';

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(), payment=(), usb=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self' mailto:"
};

const DAILY_CACHE_PATHS = new Set([
  '/theme-init.js',
  '/favicon.svg',
  '/robots.txt',
  '/llms.txt',
  '/sitemap.xml',
  '/ads.txt'
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';

    let needsRedirect = false;
    if (!isLocal && url.protocol === 'http:') {
      url.protocol = 'https:';
      needsRedirect = true;
    }
    if (url.hostname === WWW_HOST) {
      url.hostname = APEX_HOST;
      if (!isLocal) url.protocol = 'https:';
      needsRedirect = true;
    }

    if (needsRedirect) {
      return new Response(null, {
        status: 301,
        headers: {
          Location: url.toString(),
          'Strict-Transport-Security': SECURITY_HEADERS['Strict-Transport-Security'],
          'Cache-Control': 'public, max-age=31536000'
        }
      });
    }

    const assetRes = await env.ASSETS.fetch(request);
    const headers = new Headers(assetRes.headers);

    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      if (isLocal && key === 'Strict-Transport-Security') continue;
      headers.set(key, value);
    }

    if (assetRes.status === 200) {
      if (url.pathname.startsWith('/assets/')) {
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (DAILY_CACHE_PATHS.has(url.pathname)) {
        headers.set('Cache-Control', 'public, max-age=86400');
      }
    }

    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers
    });
  }
};
