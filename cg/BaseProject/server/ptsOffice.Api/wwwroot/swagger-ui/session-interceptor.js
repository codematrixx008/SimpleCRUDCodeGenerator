/* Documentation-only helper. No token/cookie persistence and no write replay. */
(function () {
  "use strict";
  const script = document.currentScript;
  const base = new URL("../", script.src);
  const api = new URL("api/", base);
  if (api.origin !== location.origin || !api.pathname.endsWith("/")) throw new Error("Invalid documentation API root.");
  window.ptsDocumentationIntercept = async function (request) {
    const target = new URL(request.url, location.href);
    if (target.origin !== api.origin || !target.pathname.startsWith(api.pathname)) {
      // A caller-selected external server never receives browser credentials or CSRF.
      request.credentials = "omit";
      if (request.headers) for (const key of Object.keys(request.headers))
        if (/^(authorization|cookie|x-csrf-token)$/i.test(key)) delete request.headers[key];
      return request;
    }
    request.credentials = "same-origin";
    if (!["GET", "HEAD", "OPTIONS"].includes((request.method || "GET").toUpperCase())) {
      const response = await fetch(new URL("auth/antiforgery", api), { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("Request verification failed.");
      const { token } = await response.json();
      if (typeof token !== "string" || !token) throw new Error("Missing request verification token.");
      request.headers = request.headers || {};
      request.headers["X-CSRF-Token"] = token;
    }
    return request;
  };
})();
