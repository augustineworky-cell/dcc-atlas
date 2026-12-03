/* DCC Atles: one sign-in (Staffly Employee ID + password), every company app. */
(function () {
  "use strict";
  var CFG = window.ATLAS_CONFIG;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = "atlas.session";
  var db = {
    rpc: async function (fn, args) {
      try {
        var res = await fetch(CFG.stafflyUrl + "/rest/v1/rpc/" + fn, { method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.stafflyKey, Authorization: "Bearer " + CFG.stafflyKey }, body: JSON.stringify(args) });
        if (!res.ok) return { error: { status: res.status }, data: null };
        return { data: await res.json(), error: null };
      } catch (e) { return { error: e, data: null }; }
    }
  };
  var S = null; // session
  var deferredInstall = null;
  var sheetCat = "All";

  var ICONS = {
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    stock: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    cart: '<path d="M3 4h2l2.2 11h10.6L20 7H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
    wallet: '<path d="M3 7a2 2 0 012-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="16.5" cy="13.5" r="1.2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    map: '<path d="M9 4L3 6.5v13L9 17l6 3 6-2.5v-13L15 7z"/><path d="M9 4v13M15 7v13"/>',
    sheet: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9h18M3 15h18M9 9v12"/>'
  };
  function icon(name, color, size) {
    return '<svg width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function initials(n) { var p = String(n || "?").trim().split(/\s+/); return ((p[0] || "?")[0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase(); }
  function toast(m) { var t = $("toast"); t.textContent = m; t.classList.remove("hidden"); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add("hidden"); }, 3200); }
  function appById(id) { return CFG.apps.filter(function (a) { return a.id === id; })[0]; }
  function originOf(u) { try { return new URL(u, location.href).origin; } catch (e) { return null; } }
  function isGuestUser() { return !!(S && (S.guest || (CFG.guest && String(S.employee_id || "").toUpperCase() === String(CFG.guest.id || "").toUpperCase()))); }

  /* ---------- session ---------- */
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function clear() { try { localStorage.removeItem(KEY); } catch (e) {} }

  /* guest ID: checked here against a scrambled copy of the password, no server account is touched */
  async function guestSignIn(pw) {
    var g = CFG.guest;
    if (g.until && new Date() > new Date(g.until)) throw new Error("Guest access has ended.");
    var enc = new TextEncoder();
    var key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
    var bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(g.id.toLowerCase() + ":" + g.salt), iterations: g.iter }, key, 256);
    var hex = Array.prototype.map.call(new Uint8Array(bits), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    if (hex !== g.hash) throw new Error("Employee ID or password is wrong.");
    return { guest: true, token: null, expires_at: new Date(Date.now() + 12 * 3600 * 1000).toISOString(), employee_id: g.id, employee_name: g.name || "Guest", role: "guest" };
  }
  function isGuestId(eid) { return !!(CFG.guest && String(eid).toLowerCase() === CFG.guest.id.toLowerCase()); }
  async function signIn(eid, pw) {
    if (isGuestId(eid)) return guestSignIn(pw);
    var r = await db.rpc("app_login", { p_employee_id: eid, p_password: pw });
    if (r.error) throw new Error("Cannot reach the server. Check your internet and try again.");
    var d = r.data || {};
    if (d.status === "SUCCESS") return d;
    if (d.status === "LOCKED") throw new Error("Too many wrong tries. Try again in " + (d.retry_after_minutes || 15) + " minutes.");
    if (d.status === "APP_PAUSED") throw new Error(d.message || "Sign-in is paused right now. Please try later.");
    throw new Error("Employee ID or password is wrong.");
  }
  async function validate(s) {
    if (s && s.guest) {
      if (!CFG.guest || (s.expires_at && new Date(s.expires_at) < new Date()) || (CFG.guest.until && new Date() > new Date(CFG.guest.until))) return null;
      return s;
    }
    if (!s || !s.token) return null;
    if (s.expires_at && new Date(s.expires_at) < new Date()) return null;
    try {
      var r = await db.rpc("app_whoami", { p_token: s.token });
      if (r.error) return s; // offline: keep for now
      var d = r.data || {};
      if (d.status !== "SUCCESS") return null;
      s.employee_id = d.employee_id; s.employee_name = d.employee_name; s.role = d.role;
      return s;
    } catch (e) { return s; }
  }
  async function signOut() {
    var t = S && S.token;
    S = null; clear();
    try { if (t) await db.rpc("app_logout", { p_token: t }); } catch (e) {}
    $("frFrame").src = "about:blank";
    location.hash = "";
    route();
  }

  /* ---------- views ---------- */
  function show(which) {
    $("login").classList.toggle("hidden", which !== "login");
    $("app").classList.toggle("hidden", which !== "home");
    $("frameView").classList.toggle("hidden", which !== "frame");
  }

  function renderLoginApps() {
    $("loginApps").innerHTML = CFG.apps.slice(0, 3).map(function (a) {
      var live = a.status === "live";
      return '<div class="sapp ' + (live ? "" : "soon") + '"><i style="background:' + a.tint + '">' + icon(a.icon, a.color) + "</i><div><b>" + esc(a.name) + "</b><small>" + esc(live ? "One login opens this" : "Coming soon") + "</small></div>" + (live ? '<span class="tag">Live</span>' : '<span class="tag g">Soon</span>') + "</div>";
    }).join("");
  }

  function globeHtml() {
    var pins = CFG.apps.slice(0, 5).map(function (a, i) {
      var pos = [["left:6px;top:36px"], ["right:-4px;top:96px"], ["left:30px;top:228px"], ["right:30px;top:280px"], ["left:130px;top:350px"]][i][0];
      var live = a.status === "live";
      return '<a class="pin ' + (live ? "" : "soon") + '" style="' + pos + '" ' + (live ? 'href="#/app/' + a.id + '"' : "") + '><i style="background:' + a.tint + '">' + icon(a.icon, a.color, 18) + "</i><div>" + esc(a.name) + "<small>" + (live ? "Open" : "Coming soon") + "</small></div></a>";
    }).join("");
    return '<div class="globe" aria-hidden="true">' +
      '<svg viewBox="0 0 520 440" fill="none">' +
      '<circle cx="260" cy="220" r="150" fill="#fff" stroke="#e2e2db"/>' +
      '<g class="mer"><ellipse cx="260" cy="220" rx="150" ry="150"/><ellipse cx="260" cy="220" rx="105" ry="150" style="animation-delay:-4s"/><ellipse cx="260" cy="220" rx="60" ry="150" style="animation-delay:-8s"/></g>' +
      '<path d="M110 220h300M130 150h260M130 290h260" stroke="#e8e8e2"/>' +
      '<g class="orb1"><ellipse cx="260" cy="220" rx="215" ry="70" stroke="#d6d6cf" stroke-dasharray="3 6" transform="rotate(-18 260 220)"/><circle cx="475" cy="220" r="5" fill="#a8706a" transform="rotate(-18 260 220)"/></g>' +
      '<g class="orb2"><ellipse cx="260" cy="220" rx="185" ry="48" stroke="#d6d6cf" stroke-dasharray="3 6" transform="rotate(24 260 220)"/><circle cx="75" cy="220" r="4" fill="#3a312d" transform="rotate(24 260 220)"/></g>' +
      '<circle class="pg" cx="300" cy="170" r="6" fill="#a8706a" fill-opacity=".3"/><circle cx="300" cy="170" r="4" fill="#a8706a"/>' +
      '<circle class="pg" cx="215" cy="262" r="6" fill="#3a312d" fill-opacity=".3" style="animation-delay:-1.4s"/><circle cx="215" cy="262" r="4" fill="#3a312d"/>' +
      '<path d="M215 262 Q 250 170 300 170" stroke="#a8706a" stroke-opacity=".55" stroke-width="1.3" stroke-dasharray="4 6" style="animation:flow 4s linear infinite"/>' +
      "</svg>" + pins + "</div>";
  }

  function tile(a, i) {
    var live = a.status === "live";
    var tag = live ? '<span class="chip ok">Live</span>' : '<span class="chip">Coming soon</span>';
    var inner = '<div class="row"><span class="ic" style="background:' + a.tint + '">' + icon(a.icon, a.color) + "</span>" + tag + "</div>" +
      "<div><div class=\"nm\">" + esc(a.name) + '</div><div class="ds">' + esc(a.desc) + "</div></div>" +
      (live ? '<div class="open">Open <span>→</span></div>' : "");
    return live
      ? '<a class="card beam rise" style="--i:' + i + '" href="#/app/' + a.id + '">' + inner + "</a>"
      : '<div class="card soon rise" style="--i:' + i + '">' + inner + "</div>";
  }

  function sheetUrl(url) {
    try {
      var acc = CFG.sheetAccount;
      if (!acc || !url) return url;
      var u = new URL(url);
      u.searchParams.set("authuser", acc);
      return u.toString();
    } catch (e) { return url; }
  }

  function sheetTile(sh, i) {
    var cat = sh.category ? '<span class="chip sc-cat">' + esc(sh.category) + "</span>" : "";
    var inner = '<div class="row"><span class="ic" style="background:' + (sh.tint || "#e4f4ee") + '">' + icon(sh.icon || "sheet", sh.color || "#0f766e", 20) + "</span>" + cat + "</div>" +
      '<div><div class="nm">' + esc(sh.name) + '</div><div class="ds">' + esc(sh.desc) + "</div></div>" +
      '<div class="open sc-open">Open sheet <span>↗</span></div>';
    return '<a class="card scard beam rise" style="--i:' + i + '" href="' + esc(sheetUrl(sh.url)) + '" target="_blank" rel="noopener noreferrer">' + inner + "</a>";
  }

  function filterSheets(q) {
    if (isGuestUser()) return [];
    var all = Array.isArray(CFG.sheets) ? CFG.sheets : [];
    return all.filter(function (sh) {
      return !q || (sh.name + " " + (sh.desc || "") + " " + (sh.category || "")).toLowerCase().indexOf(q) > -1;
    });
  }

  function renderHome(filter) {
    var q = (filter || "").toLowerCase();
    var list = CFG.apps.filter(function (a) { return !q || (a.name + " " + a.desc).toLowerCase().indexOf(q) > -1; });
    var allSheets = isGuestUser() ? [] : (Array.isArray(CFG.sheets) ? CFG.sheets : []);
    var matchedSheets = filterSheets(q);
    var h = new Date().getHours();
    var hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    var first = String(S.employee_name || "").split(" ")[0];
    var live = list.filter(function (a) { return a.status === "live"; });
    var soon = list.filter(function (a) { return a.status !== "live"; });
    var html = '<section class="hero">' + globeHtml() +
      '<div class="eyebrow rise">DCC SUPPLY CHAIN &amp; DISTRIBUTION</div>' +
      '<h1 class="rise" style="--i:1">' + esc(hello) + (first ? ",<br>" + esc(first) + "." : ".") + "</h1>" +
      '<p class="sub rise" style="--i:2">' + (S.guest ? "A look at the DCC systems, all in one place. Open any app to explore it." : "Every company app in one place. You are already signed in, so open any app and start working.") + '</p></section>';
    if (!list.length && !matchedSheets.length) html += '<div class="empty">No app or sheet matches that.</div>';
    if (live.length) html += '<div class="sec"><b>Your apps</b><span class="mut" style="font-size:13px">' + live.length + " available</span></div><div class=\"grid\">" + live.map(tile).join("") + "</div>";

    if (!isGuestUser() && matchedSheets.length) {
      var cats = ["All"];
      allSheets.forEach(function (sh) { if (sh.category && cats.indexOf(sh.category) === -1) cats.push(sh.category); });
      if (cats.indexOf(sheetCat) === -1) sheetCat = "All";
      var visibleSheets = sheetCat === "All" ? matchedSheets : matchedSheets.filter(function (sh) { return sh.category === sheetCat; });
      html += '<div class="sec"><b>Sheets</b><span class="mut" style="font-size:13px">' + visibleSheets.length + " available</span></div>";
      if (cats.length > 2 && allSheets.length > 3) {
        html += '<div class="schips" role="tablist" aria-label="Sheet categories">' + cats.map(function (c) {
          return '<button type="button" class="schip' + (sheetCat === c ? " on" : "") + '" data-scat="' + esc(c) + '">' + esc(c) + "</button>";
        }).join("") + "</div>";
      }
      if (visibleSheets.length) {
        html += '<div class="grid">' + visibleSheets.map(function (sh, i) { return sheetTile(sh, i + live.length); }).join("") + "</div>";
      } else {
        html += '<div class="empty" style="padding:20px 0">No sheets in this category match your search.</div>';
      }
      html += '<div class="snote">Opens in Google Sheets. Use your company Google account.</div>';
    }

    if (soon.length) html += '<div class="sec"><b>On the way</b></div><div class="grid">' + soon.map(function (a, i) { return tile(a, i + live.length + matchedSheets.length); }).join("") + "</div>";
    html += '<div class="panel beam" id="installCard" style="margin-top:46px;' + (deferredInstall ? "" : "display:none") + '"><div style="flex:1;min-width:220px"><b>Install Atles on this device</b><div class="ds">Opens like a normal app, with its own icon. Works on PC and phone.</div></div><button class="btn" id="installBtn" type="button">Install</button></div>';
    html += '<div class="foot"><span>' + (S.guest ? "Guest preview" : "Signed in as " + esc(S.employee_name || "") + " · " + esc(S.employee_id || "")) + "</span></div>";
    $("view").innerHTML = html;
    var ib = $("installBtn");
    if (ib) ib.onclick = doInstall;
    Array.prototype.forEach.call($("view").querySelectorAll("[data-scat]"), function (btn) {
      btn.addEventListener("click", function () {
        sheetCat = btn.getAttribute("data-scat") || "All";
        renderHome($("gs").value);
      });
    });
  }

  function openFrame(id) {
    var a = appById(id);
    if (!a || a.status !== "live") { location.hash = "#/home"; return; }
    if (!a.url) { toast(a.name + " has no web address yet. Add it in config.js."); location.hash = "#/home"; return; }
    show("frame");
    $("frIcon").style.background = a.tint; $("frIcon").innerHTML = icon(a.icon, a.color, 18);
    $("frName").textContent = a.name;
    $("frNew").href = a.url;
    $("frAv").textContent = initials(S.employee_name);
    $("swPop").innerHTML = CFG.apps.map(function (x) {
      var live = x.status === "live";
      return '<a href="' + (live ? "#/app/" + x.id : "#") + '" class="' + (live ? "" : "soon") + '"><span style="width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:' + x.tint + '">' + icon(x.icon, x.color, 15) + "</span>" + esc(x.name) + (live ? "" : ' <small class="mut">soon</small>') + "</a>";
    }).join("");
    var f = $("frFrame");
    if (f.dataset.app !== id) { f.dataset.app = id; f.src = a.url; }
    document.title = a.name + " · Atles";
  }

  /* hand the signed-in person to the app inside the frame (the app must listen for this) */
  function sendSession(target) {
    var a = appById($("frFrame").dataset.app);
    if (!a || !S) return;
    var o = originOf(a.url);
    if (!o || !$("frFrame").contentWindow) return;
    $("frFrame").contentWindow.postMessage({
      type: "atlas:session",
      employee_id: S.employee_id, employee_name: S.employee_name, role: S.role, guest: !!S.guest,
      staffly: { url: CFG.stafflyUrl, token: S.token, expires_at: S.expires_at }
    }, o);
  }
  window.addEventListener("message", function (e) {
    var a = appById($("frFrame").dataset.app);
    if (!a || e.source !== $("frFrame").contentWindow || e.origin !== originOf(a.url)) return;
    if (e.data && e.data.type === "atlas:ready") sendSession();
    if (e.data && e.data.type === "atlas:home") location.hash = "#/home";
  });
  $("frFrame").addEventListener("load", function () { if ($("frFrame").src !== "about:blank") sendSession(); });


  /* ---------- 4-digit PIN (same method as Staffly: PIN is tied to this device) ---------- */
  var DEV = "atlas.device", pending = false, forceSet = false;
  function getDev() { try { return JSON.parse(localStorage.getItem(DEV) || "null"); } catch (e) { return null; } }
  function setDev(d) { try { localStorage.setItem(DEV, JSON.stringify(d)); } catch (e) {} }
  function clearDev() { try { localStorage.removeItem(DEV); } catch (e) {} }
  function lgMode(m) {
    var dev = getDev(), first = dev && dev.name ? String(dev.name).split(" ")[0] : "";
    $("loginForm").classList.toggle("hidden", m !== "password");
    $("pinForm").classList.toggle("hidden", m !== "pin");
    $("setForm").classList.toggle("hidden", m !== "set");
    var t = { password: ["Sign in to Atles", "Use the same Employee ID and password as Staffly. You sign in once and every app opens."],
      pin: ["Welcome back" + (first ? ", " + first : ""), "Enter your 4-digit PIN to open Atles."],
      set: ["Set a 4-digit PIN", "Next time, open Atles with this PIN instead of your password. If you forget it, sign in with your password and set a new one."] }[m];
    $("lgTitle").textContent = t[0]; $("lgSub").textContent = t[1];
    ["loginErr", "pinErr", "setErr"].forEach(function (i) { $(i).textContent = ""; });
    var f = { password: "eid", pin: "pinIn", set: "pin1" }[m];
    setTimeout(function () { try { $(f).focus(); } catch (e) {} }, 60);
  }
  function showLogin() { var d = getDev(); lgMode(d && d.secret ? "pin" : "password"); }
  function enter() { pending = false; forceSet = false; location.hash = "#/home"; route(); }
  function deviceLabel() { return "Atles on " + (/Mobi|Android|iPhone/i.test(navigator.userAgent) ? "phone" : "PC"); }

  $("pinIn").addEventListener("input", function () { this.value = this.value.replace(/\D/g, ""); if (this.value.length === 4) $("pinForm").requestSubmit(); });
  $("pin1").addEventListener("input", function () { this.value = this.value.replace(/\D/g, ""); });
  $("pin2").addEventListener("input", function () { this.value = this.value.replace(/\D/g, ""); });

  $("pinForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var dev = getDev(), er = $("pinErr"), b = $("pinBtn"), pin = $("pinIn").value;
    if (!dev || pin.length !== 4) return;
    er.textContent = ""; b.disabled = true;
    var r = await db.rpc("app_login_pin", { p_device_secret: dev.secret, p_pin: pin });
    b.disabled = false; $("pinIn").value = "";
    var d = r.data || {};
    if (r.error) { er.textContent = "Cannot reach the server. Check your internet."; return; }
    if (d.status === "SUCCESS" && d.token) {
      S = { token: d.token, expires_at: d.expires_at, employee_id: d.employee_id, employee_name: d.employee_name, role: d.role };
      save(S); return enter();
    }
    if (d.status === "PIN_LOCKED") { forceSet = true; lgMode("password"); $("loginErr").textContent = "PIN locked after too many wrong tries. Sign in with your password and set a new PIN."; return; }
    if (d.status === "INVALID_DEVICE") { clearDev(); lgMode("password"); $("loginErr").textContent = "Please sign in with your password and set a PIN again."; return; }
    er.textContent = d.attempts_left != null ? "Wrong PIN. " + d.attempts_left + " tries left." : "Wrong PIN.";
    try { $("pinIn").focus(); } catch (x) {}
  });
  $("forgotPin").addEventListener("click", function () { forceSet = true; lgMode("password"); });
  $("notYou").addEventListener("click", function () { clearDev(); lgMode("password"); });
  $("skipPin").addEventListener("click", enter);
  $("setForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var er = $("setErr"), b = $("setBtn"), p1 = $("pin1").value, p2 = $("pin2").value;
    if (!/^\d{4}$/.test(p1)) { er.textContent = "PIN must be exactly 4 digits."; return; }
    if (p1 !== p2) { er.textContent = "The two PINs do not match."; return; }
    er.textContent = ""; b.disabled = true;
    var r = await db.rpc("app_register_device", { p_token: S.token, p_pin: p1, p_label: deviceLabel() });
    b.disabled = false;
    var d = r.data || {};
    if (r.error) { er.textContent = "Could not save the PIN. Try again."; return; }
    if (d.status === "SUCCESS" && d.device_secret) {
      setDev({ secret: d.device_secret, emp: String(d.employee_id || S.employee_id).toLowerCase(), name: d.employee_name || S.employee_name });
      toast("PIN saved. Use it next time."); return enter();
    }
    er.textContent = d.message || "That PIN was not accepted. Try another.";
  });

  /* ---------- routing ---------- */
  function route() {
    var h = location.hash || "";
    $("swPop").classList.add("hidden");
    if (!S || pending) { show("login"); document.title = "Atles · DCC Supply Chain"; if (!pending) showLogin(); return; }
    $("meName").textContent = S.employee_name || ""; $("meSub").textContent = S.guest ? "Guest preview" : (S.employee_id || "");
    $("meAv").textContent = initials(S.employee_name);
    var m = h.match(/^#\/app\/([\w-]+)/);
    if (m) return openFrame(m[1]);
    show("home"); document.title = "Atles · DCC Supply Chain";
    renderHome($("gs").value);
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  /* ---------- install (PWA) ---------- */
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; var c = $("installCard"); if (c) c.style.display = ""; });
  window.addEventListener("appinstalled", function () { deferredInstall = null; var c = $("installCard"); if (c) c.style.display = "none"; toast("Atles installed"); });
  async function doInstall() {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch (e) {}
    deferredInstall = null; var c = $("installCard"); if (c) c.style.display = "none";
  }

  /* ---------- events ---------- */
  $("loginForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var b = $("loginBtn"), er = $("loginErr");
    er.textContent = ""; b.disabled = true; b.textContent = "Signing in…";
    try {
      var d = await signIn($("eid").value.trim(), $("pw").value);
      S = { token: d.token, expires_at: d.expires_at, employee_id: d.employee_id, employee_name: d.employee_name, role: d.role };
      if (d.guest) S.guest = true;
      save(S); $("pw").value = "";
      if (S.guest) { enter(); b.disabled = false; b.textContent = "Sign in"; return; }
      var dv = getDev();
      if (forceSet || !dv || dv.emp !== String(S.employee_id).toLowerCase()) { pending = true; forceSet = false; show("login"); lgMode("set"); $("pin1").value = ""; $("pin2").value = ""; }
      else enter();
    } catch (x) { er.textContent = x.message; }
    b.disabled = false; b.textContent = "Sign in";
  });
  $("signOut").addEventListener("click", signOut);
  $("gs").addEventListener("input", function () { renderHome($("gs").value); });
  $("gs").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      var q = $("gs").value.toLowerCase();
      var a = CFG.apps.filter(function (x) { return x.status === "live" && (x.name + " " + x.desc).toLowerCase().indexOf(q) > -1; })[0];
      if (a) { location.hash = "#/app/" + a.id; return; }
      var sh = filterSheets(q)[0];
      if (sh && sh.url) window.open(sheetUrl(sh.url), "_blank", "noopener,noreferrer");
    }
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && S) { e.preventDefault(); if (location.hash.indexOf("#/app/") === 0) location.hash = "#/home"; setTimeout(function () { $("gs").focus(); }, 30); }
  });
  $("swBtn").addEventListener("click", function (e) { e.stopPropagation(); var p = $("swPop"); p.classList.toggle("hidden"); $("swBtn").setAttribute("aria-expanded", String(!p.classList.contains("hidden"))); });
  document.addEventListener("click", function () { $("swPop").classList.add("hidden"); });

  /* ---------- start ---------- */
  (async function boot() {
    renderLoginApps();
    S = await validate(load());
    if (S) save(S); else clear();
    route();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () {});
  })();
})();
