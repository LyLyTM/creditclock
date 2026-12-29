(function () {
  "use strict";
  var CC = window.CreditClock;
  var KEY = "creditclock.v1";

  var sample = [
    { name: "Momen credit (block A)", amount: 110, unit: "USD", expiry: offsetDate(6), account: "main email", useFor: "Basic plan or add-ons" },
    { name: "Momen credit (block B)", amount: 110, unit: "USD", expiry: offsetDate(90), account: "main email", useFor: "second project" },
    { name: "Firecrawl credits", amount: 11025, unit: "credits", expiry: offsetDate(359), account: "main email", useFor: "scrape docs for RAG" },
    { name: "Prelint credits", amount: 250, unit: "credits", expiry: offsetDate(27), account: "main email", useFor: "PR reviews" },
    { name: "RUN credits", amount: 102399, unit: "credits", expiry: "", account: "main email", useFor: "publish games" }
  ];

  function offsetDate(days) {
    var d = new Date(Date.now() + days * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      // Stored data goes through the same validation as an import file:
      // a corrupted or hand-edited localStorage value must not reach render.
      if (raw) return CC.parseImport(raw).credits;
    } catch (e) { /* fall through */ }
    return sample.map(CC.normalize);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(credits)); } catch (e) {} }

  var credits = load();
  var listEl = document.getElementById("list");
  var statsEl = document.getElementById("stats");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function fmt(n) { return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }); }

  function badge(days) {
    var u = CC.urgency(days);
    var label = days === null ? "no expiry" : days < 0 ? "expired " + (-days) + "d ago" :
      days === 0 ? "expires today" : days + "d left";
    return '<span class="badge ' + u + '">' + label + "</span>";
  }

  function render() {
    var sorted = CC.sortByExpiry(credits);
    if (!sorted.length) {
      listEl.innerHTML = '<p class="hint">No credits yet. Add one, or load the sample data.</p>';
    } else {
      listEl.innerHTML = sorted.map(function (c) {
        var days = CC.daysLeft(c.expiry);
        var u = CC.urgency(days);
        var meta = [c.expiry ? "expires " + c.expiry : "no expiry date", c.account, c.useFor].filter(Boolean).join(" · ");
        return '<div class="item ' + u + '"><div><h3>' + esc(c.name) + " " + badge(days) +
          '</h3><div class="meta">' + esc(meta) + '</div></div>' +
          '<div><div class="amount">' + fmt(c.amount) + " " + esc(c.unit) + "</div>" +
          '<button class="del" data-id="' + esc(c.id) + '" title="Remove" aria-label="Remove ' + esc(c.name) + '">×</button></div></div>';
      }).join("");
    }
    var s = CC.summarize(credits);
    statsEl.innerHTML =
      stat(s.total, "balances tracked") + stat(s.critical, "expire ≤ 7 days") +
      stat(s.soon, "expire ≤ 30 days") + stat(s.expired, "already expired");
    save();
  }
  function stat(v, label) { return '<div class="stat"><b>' + v + "</b><span>" + label + "</span></div>"; }

  listEl.addEventListener("click", function (e) {
    var btn = e.target.closest(".del");
    if (!btn) return;
    credits = credits.filter(function (c) { return c.id !== btn.dataset.id; });
    render();
  });

  document.getElementById("addForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = new FormData(e.target);
    var c = CC.normalize({
      name: f.get("name"), amount: Number(f.get("amount")), unit: f.get("unit"),
      expiry: f.get("expiry") || "", account: f.get("account") || "", useFor: f.get("useFor") || ""
    });
    var errs = CC.validateCredit(c);
    var msg = document.getElementById("formMsg");
    if (errs.length) { msg.textContent = "Not added: " + errs.join(", "); return; }
    credits.push(c);
    e.target.reset();
    msg.textContent = "Added " + c.name + ".";
    render();
  });

  document.getElementById("exportBtn").addEventListener("click", function () {
    var blob = new Blob([JSON.stringify({ credits: credits }, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "creditclock.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("importFile").addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (!file) return;
    if (file.size > 1048576) {
      document.getElementById("ioMsg").textContent = "Import file too large (max 1 MB).";
      e.target.value = "";
      return;
    }
    file.text().then(function (text) {
      var r = CC.parseImport(text);
      var msg = document.getElementById("ioMsg");
      if (r.credits.length) { credits = r.credits; render(); }
      msg.textContent = "Imported " + r.credits.length + " credit(s)." +
        (r.errors.length ? " Skipped: " + r.errors.join("; ") : "");
    });
    e.target.value = "";
  });

  document.getElementById("sampleBtn").addEventListener("click", function () {
    credits = sample.map(CC.normalize);
    render();
    document.getElementById("ioMsg").textContent = "Sample data loaded (illustrative amounts and dates).";
  });

  document.getElementById("fitBtn").addEventListener("click", function () {
    var balance = Number(document.getElementById("fitBalance").value);
    var items = document.getElementById("fitItems").value.split("\n").map(function (line) {
      var m = /^(.*?)\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*$/.exec(line.trim());
      return m ? { name: m[1], price: Number(m[2]) } : null;
    }).filter(Boolean);
    var out = document.getElementById("fitOut");
    if (!(balance >= 0) || !items.length) {
      out.innerHTML = "Enter a balance and at least one item as <code>name = price</code>.";
      out.classList.add("show");
      return;
    }
    var plan = CC.exactFit(balance, items);
    if (plan.error) { out.textContent = plan.error; out.classList.add("show"); return; }
    out.innerHTML = plan.items.length
      ? "<strong>Best spend: " + fmt(plan.total) + " of " + fmt(balance) + "</strong> (leftover " + fmt(plan.leftover) + ")<br>" +
        plan.items.map(function (it) { return "• " + esc(it.name) + " — " + fmt(it.price); }).join("<br>")
      : "Nothing fits inside that balance.";
    out.classList.add("show");
  });

  render();
})();
