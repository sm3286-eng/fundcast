/*
 * FundCast forecasting engine
 * ---------------------------------------------------------------
 * Predicts demand for a one-off club fundraiser sale and recommends
 * how many units to order and what price to charge.
 *
 * Pipeline:
 *   1. baseDemand()   – rule-based prior from product, place, time, club size, promo
 *   2. calibrate()    – learns a correction factor from past sales (yours + pooled)
 *   3. forecast()     – combines prior, calibration and live presale numbers into
 *                       a demand distribution (mean + uncertainty)
 *   4. optimizeOrder()– newsvendor model: picks the order size that maximizes
 *                       expected profit, respecting vendor pack sizes
 *   5. recommendPrice() – tries a grid of prices and re-runs 3–4 for each
 *
 * Works in the browser (window.FundCast) and in Node (require()).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FundCast = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------
  // Assumptions (starting guesses – calibration corrects them over time)
  // ---------------------------------------------------------------

  // baseRate:   walk-up units per selling hour at a busy spot on a normal weekday
  // memberRate: units each club member moves through their own network (friends, family)
  // elasticity: % change in demand for a 1% change in price
  const PRODUCTS = {
    donut:       { label: 'Donut (single)',          unitCost: 1.25, price: 3,  salvage: 0,   packSize: 12, baseRate: 22, memberRate: 1.2,  elasticity: -1.4, refPrice: 3 },
    donutDozen:  { label: 'Donut box (dozen)',       unitCost: 9,    price: 18, salvage: 0,   packSize: 1,  baseRate: 4,  memberRate: 0.25, elasticity: -1.2, refPrice: 18 },
    pie:         { label: 'Whole pie',               unitCost: 9,    price: 20, salvage: 0,   packSize: 1,  baseRate: 3,  memberRate: 0.3,  elasticity: -1.1, refPrice: 20 },
    pretzelCup:  { label: 'Pretzel nugget cup',      unitCost: 2,    price: 5,  salvage: 0,   packSize: 1,  baseRate: 14, memberRate: 0.8,  elasticity: -1.3, refPrice: 5 },
    cookie:      { label: 'Cookie / baked good',     unitCost: 0.75, price: 2.5, salvage: 0,  packSize: 1,  baseRate: 20, memberRate: 1.0,  elasticity: -1.5, refPrice: 2.5 },
    boba:        { label: 'Boba / bubble tea',       unitCost: 2.5,  price: 6,  salvage: 0,   packSize: 1,  baseRate: 12, memberRate: 0.6,  elasticity: -1.3, refPrice: 6 },
    tshirt:      { label: 'Club T-shirt / merch',    unitCost: 8,    price: 20, salvage: 4,   packSize: 1,  baseRate: 2,  memberRate: 0.4,  elasticity: -0.9, refPrice: 20 },
    custom:      { label: 'Something else',          unitCost: 2,    price: 5,  salvage: 0,   packSize: 1,  baseRate: 10, memberRate: 0.6,  elasticity: -1.2, refPrice: null }
  };

  const LOCATIONS = {
    hoPlaza:     { label: 'Ho Plaza',                    mult: 1.0,  outdoor: true },
    straight:    { label: 'Willard Straight Hall',       mult: 0.9,  outdoor: false },
    duffield:    { label: 'Duffield Hall',               mult: 0.85, outdoor: false },
    mann:        { label: 'Mann Library',                mult: 0.75, outdoor: false },
    collegetown: { label: 'Collegetown',                 mult: 0.7,  outdoor: true },
    presaleOnly: { label: 'Presale / pickup only',       mult: 0,    outdoor: false }
  };

  const WEEK_TYPES = {
    normal:   { label: 'Normal week',             mult: 1.0 },
    start:    { label: 'First weeks of semester', mult: 1.15 },
    prelim:   { label: 'Prelim week',             mult: 1.1 },
    finals:   { label: 'Finals / study days',     mult: 0.9 },
    preBreak: { label: 'Right before a break',    mult: 0.7 }
  };

  // 0 = Sunday ... 6 = Saturday (matches JS Date.getDay())
  const DAYS = [
    { label: 'Sunday',    mult: 0.55 },
    { label: 'Monday',    mult: 1.0 },
    { label: 'Tuesday',   mult: 1.05 },
    { label: 'Wednesday', mult: 1.05 },
    { label: 'Thursday',  mult: 1.0 },
    { label: 'Friday',    mult: 0.85 },
    { label: 'Saturday',  mult: 0.5 }
  ];

  const WEATHER = {
    nice:   { label: 'Nice out',        outdoor: 1.1,  indoor: 1.0 },
    normal: { label: 'Typical Ithaca',  outdoor: 1.0,  indoor: 1.0 },
    bad:    { label: 'Cold / rain / snow', outdoor: 0.7, indoor: 0.9 }
  };

  // Promotion lifts: walk-up traffic vs. sales through members' networks
  const PROMOS = {
    instagram:    { label: 'Instagram posts / story',          walkUp: 0.08, network: 0.10 },
    groupme:      { label: 'GroupMe / group-chat blasts',      walkUp: 0.0,  network: 0.15 },
    flyers:       { label: 'Flyers / chalking',                walkUp: 0.07, network: 0.0 },
    memberQuota:  { label: 'Every member sells to friends',    walkUp: 0.0,  network: 0.40 }
  };

  const PRIOR_STRENGTH = 3;        // how many "average" sales the starting guess is worth
  const SAMPLE_WEIGHT = 0.5;       // pooled sales from other clubs count half as much as yours
  const SAME_PRODUCT_BONUS = 1.5;  // past sales of the same product count more
  const SOLD_OUT_UPLIFT = 1.15;    // if a sale sold out, real demand was higher than sales
  const BASE_CV = 0.45;            // uncertainty with no history (coefficient of variation)
  const MIN_CV = 0.15;

  // ---------------------------------------------------------------
  // Normal distribution helpers
  // ---------------------------------------------------------------
  function normPdf(z) {
    return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  }

  // Abramowitz & Stegun 7.1.26 erf approximation (error < 1.5e-7)
  function normCdf(z) {
    const x = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
  }

  // Acklam's inverse normal CDF approximation
  function normInv(p) {
    if (p <= 0) return -Infinity;
    if (p >= 1) return Infinity;
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pLow = 0.02425, pHigh = 1 - pLow;
    let q, r;
    if (p < pLow) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    if (p <= pHigh) {
      q = p - 0.5; r = q * q;
      return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }

  // Expected units sold when ordering Q and demand ~ Normal(mean, sd): E[min(D, Q)]
  function expectedSales(Q, mean, sd) {
    if (Q <= 0) return 0;
    if (sd <= 0) return Math.min(mean, Q);
    const z = (Q - mean) / sd;
    const loss = normPdf(z) - z * (1 - normCdf(z)); // standard normal loss function
    return Math.max(0, Math.min(Q, mean - sd * loss));
  }

  // ---------------------------------------------------------------
  // Input handling
  // ---------------------------------------------------------------
  const num = (v, fallback) => {
    const n = typeof v === 'string' ? parseFloat(v) : v;
    return Number.isFinite(n) ? n : fallback;
  };

  function normalizeInputs(raw) {
    const r = raw || {};
    const product = PRODUCTS[r.productId] ? r.productId : 'custom';
    const p = PRODUCTS[product];
    const presale = r.presale || {};
    const promos = r.promos || {};
    const unitCost = Math.max(0, num(r.unitCost, p.unitCost));
    return {
      productId: product,
      unitCost,
      price: Math.max(0, num(r.price, p.price)),
      // For a custom item, the "typical price" anchors the price-response curve
      refPrice: Math.max(0.01, num(r.refPrice, p.refPrice || Math.max(1, unitCost * 2.5))),
      salvage: Math.max(0, num(r.salvage, p.salvage)),
      packSize: Math.max(1, Math.round(num(r.packSize, p.packSize))),
      fixedCosts: Math.max(0, num(r.fixedCosts, 0)),
      location: LOCATIONS[r.location] ? r.location : 'hoPlaza',
      hours: Math.max(0, num(r.hours, 3)),
      dayOfWeek: Math.min(6, Math.max(0, Math.round(num(r.dayOfWeek, 2)))),
      weekType: WEEK_TYPES[r.weekType] ? r.weekType : 'normal',
      weather: WEATHER[r.weather] ? r.weather : 'normal',
      members: Math.max(0, Math.round(num(r.members, 30))),
      promos: {
        instagram: !!promos.instagram,
        groupme: !!promos.groupme,
        flyers: !!promos.flyers,
        memberQuota: !!promos.memberQuota
      },
      presale: {
        enabled: !!presale.enabled,
        sold: Math.max(0, Math.round(num(presale.sold, 0))),
        daysElapsed: Math.max(0, num(presale.daysElapsed, 0)),
        daysTotal: Math.max(0, num(presale.daysTotal, 0)),
        share: Math.min(1, Math.max(0.05, num(presale.share, 0.5)))
      }
    };
  }

  // ---------------------------------------------------------------
  // 1. Rule-based prior
  // ---------------------------------------------------------------
  function baseDemand(rawInputs) {
    const x = normalizeInputs(rawInputs);
    const product = PRODUCTS[x.productId];
    const loc = LOCATIONS[x.location];
    const week = WEEK_TYPES[x.weekType];
    const day = DAYS[x.dayOfWeek];
    const weather = WEATHER[x.weather];
    const refPrice = product.refPrice || x.refPrice;
    // Linear price response with the given elasticity at the typical price.
    // (Constant-elasticity curves give silly answers far from the usual price.)
    const priceFactor = Math.max(0.05, 1 + product.elasticity * (x.price / refPrice - 1));

    let walkUpPromo = 1, networkPromo = 1;
    for (const key of Object.keys(PROMOS)) {
      if (x.promos[key]) {
        walkUpPromo += PROMOS[key].walkUp;
        networkPromo += PROMOS[key].network;
      }
    }
    const weatherMult = loc.outdoor ? weather.outdoor : weather.indoor;

    const walkUp = product.baseRate * x.hours * loc.mult * week.mult * day.mult * weatherMult * walkUpPromo * priceFactor;
    const network = x.members * product.memberRate * week.mult * networkPromo * priceFactor;
    const mean = Math.max(0, walkUp + network);

    const drivers = [
      { label: `Walk-up traffic at ${loc.label} (${x.hours} hr)`, value: walkUp, kind: 'units' },
      { label: `Sales through ${x.members} members' networks`, value: network, kind: 'units' },
      { label: `${week.label}`, value: week.mult, kind: 'mult' },
      { label: `${day.label}`, value: day.mult, kind: 'mult', walkUpOnly: true },
      { label: `Weather: ${weather.label}`, value: weatherMult, kind: 'mult', walkUpOnly: true },
      { label: `Price $${x.price.toFixed(2)} vs. typical $${refPrice.toFixed(2)}`, value: priceFactor, kind: 'mult' },
      { label: 'Promotion (walk-up)', value: walkUpPromo, kind: 'mult', walkUpOnly: true },
      { label: 'Promotion (members\' networks)', value: networkPromo, kind: 'mult', networkOnly: true }
    ];

    return { mean, walkUp, network, priceFactor, inputs: x, drivers };
  }

  // ---------------------------------------------------------------
  // 2. Learn from past sales
  // ---------------------------------------------------------------
  // Each history record: { inputs, actualSold, soldOut, source: 'mine' | 'sample' }
  function calibrate(history, currentInputs) {
    const productId = currentInputs ? normalizeInputs(currentInputs).productId : null;
    let weightedSum = PRIOR_STRENGTH * 1;
    let weightTotal = PRIOR_STRENGTH;
    let used = 0;
    for (const rec of history || []) {
      if (!rec || !rec.inputs || !Number.isFinite(rec.actualSold)) continue;
      const predicted = baseDemand(rec.inputs).mean;
      if (predicted <= 0) continue;
      let ratio = rec.actualSold / predicted;
      if (rec.soldOut) ratio *= SOLD_OUT_UPLIFT;
      ratio = Math.min(3, Math.max(0.3, ratio));
      let w = rec.source === 'sample' ? SAMPLE_WEIGHT : 1;
      if (productId && normalizeInputs(rec.inputs).productId === productId) w *= SAME_PRODUCT_BONUS;
      weightedSum += w * ratio;
      weightTotal += w;
      used += 1;
    }
    return {
      factor: weightedSum / weightTotal,
      effectiveSales: weightTotal - PRIOR_STRENGTH,
      salesUsed: used
    };
  }

  // ---------------------------------------------------------------
  // 3. Demand distribution
  // ---------------------------------------------------------------
  // options.presalePrice: the price the presale has actually been running at.
  // When testing a different price, the presale pace is rescaled by the price response.
  function forecast(rawInputs, history, options) {
    const opts = options || {};
    const base = baseDemand(rawInputs);
    const x = base.inputs;
    const cal = calibrate(history, x);

    let mean = base.mean * cal.factor;
    let cv = Math.max(MIN_CV, BASE_CV / Math.sqrt(1 + cal.effectiveSales / 4));

    // Live presale update: extrapolate presale pace and blend with the prior
    let presaleInfo = null;
    const committed = x.presale.enabled ? x.presale.sold : 0;
    if (x.presale.enabled && x.presale.daysTotal > 0) {
      const fraction = Math.min(1, x.presale.daysElapsed / x.presale.daysTotal);
      if (fraction > 0) {
        const projectedPresale = x.presale.sold / fraction;
        let impliedTotal = projectedPresale / x.presale.share;
        if (Number.isFinite(opts.presalePrice) && Math.abs(opts.presalePrice - x.price) > 1e-9) {
          const observedFactor = baseDemand({ ...x, price: opts.presalePrice }).priceFactor;
          impliedTotal *= base.priceFactor / observedFactor;
        }
        const weight = Math.min(0.8, 0.8 * Math.pow(fraction, 0.7));
        const priorMean = mean;
        mean = (1 - weight) * priorMean + weight * impliedTotal;
        cv = Math.max(MIN_CV, cv * (1 - 0.5 * weight));
        presaleInfo = { fraction, projectedPresale, impliedTotal, weight, priorMean };
      }
    }
    mean = Math.max(mean, committed);
    const sd = mean * cv;

    return {
      mean,
      sd,
      low: Math.max(committed, mean - 1.2816 * sd),   // 10th percentile
      high: mean + 1.2816 * sd,                        // 90th percentile
      committed,
      calibration: cal,
      presale: presaleInfo,
      base,
      inputs: x
    };
  }

  // ---------------------------------------------------------------
  // 4. How much to order (newsvendor)
  // ---------------------------------------------------------------
  function evaluateOrder(Q, dist, econ) {
    const sales = expectedSales(Q, dist.mean, dist.sd);
    const leftover = Math.max(0, Q - sales);
    const revenue = econ.price * sales;
    const profit = revenue + econ.salvage * leftover - econ.unitCost * Q - econ.fixedCosts;
    const selloutChance = dist.sd > 0 ? 1 - normCdf((Q - dist.mean) / dist.sd) : (Q <= dist.mean ? 1 : 0);
    return {
      quantity: Q,
      expectedSales: sales,
      expectedLeftover: leftover,
      expectedLostSales: Math.max(0, dist.mean - sales),
      expectedRevenue: revenue,
      expectedProfit: profit,
      selloutChance
    };
  }

  function optimizeOrder(dist, rawEcon) {
    const econ = {
      price: rawEcon.price,
      unitCost: rawEcon.unitCost,
      salvage: Math.min(rawEcon.salvage || 0, rawEcon.unitCost),
      packSize: Math.max(1, rawEcon.packSize || 1),
      fixedCosts: rawEcon.fixedCosts || 0
    };
    const underage = econ.price - econ.unitCost;          // profit lost per missed sale
    const overage = Math.max(0.01, econ.unitCost - econ.salvage); // money lost per leftover
    const minQ = Math.ceil(dist.committed / econ.packSize) * econ.packSize;

    if (underage <= 0) {
      const res = evaluateOrder(minQ, dist, econ);
      return { ...res, criticalRatio: 0, losingMoney: true, packs: minQ / econ.packSize, packSize: econ.packSize };
    }

    const criticalRatio = Math.min(0.99, Math.max(0.01, underage / (underage + overage)));
    const target = Math.max(0, dist.mean + normInv(criticalRatio) * dist.sd);

    // Check whole-pack options around the target and pick the most profitable
    const center = Math.round(target / econ.packSize);
    let best = null;
    for (let k = Math.max(0, center - 2); k <= center + 2; k++) {
      const Q = Math.max(minQ, k * econ.packSize);
      const res = evaluateOrder(Q, dist, econ);
      if (!best || res.expectedProfit > best.expectedProfit + 1e-9) best = res;
    }
    return { ...best, criticalRatio, unconstrainedTarget: target, losingMoney: false, packs: best.quantity / econ.packSize, packSize: econ.packSize };
  }

  function profitCurve(dist, rawEcon, points = 40) {
    const econ = { ...rawEcon, salvage: Math.min(rawEcon.salvage || 0, rawEcon.unitCost), fixedCosts: rawEcon.fixedCosts || 0 };
    const maxQ = Math.max(10, Math.ceil(dist.mean + 3 * dist.sd));
    const step = Math.max(1, Math.round(maxQ / points));
    const out = [];
    for (let Q = 0; Q <= maxQ; Q += step) out.push(evaluateOrder(Q, dist, econ));
    return out;
  }

  // ---------------------------------------------------------------
  // 5. What price to charge
  // ---------------------------------------------------------------
  function priceGrid(refPrice, unitCost) {
    const step = refPrice < 10 ? 0.5 : 1;
    const lo = Math.max(step, Math.ceil(Math.max(unitCost * 1.05, refPrice * 0.5) / step) * step);
    const hi = Math.max(lo, Math.floor((refPrice * 1.5) / step) * step);
    const prices = [];
    for (let p = lo; p <= hi + 1e-9; p += step) prices.push(Math.round(p * 100) / 100);
    return prices;
  }

  function recommendPrice(rawInputs, history) {
    const x = normalizeInputs(rawInputs);
    const refPrice = PRODUCTS[x.productId].refPrice || x.refPrice;
    const results = priceGrid(refPrice, x.unitCost).map((price) => {
      const dist = forecast({ ...x, price }, history, { presalePrice: x.price });
      const order = optimizeOrder(dist, { ...x, price });
      return { price, quantity: order.quantity, expectedProfit: order.expectedProfit, expectedSales: order.expectedSales };
    });
    const best = results.reduce((a, b) => (b.expectedProfit > a.expectedProfit ? b : a), results[0]);
    return { best, options: results };
  }

  // ---------------------------------------------------------------
  // One call that does everything
  // ---------------------------------------------------------------
  function plan(rawInputs, history) {
    const x = normalizeInputs(rawInputs);
    const dist = forecast(x, history);
    const order = optimizeOrder(dist, x);
    const pricing = recommendPrice(x, history);
    const curve = profitCurve(dist, x);
    return { inputs: x, forecast: dist, order, pricing, curve };
  }

  return {
    PRODUCTS, LOCATIONS, WEEK_TYPES, DAYS, WEATHER, PROMOS,
    normalizeInputs, baseDemand, calibrate, forecast,
    evaluateOrder, optimizeOrder, profitCurve, priceGrid, recommendPrice, plan,
    _math: { normPdf, normCdf, normInv, expectedSales }
  };
});
