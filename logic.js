// CreditClock core logic — pure functions, shared by the page and the tests.
(function (global) {
  "use strict";

  var DAY = 86400000;

  function parseDate(value) {
    if (typeof value !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return d;
  }

  function daysLeft(expiry, today) {
    var exp = parseDate(expiry);
    if (!exp) return null;
    var t = today ? new Date(today.getTime()) : new Date();
    var start = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
    return Math.round((exp.getTime() - start) / DAY);
  }

  function urgency(days) {
    if (days === null || days === undefined) return "unknown";
    if (days < 0) return "expired";
    if (days <= 7) return "critical";
    if (days <= 30) return "soon";
    return "safe";
  }

  function validateCredit(c) {
    var errors = [];
    if (!c || typeof c !== "object") return ["not an object"];
    if (!c.name || !String(c.name).trim()) errors.push("name is required");
    if (typeof c.amount !== "number" || !isFinite(c.amount) || c.amount < 0) errors.push("amount must be a number >= 0");
    if (!c.unit || !String(c.unit).trim()) errors.push("unit is required");
    if (c.expiry && !parseDate(c.expiry)) errors.push("expiry must be YYYY-MM-DD");
    ["name", "unit", "account", "useFor"].forEach(function (k) {
      if (c[k] != null && String(c[k]).length > 200) errors.push(k + " is too long (max 200 chars)");
    });
    return errors;
  }

  function sortByExpiry(credits, today) {
    return credits.slice().sort(function (a, b) {
      var da = daysLeft(a.expiry, today);
      var db = daysLeft(b.expiry, today);
      if (da === null && db === null) return String(a.name).localeCompare(String(b.name));
      if (da === null) return 1;
      if (db === null) return -1;
      if (da !== db) return da - db;
      return b.amount - a.amount;
    });
  }

  function summarize(credits, today) {
    var out = { total: credits.length, expired: 0, critical: 0, soon: 0, safe: 0, unknown: 0, byUnit: {} };
    credits.forEach(function (c) {
      var u = urgency(daysLeft(c.expiry, today));
      out[u] += 1;
      if (u !== "expired") out.byUnit[c.unit] = (out.byUnit[c.unit] || 0) + c.amount;
    });
    return out;
  }

  // Exact-fit planner: many credit systems only let you pay when the balance
  // covers the WHOLE order and cannot be combined with a card. Given a
  // balance and a list of purchasable items, find the subset whose total is
  // the largest amount <= balance (subset-sum DP in integer cents).
  var MAX_FIT_CENTS = 5000000; // DP table bound: balance up to 50,000.00
  var MAX_FIT_WORK = 50000000; // items x cap bound, keeps the tab responsive
  function exactFit(balance, items) {
    var cap = Math.round(balance * 100);
    if (!(cap >= 0) || !Array.isArray(items)) return { total: 0, leftover: balance, items: [] };
    if (cap > MAX_FIT_CENTS || items.length * Math.max(cap, 1) > MAX_FIT_WORK) {
      return { total: 0, leftover: balance, items: [],
               error: "Balance or item list too large to plan exactly (max balance 50,000.00); split it into smaller blocks." };
    }
    var usable = items.filter(function (it) {
      return it && typeof it.price === "number" && isFinite(it.price) && it.price > 0 && Math.round(it.price * 100) <= cap;
    });
    var reach = new Array(cap + 1).fill(-1);
    reach[0] = -2;
    usable.forEach(function (it, idx) {
      var p = Math.round(it.price * 100);
      for (var s = cap - p; s >= 0; s--) {
        if (reach[s] !== -1 && reach[s + p] === -1) reach[s + p] = idx;
      }
    });
    var best = cap;
    while (best > 0 && reach[best] === -1) best--;
    var chosen = [];
    var cur = best;
    while (cur > 0) {
      var idx = reach[cur];
      if (idx < 0) break;
      chosen.push(usable[idx]);
      cur -= Math.round(usable[idx].price * 100);
    }
    chosen.reverse();
    return { total: best / 100, leftover: (cap - best) / 100, items: chosen };
  }

  function parseImport(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { credits: [], errors: ["invalid JSON"] }; }
    var list = Array.isArray(data) ? data : data && data.credits;
    if (!Array.isArray(list)) return { credits: [], errors: ["expected an array or {credits:[...]}"] };
    var credits = [], errors = [];
    if (list.length > 1000) return { credits: [], errors: ["too many items (max 1000)"] };
    list.forEach(function (c, i) {
      var errs = validateCredit(c);
      if (errs.length) errors.push("item " + i + ": " + errs.join(", "));
      else credits.push(normalize(c));
    });
    return { credits: credits, errors: errors };
  }

  function normalize(c) {
    return {
      id: (typeof c.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(c.id))
        ? c.id : ("c" + Math.random().toString(36).slice(2, 9)),
      name: String(c.name).trim(),
      amount: c.amount,
      unit: String(c.unit).trim(),
      expiry: c.expiry || "",
      account: c.account ? String(c.account).trim() : "",
      useFor: c.useFor ? String(c.useFor).trim() : ""
    };
  }

  var api = { parseDate: parseDate, daysLeft: daysLeft, urgency: urgency, validateCredit: validateCredit,
              sortByExpiry: sortByExpiry, summarize: summarize, exactFit: exactFit, parseImport: parseImport, normalize: normalize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.CreditClock = api;
})(typeof window !== "undefined" ? window : globalThis);
