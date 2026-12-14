"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { getGoogleRedirectUri } = require("../oauth");

function request(headers) {
  return { get: name => headers[name.toLowerCase()] || "" };
}

test("uses Codespaces referrer host ahead of an internal proxy host", () => {
  const uri = getGoogleRedirectUri(request({
    referer: "https://solid-train-74wrwpq6776fpwg4.github.dev/login.html",
    "x-forwarded-host": "localhost:3000",
    host: "localhost:3000",
  }), {
    GOOGLE_OAUTH_REDIRECT_URI: "http://localhost:3000/auth/google/callback",
  });

  assert.equal(uri, "https://solid-train-74wrwpq6776fpwg4.github.dev/auth/google/callback");
});

test("uses the current localhost URL when local development is active", () => {
  const uri = getGoogleRedirectUri(request({
    host: "localhost:3000",
  }), {
    GOOGLE_OAUTH_REDIRECT_URI: "https://solid-train-74wrwpq6776fpwg4.github.dev/auth/google/callback",
  });

  assert.equal(uri, "http://localhost:3000/auth/google/callback");
});

test("uses a configured callback URL for a custom production host", () => {
  const uri = getGoogleRedirectUri(request({ host: "internal-container:3000" }), {
    GOOGLE_OAUTH_REDIRECT_URI: "https://study.example.com/auth/google/callback",
  });

  assert.equal(uri, "https://study.example.com/auth/google/callback");
});

test("uses the Render production callback URL", () => {
  const uri = getGoogleRedirectUri(request({
    host: "ib-pp-studysite.onrender.com",
  }), {});

  assert.equal(uri, "https://ib-pp-studysite.onrender.com/auth/google/callback");
});

test("uses the NOOBSTUDIEZ production callback URL", () => {
  const uri = getGoogleRedirectUri(request({
    host: "NOOBSTUDIEZ.2BD.NET",
  }), {});

  assert.equal(uri, "https://noobstudiez.2bd.net/auth/google/callback");
});

test("rejects a configured callback with the wrong path", () => {
  assert.throws(
    () => getGoogleRedirectUri(request({ host: "internal-container:3000" }), {
      GOOGLE_OAUTH_REDIRECT_URI: "https://study.example.com/auth/callback",
    }),
    /must end with \/auth\/google\/callback/
  );
});
