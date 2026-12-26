/**
 * app.js — minimum UI wiring.
 * Renders the editable payment-event table from the default fixture and
 * recalculates the rolling 7-day peak on every edit.
 * No persistence, no external calls, no charts.
 */
(function () {
  "use strict";

  const events = Shadow002Fixtures.DEFAULT_EVENTS.map((e) => ({ ...e }));
  const tbody = document.getElementById("events-body");
  const resultsEl = document.getElementById("results");

  const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

  function formatMoney(v) {
    return fmt.format(Math.round(v * 100) / 100);
  }

  const TEXT = {
    zh: {
      docTitle: "付款承諾 · Payment Commitments — 7 天高峰",
      home: "← 回作品集",
      eyebrow: "示範情境 · 示範資料可修改",
      title: "接下這筆單，付款會擠在哪幾天？",
      subtitle: "把 Deal C 加進既有的付款承諾，看任意連續 7 天最多要付多少。",
      disclosureTitle: "固定聲明",
      disclosure: "只計算付款承諾，不是公司現金餘額或資金缺口的預測。",
      resultsTitle: "高峰 7 天",
      eventsTitle: "付款事件（可修改）",
      deal: "訂單", date: "付款日", amount: "金額", currency: "幣別",
      recalc: "改日期或金額會立即重算。各幣別分開計算，不換匯。",
      footnote: "示範原型 · 示範資料 · 不儲存、不連外部服務 · 不構成決策建議。",
      Deposit: "訂金", Balance: "尾款",
      empty: "沒有可計算的付款事件。",
      before: "加入 Deal C 前的高峰",
      added: "高峰內 Deal C 的付款",
      after: "加入 Deal C 後的高峰",
      peakWindow: "高峰期間",
      beforeWindow: "加入前的高峰期間",
      contributors: "高峰期間的訂單：",
    },
    en: {
      docTitle: "Payment Commitments — 7-Day Peak",
      home: "← Back to portfolio",
      eyebrow: "Sample scenario · Editable illustrative data",
      title: "Payment Commitments — Rolling 7-Day Peak",
      subtitle: "Add Deal C to existing commitments and see the most due in any 7 consecutive days.",
      disclosureTitle: "Permanent disclosure",
      disclosure: "Payment commitments only — not projected company cash balance or shortfall.",
      resultsTitle: "Peak 7-day window",
      eventsTitle: "Payment events (editable)",
      deal: "Deal", date: "Date", amount: "Amount", currency: "Currency",
      recalc: "Editing dates or amounts recalculates the peak immediately. Each currency is calculated separately.",
      footnote: "Demo prototype · Illustrative data only · No persistence or external services · Not decision guidance.",
      Deposit: "Deposit", Balance: "Balance",
      empty: "No valid events to calculate.",
      before: "Existing commitments before Deal C",
      added: "Deal C incremental commitment in peak",
      after: "Total commitments after Deal C",
      peakWindow: "Peak 7-day window",
      beforeWindow: "Before Deal C window",
      contributors: "Contributing orders/events:",
    },
  };

  // ?lang= wins; otherwise follow the browser.
  const asked = new URLSearchParams(location.search).get("lang");
  let lang = TEXT[asked] ? asked : /^zh/i.test(navigator.language) ? "zh" : "en";

  function formatWindow(startISO, endISO) {
    if (!startISO || !endISO) return "—";
    const f = new Intl.DateTimeFormat(lang === "zh" ? "zh-TW" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    const day = (iso) => f.format(new Date(iso + "T00:00:00Z"));
    return `${day(startISO)} – ${day(endISO)}`;
  }

  function renderTable() {
    tbody.innerHTML = "";
    events.forEach((ev, idx) => {
      const tr = document.createElement("tr");
      const tdDeal = document.createElement("td");
      tdDeal.className = "deal-label";
      tdDeal.textContent = `${ev.deal} · ${TEXT[lang][ev.type]}`;
      tr.appendChild(tdDeal);

      const tdDate = document.createElement("td");
      tdDate.className = "date-cell";
      tdDate.dataset.label = TEXT[lang].date;
      const dateInput = document.createElement("input");
      dateInput.type = "date";
      dateInput.value = ev.date;
      dateInput.setAttribute("aria-label", `${ev.deal} ${TEXT[lang][ev.type]} ${TEXT[lang].date}`);
      dateInput.addEventListener("input", () => {
        events[idx].date = dateInput.value;
        renderResults();
      });
      tdDate.appendChild(dateInput);
      tr.appendChild(tdDate);

      const tdAmount = document.createElement("td");
      tdAmount.dataset.label = TEXT[lang].amount;
      const amountInput = document.createElement("input");
      amountInput.type = "number";
      amountInput.min = "0";
      amountInput.step = "0.01";
      amountInput.value = String(ev.amount);
      amountInput.setAttribute("aria-label", `${ev.deal} ${TEXT[lang][ev.type]} ${TEXT[lang].amount}`);
      amountInput.addEventListener("input", () => {
        events[idx].amount = Number(amountInput.value);
        renderResults();
      });
      tdAmount.appendChild(amountInput);
      tr.appendChild(tdAmount);

      const tdCurrency = document.createElement("td");
      tdCurrency.dataset.label = TEXT[lang].currency;
      const currencyInput = document.createElement("input");
      currencyInput.type = "text";
      currencyInput.maxLength = 8;
      currencyInput.value = ev.currency;
      currencyInput.setAttribute("aria-label", `${ev.deal} ${TEXT[lang][ev.type]} ${TEXT[lang].currency}`);
      currencyInput.addEventListener("input", () => {
        events[idx].currency = currencyInput.value.trim().toUpperCase() || "USD";
        renderResults();
      });
      tdCurrency.appendChild(currencyInput);
      tr.appendChild(tdCurrency);

      tbody.appendChild(tr);
    });
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderResults() {
    const t = TEXT[lang];
    const results = PeakCalc.computePeak(events);
    const currencies = Object.keys(results).sort();
    resultsEl.innerHTML = "";

    if (!currencies.length) {
      resultsEl.textContent = t.empty;
      return;
    }

    for (const currency of currencies) {
      const r = results[currency];
      const block = element("div", "currency-block card");
      block.appendChild(element("h3", "", currency));

      const stats = element("div", "stats");
      for (const [label, amount, cls] of [
        [t.before, r.beforeDealC.total, ""],
        [t.added, r.dealCIncrementInPeak, " added"],
        [t.after, r.afterDealC.total, " total"],
      ]) {
        const stat = element("div", "stat" + cls);
        stat.append(element("span", "label", label), element("span", "value", `${currency} ${formatMoney(amount)}`));
        stats.appendChild(stat);
      }
      block.appendChild(stats);

      const after = r.afterDealC.window;
      const before = r.beforeDealC.window;
      block.appendChild(element("p", "note",
        `${t.peakWindow}: ${formatWindow(after.start, after.end)}  ·  ${t.beforeWindow}: ${formatWindow(before.start, before.end)}`));

      if (r.contributors.length) {
        block.appendChild(element("div", "contributors-title", t.contributors));
        const ul = element("ul", "contributors");
        for (const c of r.contributors.sort((a, b) => a.deal.localeCompare(b.deal))) {
          ul.appendChild(element("li", "", `${c.deal}: ${currency} ${formatMoney(c.total)}`));
        }
        block.appendChild(ul);
      }

      resultsEl.appendChild(block);
    }
  }

  function applyLanguage() {
    const t = TEXT[lang];
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
    document.title = t.docTitle;
    for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
    document.getElementById("events-table").setAttribute("aria-label", t.eventsTitle);
    document.getElementById("home-link").href = `https://paulstradecraft.com/?lang=${lang}&view=business`;
    document.getElementById("lang-toggle").textContent = lang === "zh" ? "EN" : "中文";
    renderTable();
    renderResults();
  }

  // Edits live in `events`, so switching language keeps them.
  document.getElementById("lang-toggle").addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    const url = new URL(location.href);
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);
    applyLanguage();
  });

  applyLanguage();
})();
