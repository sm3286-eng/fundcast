/* FundCast UI – wires the form, results, chart and sales log to the forecast engine. */
(function () {
  'use strict';

  const F = window.FundCast;
  const SAMPLES = window.FUNDCAST_SAMPLE_SALES || [];
  const STORAGE_KEY = 'fundcast.sales.v1';
  const FORM_KEY = 'fundcast.form.v1';

  const form = document.getElementById('plan-form');
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------
  // Storage (wrapped: storage can be unavailable in some browsers)
  // ---------------------------------------------------------------
  function load(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
  }

  let mySales = load(STORAGE_KEY, []);
  if (!Array.isArray(mySales)) mySales = [];

  // ---------------------------------------------------------------
  // Formatting
  // ---------------------------------------------------------------
  const money = (n) => {
    const sign = n < 0 ? '−' : '';
    const abs = Math.abs(n);
    return sign + '$' + abs.toLocaleString('en-US', { maximumFractionDigits: abs >= 100 ? 0 : 2, minimumFractionDigits: abs >= 100 ? 0 : 2 });
  };
  const price = (n) => '$' + n.toFixed(2).replace(/\.00$/, '');
  const units = (n) => Math.round(n).toLocaleString('en-US');
  const pct = (n) => Math.round(n * 100) + '%';
  const multText = (m) => (m >= 1 ? '+' : '−') + Math.round(Math.abs(m - 1) * 100) + '%';

  // ---------------------------------------------------------------
  // Build selects and checkboxes
  // ---------------------------------------------------------------
  function fillSelect(el, entries) {
    el.innerHTML = '';
    for (const [value, label] of entries) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      el.appendChild(opt);
    }
  }
  fillSelect($('productId'), Object.entries(F.PRODUCTS).map(([k, v]) => [k, v.label]));
  fillSelect($('location'), Object.entries(F.LOCATIONS).map(([k, v]) => [k, v.label]));
  fillSelect($('weekType'), Object.entries(F.WEEK_TYPES).map(([k, v]) => [k, v.label]));
  fillSelect($('weather'), Object.entries(F.WEATHER).map(([k, v]) => [k, v.label]));
  fillSelect($('dayOfWeek'), F.DAYS.map((d, i) => [String(i), d.label]));

  const promoBox = $('promos');
  for (const [key, p] of Object.entries(F.PROMOS)) {
    const lab = document.createElement('label');
    lab.className = 'toggle';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.name = 'promo_' + key;
    lab.appendChild(cb);
    lab.appendChild(document.createTextNode(' ' + p.label));
    promoBox.appendChild(lab);
  }

  // ---------------------------------------------------------------
  // Form state
  // ---------------------------------------------------------------
  const DEFAULTS = {
    productId: 'donut', location: 'hoPlaza', hours: 3, dayOfWeek: 2, weekType: 'normal',
    weather: 'normal', members: 30, fixedCosts: 0,
    promos: { instagram: true, groupme: true, flyers: false, memberQuota: false },
    presale: { enabled: false, sold: 0, share: 0.5, daysElapsed: 0, daysTotal: 5 }
  };

  function applyProductDefaults(pid) {
    const p = F.PRODUCTS[pid];
    form.unitCost.value = p.unitCost;
    form.price.value = p.price;
    form.salvage.value = p.salvage;
    form.packSize.value = p.packSize;
    form.refPrice.value = p.refPrice || p.price;
    $('refPrice-wrap').hidden = pid !== 'custom';
  }

  function writeForm(s) {
    form.productId.value = s.productId;
    applyProductDefaults(s.productId);
    for (const k of ['unitCost', 'price', 'salvage', 'packSize', 'refPrice']) {
      if (s[k] !== undefined && s[k] !== null) form[k].value = s[k];
    }
    form.fixedCosts.value = s.fixedCosts;
    form.location.value = s.location;
    form.hours.value = s.hours;
    form.dayOfWeek.value = String(s.dayOfWeek);
    form.weekType.value = s.weekType;
    form.weather.value = s.weather;
    form.members.value = s.members;
    for (const k of Object.keys(F.PROMOS)) form['promo_' + k].checked = !!(s.promos && s.promos[k]);
    const ps = s.presale || {};
    form.presaleEnabled.checked = !!ps.enabled;
    form.presaleSold.value = ps.sold || 0;
    form.presaleShare.value = Math.round((ps.share || 0.5) * 100);
    form.presaleDaysElapsed.value = ps.daysElapsed || 0;
    form.presaleDaysTotal.value = ps.daysTotal || 5;
    $('presale-fields').hidden = !ps.enabled;
  }

  function readForm() {
    const promos = {};
    for (const k of Object.keys(F.PROMOS)) promos[k] = form['promo_' + k].checked;
    return {
      productId: form.productId.value,
      unitCost: parseFloat(form.unitCost.value),
      price: parseFloat(form.price.value),
      refPrice: parseFloat(form.refPrice.value),
      salvage: parseFloat(form.salvage.value),
      packSize: parseInt(form.packSize.value, 10),
      fixedCosts: parseFloat(form.fixedCosts.value),
      location: form.location.value,
      hours: parseFloat(form.hours.value),
      dayOfWeek: parseInt(form.dayOfWeek.value, 10),
      weekType: form.weekType.value,
      weather: form.weather.value,
      members: parseInt(form.members.value, 10),
      promos,
      presale: {
        enabled: form.presaleEnabled.checked,
        sold: parseInt(form.presaleSold.value, 10),
        share: parseFloat(form.presaleShare.value) / 100,
        daysElapsed: parseFloat(form.presaleDaysElapsed.value),
        daysTotal: parseFloat(form.presaleDaysTotal.value)
      }
    };
  }

  function history() {
    return $('useSamples').checked ? mySales.concat(SAMPLES) : mySales.slice();
  }

  // ---------------------------------------------------------------
  // Render results
  // ---------------------------------------------------------------
  function render() {
    const raw = readForm();
    save(FORM_KEY, raw);
    const result = F.plan(raw, history());
    const { inputs: x, forecast: fc, order, pricing } = result;

    // Warnings
    const warnings = [];
    if (x.price <= x.unitCost) warnings.push('At this price you lose money on every unit. Raise the price or find a cheaper vendor.');
    if (x.location === 'presaleOnly' && !x.presale.enabled) warnings.push('Pickup-only sale with no presale: FundCast is only counting sales through your members\' networks.');
    if (x.location !== 'presaleOnly' && x.hours === 0) warnings.push('Selling hours is 0, so there is no walk-up traffic in this forecast.');
    $('warning').hidden = warnings.length === 0;
    $('warning').textContent = warnings.join(' ');

    // Hero numbers
    $('order-qty').textContent = units(order.quantity) + ' units';
    $('order-packs').textContent = order.packSize > 1
      ? `${units(order.packs)} packs of ${order.packSize} · costs ${money(order.quantity * x.unitCost)}`
      : `Costs ${money(order.quantity * x.unitCost)} up front`;
    $('exp-profit').textContent = money(order.expectedProfit);
    $('exp-revenue').textContent = `On about ${money(order.expectedRevenue)} in sales`;

    $('demand-mean').textContent = '≈ ' + units(fc.mean) + ' units';
    $('demand-range').textContent = `Usually ${units(fc.low)}–${units(fc.high)}`;
    $('sellout').textContent = pct(order.selloutChance);
    $('leftover').textContent = units(order.expectedLeftover) + ' units';
    $('lost').textContent = units(order.expectedLostSales) + ' units';

    // Price tip
    const tip = $('price-tip');
    const best = pricing.best;
    const gain = best ? best.expectedProfit - order.expectedProfit : 0;
    if (x.presale.enabled && x.presale.sold > 0) {
      tip.className = 'tip neutral';
      tip.textContent = `You've already presold at ${price(x.price)}, so FundCast keeps that price and only optimizes how much to order.`;
    } else if (best && Math.abs(best.price - x.price) > 0.01 && gain > Math.max(5, Math.abs(order.expectedProfit) * 0.03)) {
      tip.className = 'tip';
      tip.textContent = `💡 Try charging ${price(best.price)} instead of ${price(x.price)}: order ${units(best.quantity)} and expect about ${money(best.expectedProfit)} profit (${money(gain)} more). Price effects are the least certain part of the model, so test it if you can.`;
    } else {
      tip.className = 'tip neutral';
      tip.textContent = `Your price of ${price(x.price)} is close to the most profitable price FundCast found.`;
    }

    renderDrivers(fc);
    renderChart(result.curve, order);
  }

  function renderDrivers(fc) {
    const list = $('drivers');
    list.innerHTML = '';
    const add = (label, valueText, cls) => {
      const li = document.createElement('li');
      const a = document.createElement('span');
      a.textContent = label;
      const b = document.createElement('span');
      b.className = 'val' + (cls ? ' ' + cls : '');
      b.textContent = valueText;
      li.append(a, b);
      list.appendChild(li);
    };
    const noWalkUp = fc.base.walkUp < 0.5;
    const noNetwork = fc.base.network < 0.5;
    for (const d of fc.base.drivers) {
      if ((d.walkUpOnly && noWalkUp) || (d.networkOnly && noNetwork)) continue;
      if (d.kind === 'units' && d.value < 0.5) continue;
      if (d.kind === 'units') {
        add(d.label, '≈ ' + units(d.value) + ' units');
      } else if (Math.abs(d.value - 1) >= 0.005) {
        const scope = d.walkUpOnly ? ' (walk-up)' : d.networkOnly ? '' : '';
        add(d.label.replace(/ \(walk-up\)$/, '') + scope, multText(d.value), d.value > 1 ? 'up' : 'down');
      }
    }
    const cal = fc.calibration;
    if (Math.abs(cal.factor - 1) >= 0.005) {
      add('Adjustment learned from past sales', multText(cal.factor), cal.factor > 1 ? 'up' : 'down');
    }

    $('calibration').textContent = cal.salesUsed
      ? `Learned from ${cal.salesUsed} past sale${cal.salesUsed === 1 ? '' : 's'}. More of your own logged sales = tighter, more accurate forecasts.`
      : 'No past sales logged yet, so this uses starting assumptions only. Log your sales below to make it smarter.';

    const ps = fc.presale;
    $('presale-note').textContent = ps
      ? `Presale: at this pace you'd presell about ${units(ps.projectedPresale)}, which points to ${units(ps.impliedTotal)} total. FundCast weights that at ${pct(ps.weight)} against its starting guess of ${units(ps.priorMean)}. You've already committed to ${units(fc.committed)} presold units.`
      : '';
  }

  // ---------------------------------------------------------------
  // Chart (plain SVG, no libraries)
  // ---------------------------------------------------------------
  function renderChart(curve, order) {
    const W = 640, H = 240, P = { l: 56, r: 16, t: 34, b: 34 };
    const pts = curve.slice();
    if (!pts.some((p) => p.quantity === order.quantity)) {
      pts.push(order);
      pts.sort((a, b) => a.quantity - b.quantity);
    }
    const xs = pts.map((p) => p.quantity);
    const ys = pts.map((p) => p.expectedProfit);
    const xMax = Math.max(...xs, 1);
    const yMin = Math.min(0, ...ys);
    const yMax = Math.max(1, ...ys);
    const sx = (v) => P.l + (v / xMax) * (W - P.l - P.r);
    const sy = (v) => P.t + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - P.t - P.b);

    const path = pts.map((p, i) => (i ? 'L' : 'M') + sx(p.quantity).toFixed(1) + ' ' + sy(p.expectedProfit).toFixed(1)).join(' ');
    const area = path + ` L ${sx(pts[pts.length - 1].quantity).toFixed(1)} ${sy(Math.max(0, yMin)).toFixed(1)} L ${sx(pts[0].quantity).toFixed(1)} ${sy(Math.max(0, yMin)).toFixed(1)} Z`;
    const dx = sx(order.quantity), dy = sy(order.expectedProfit);
    const labelAnchor = dx > W * 0.78 ? 'end' : dx < W * 0.28 ? 'start' : 'middle';

    $('chart').innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <line class="axis" x1="${P.l}" y1="${H - P.b}" x2="${W - P.r}" y2="${H - P.b}"/>
        <line class="axis" x1="${P.l}" y1="${P.t}" x2="${P.l}" y2="${H - P.b}"/>
        <line class="zero" x1="${P.l}" y1="${sy(0)}" x2="${W - P.r}" y2="${sy(0)}"/>
        <path class="area" d="${area}" opacity="0.6"/>
        <path class="line" d="${path}"/>
        <circle class="dot" cx="${dx}" cy="${dy}" r="6"/>
        <text class="dot-label" x="${dx}" y="${dy - 14}" text-anchor="${labelAnchor}">Order ${units(order.quantity)} → ${money(order.expectedProfit)}</text>
        <text x="${P.l - 8}" y="${sy(yMax) + 4}" text-anchor="end">${money(yMax)}</text>
        <text x="${P.l - 8}" y="${sy(0) + 4}" text-anchor="end">$0</text>
        ${yMin < 0 ? `<text x="${P.l - 8}" y="${sy(yMin) + 4}" text-anchor="end">${money(yMin)}</text>` : ''}
        <text x="${P.l}" y="${H - 12}" text-anchor="start">0</text>
        <text x="${W - P.r}" y="${H - 12}" text-anchor="end">${units(xMax)} units</text>
        <text x="${(P.l + W - P.r) / 2}" y="${H - 12}" text-anchor="middle">How many you order</text>
      </svg>`;
  }

  // ---------------------------------------------------------------
  // Sales log
  // ---------------------------------------------------------------
  function renderLog() {
    const body = $('log-body');
    body.innerHTML = '';
    const rows = mySales.concat($('useSamples').checked ? SAMPLES : []);
    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'empty';
      td.textContent = 'No sales logged yet.';
      tr.appendChild(td);
      body.appendChild(tr);
      return;
    }
    for (const rec of rows) {
      const tr = document.createElement('tr');
      if (rec.source === 'sample') tr.className = 'sample';
      const predicted = Number.isFinite(rec.predicted) ? rec.predicted : F.baseDemand(rec.inputs).mean;
      const product = (F.PRODUCTS[rec.inputs && rec.inputs.productId] || F.PRODUCTS.custom).label;
      const cells = [
        (rec.source === 'sample' ? '(demo) ' : '') + (rec.label || 'Untitled sale'),
        product,
        units(predicted),
        units(rec.actualSold),
        rec.soldOut ? 'Yes' : 'No'
      ];
      for (const c of cells) {
        const td = document.createElement('td');
        td.textContent = c;
        tr.appendChild(td);
      }
      const td = document.createElement('td');
      if (rec.source !== 'sample') {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'del';
        del.title = 'Delete this sale';
        del.setAttribute('aria-label', 'Delete ' + (rec.label || 'sale'));
        del.textContent = '×';
        del.addEventListener('click', () => {
          mySales = mySales.filter((s) => s.id !== rec.id);
          save(STORAGE_KEY, mySales);
          renderLog();
          render();
        });
        td.appendChild(del);
      }
      tr.appendChild(td);
      body.appendChild(tr);
    }
  }

  $('log-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const lf = e.target;
    const actual = parseInt(lf.actualSold.value, 10);
    if (!Number.isFinite(actual) || actual < 0) { lf.actualSold.focus(); return; }
    const inputs = F.normalizeInputs(readForm());
    const predicted = F.forecast(inputs, history()).mean;
    mySales.unshift({
      id: 'sale-' + Date.now(),
      source: 'mine',
      label: lf.label.value.trim() || `${F.PRODUCTS[inputs.productId].label} sale`,
      inputs,
      predicted,
      actualSold: actual,
      soldOut: lf.soldOut.checked,
      loggedAt: new Date().toISOString()
    });
    save(STORAGE_KEY, mySales);
    lf.reset();
    renderLog();
    render();
  });

  $('export-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'FundCast', version: 1, sales: mySales }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'fundcast-sales.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('import-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const incoming = Array.isArray(data) ? data : data.sales;
      if (!Array.isArray(incoming)) throw new Error('No sales found');
      const ids = new Set(mySales.map((s) => s.id));
      for (const s of incoming) {
        if (s && s.inputs && Number.isFinite(s.actualSold) && !ids.has(s.id)) {
          mySales.push({ ...s, source: 'mine' });
        }
      }
      save(STORAGE_KEY, mySales);
      renderLog();
      render();
    } catch (err) {
      $('warning').hidden = false;
      $('warning').textContent = 'Could not import that file. It should be a FundCast export (.json).';
    }
    e.target.value = '';
  });

  // ---------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------
  form.productId.addEventListener('change', () => { applyProductDefaults(form.productId.value); render(); });
  form.presaleEnabled.addEventListener('change', () => { $('presale-fields').hidden = !form.presaleEnabled.checked; });
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  form.addEventListener('submit', (e) => e.preventDefault());
  $('useSamples').addEventListener('change', () => { renderLog(); render(); });
  $('reset-btn').addEventListener('click', () => { writeForm(DEFAULTS); render(); });

  // ---------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------
  const saved = load(FORM_KEY, null);
  writeForm(saved && F.PRODUCTS[saved.productId] ? { ...DEFAULTS, ...saved } : DEFAULTS);
  renderLog();
  render();
})();
