document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll('a[href="/auth/google"]').forEach(link => {
    link.addEventListener("click", async event => {
      event.preventDefault();
      const message = document.getElementById("loginMessage") || document.getElementById("signupMessage");
      if (message) message.textContent = "Checking the Study Space server…";
      try {
        const response = await fetch("/api/health", { credentials: "same-origin" });
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error('The Express API is not running here. Start it with "npm start" and open the server URL instead of VS Code Live Server.');
        }
        const health = await response.json();
        if (!response.ok) throw new Error(health.error || "The database is not ready yet. Check the server setup.");
        window.location.href = link.href;
      } catch (error) {
        if (message) message.textContent = error instanceof TypeError
          ? `Cannot reach Study Space at ${location.origin}. Start the server with "npm start" and open its forwarded URL.`
          : error.message;
      }
    });
  });

  if (new URLSearchParams(location.search).get("error") === "google-not-configured") {
    const message = document.getElementById("loginMessage");
    if (message) message.textContent = "Google sign-in is not configured. Add the Google OAuth credentials and callback URL to the server environment.";
  }

  const signupForm = document.getElementById("signupForm");
  signupForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("signupMessage");
    const submit = signupForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    message.textContent = "Creating your account…";
    try {
      const result = await api("/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("signupName").value.trim(),
          email: document.getElementById("signupEmail").value.trim(),
          password: document.getElementById("signupPassword").value,
        }),
      });
      location.href = "dashboard.html";
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
    }
  });

  const loginForm = document.getElementById("loginForm");
  loginForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("loginMessage");
    const submit = loginForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    message.textContent = "Signing in…";
    try {
      const result = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("loginEmail").value.trim(),
          password: document.getElementById("loginPassword").value,
        }),
      });
      location.href = "dashboard.html";
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
    }
  });

  const verifyForm = document.getElementById("verifyForm");
  verifyForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("verifyMessage");
    try {
      await api("/auth/verify", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("verifyEmail").value.trim(),
          code: document.getElementById("verifyCode").value.trim(),
        }),
      });
      location.href = "dashboard.html";
    } catch (error) {
      message.textContent = error.message;
    }
  });

  document.getElementById("resendCode")?.addEventListener("click", async () => {
    const message = document.getElementById("verifyMessage");
    try {
      const result = await api("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email: document.getElementById("verifyEmail").value.trim() }),
      });
      message.textContent = result.message;
    } catch (error) {
      message.textContent = error.message;
    }
  });

  const forgotForm = document.getElementById("forgotForm");
  forgotForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("forgotMessage");
    try {
      await api("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: document.getElementById("forgotEmail").value.trim() }),
      });
      location.href = `reset-password.html?email=${encodeURIComponent(document.getElementById("forgotEmail").value.trim())}`;
    } catch (error) {
      message.textContent = error.message;
    }
  });

  const resetForm = document.getElementById("resetForm");
  resetForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("resetMessage");
    try {
      await api("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("resetEmail").value.trim(),
          code: document.getElementById("resetCode").value.trim(),
          password: document.getElementById("resetPassword").value,
        }),
      });
      message.textContent = "Password updated. Redirecting to sign in…";
      setTimeout(() => location.href = "login.html", 1200);
    } catch (error) {
      message.textContent = error.message;
    }
  });

  const emailField = document.getElementById("verifyEmail") || document.getElementById("resetEmail");
  if (emailField) emailField.value = new URLSearchParams(location.search).get("email") || "";
});
