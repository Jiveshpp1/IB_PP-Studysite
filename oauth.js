"use strict";

const CALLBACK_PATH = "/auth/google/callback";
const RENDER_HOST = "ib-pp-studysite.onrender.com";
const NOOBSTUDIEZ_HOST = "noobstudiez.2bd.net";

function isTrustedHost(host) {
  const match = String(host).match(/^([a-z0-9.-]+)(?::(\d+))?$/i);
  if (!match) return false;
  const hostname = match[1].toLowerCase();
  return hostname === RENDER_HOST ||
    hostname === NOOBSTUDIEZ_HOST ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname.endsWith(".github.dev");
}

function getRequestHosts(req) {
  const hosts = [];
  const referer = req.get("referer");
  if (referer) {
    try {
      const url = new URL(referer);
      if (["http:", "https:"].includes(url.protocol)) hosts.push(url.host);
    } catch {
      // Ignore malformed referrer headers and continue with proxy/host headers.
    }
  }
  const forwardedHost = String(req.get("x-forwarded-host") || "").split(",")[0].trim();
  if (forwardedHost) hosts.push(forwardedHost);
  const requestHost = String(req.get("host") || "").trim();
  if (requestHost) hosts.push(requestHost);
  return [...new Set(hosts)];
}

function getGoogleRedirectUri(req, env = process.env) {
  const configuredUri = env.GOOGLE_OAUTH_REDIRECT_URI;
  for (const host of getRequestHosts(req)) {
    if (!isTrustedHost(host)) continue;
    const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const protocol = isLocalHost ? "http:" : "https:";
    const currentUri = new URL(CALLBACK_PATH, `${protocol}//${host}`).toString();
    if (!configuredUri) return currentUri;
    try {
      const configured = new URL(configuredUri);
      const isAllowedProtocol = configured.protocol === "https:" ||
        (isLocalHost && configured.protocol === "http:");
      if (isAllowedProtocol &&
          configured.pathname === CALLBACK_PATH &&
          configured.host.toLowerCase() === host.toLowerCase()) {
        return configured.toString();
      }
    } catch {
      // A stale or invalid configured URL must not override a trusted active host.
    }
    return currentUri;
  }

  if (configuredUri) {
    const configured = new URL(configuredUri);
    if (configured.pathname !== CALLBACK_PATH || !["https:", "http:"].includes(configured.protocol)) {
      throw new Error("GOOGLE_OAUTH_REDIRECT_URI must end with /auth/google/callback.");
    }
    return configured.toString();
  }
  return `http://localhost:${Number(env.PORT || 3000)}${CALLBACK_PATH}`;
}

module.exports = { CALLBACK_PATH, getGoogleRedirectUri };
