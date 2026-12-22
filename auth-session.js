// The HttpOnly cookie is the only credential. Browser storage is a display cache.
const StroiSession = (() => {
  const key = "stroihub_user";
  // The old role-wide caches could show another user's contact details on shared computers.
  localStorage.removeItem("stroihub_client_dashboard_profile");
  localStorage.removeItem("stroihub_professional_dashboard_profile");
  for (const storage of [localStorage, sessionStorage]) {
    if (storage.getItem("stroihub_token")) {
      storage.removeItem("stroihub_token");
      storage.removeItem(key);
    }
  }

  function clear() {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }

  function save(user, remember) {
    clear();
    const storage = remember && !user.isDemoSession && user.role !== "admin" ? localStorage : sessionStorage;
    storage.setItem(key, JSON.stringify(user));
  }

  function user() {
    try { return JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key)); }
    catch { clear(); return null; }
  }

  if (user()?.isDemoSession) {
    document.addEventListener("DOMContentLoaded", () => {
      const label = document.querySelector(".header-user-copy small");
      if (label) {
        label.hidden = false;
        label.textContent = "Временен профил";
        label.title = "Промените се пазят само в тази сесия.";
      }
    });
  }
  const activeId = user()?.id;
  if (activeId && !/\/(login|[^/]*signup|forgot-password|reset-password)\.html$/.test(location.pathname)) {
    async function checkSession() {
      try {
        const response = await request("/api/account/session", {headers:{"X-Background":"1"}});
        if (response.status !== 401) return;
        if (document.body?.dataset.dashboard) location.replace("login.html");
        else location.reload();
      } catch {
        // A temporary connection failure does not invalidate the session.
      }
    }
    window.addEventListener("pageshow", checkSession);
    window.setInterval(checkSession, 60000);
  }
  async function request(url, options = {}) {
    const target = new URL(url, location.href);
    if (target.origin !== location.origin || !target.pathname.startsWith("/api/")) throw new Error("Невалиден адрес.");
    const headers = new Headers(options.headers);
    headers.set("X-StroiHub", "1");
    if (activeId && !target.pathname.startsWith("/api/auth/")) headers.set("X-Profile-Id", activeId);
    const response = await fetch(target, {...options, headers, credentials:"same-origin", redirect:"error"});
    if (response.status === 401 && !target.pathname.startsWith("/api/auth/") && user()?.id === activeId) clear();
    return response;
  }

  async function waitForLogin(form, response) {
    const seconds = Number(response.headers.get("Retry-After"));
    const submit = form.querySelector('button[type="submit"]');
    const status = form.querySelector(".auth-page-status, .auth-message");
    const timer = document.createElement("span");
    timer.setAttribute("aria-hidden", "true");
    submit.append(timer);
    submit.disabled = true;
    status.classList.remove("error");
    status.textContent = "Провери данните за вход. Паузата е " + seconds + " сек.";
    const until = Date.now() + seconds * 1000;
    await new Promise(resolve => {
      function finish(event) {
        clearInterval(interval);
        form.elements.email.removeEventListener("input", finish);
        form.removeEventListener("reset", finish);
        timer.remove();
        status.textContent = event ? "" : "Можеш да опиташ отново.";
        resolve();
      }
      function tick() {
        const left = Math.ceil((until - Date.now()) / 1000);
        if (left <= 0) return finish();
        timer.textContent = " (" + left + " сек.)";
      }
      const interval = setInterval(tick, 250);
      form.elements.email.addEventListener("input", finish);
      form.addEventListener("reset", finish);
      tick();
    });
  }

  let loading, widget;
  async function showChallenge(form, sitekey) {
    if (!sitekey) return;
    if (!window.turnstile) {
      loading ??= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.onload = resolve;
        script.onerror = () => {
          loading = null;
          reject(new Error("Проверката не се зареди. Опитай отново."));
        };
        document.head.append(script);
      });
      await loading;
    }
    if (widget !== undefined) return window.turnstile.reset(widget);
    const box = document.createElement("div");
    form.querySelector('button[type="submit"]').before(box);
    widget = window.turnstile.render(box, {sitekey, action:"login", size:"flexible"});
  }

  return {clear, save, user, request, showChallenge, waitForLogin};
})();
