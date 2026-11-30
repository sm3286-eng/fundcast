// Run with: npm test   (or: node --test tests/forecast.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/forecast.js');
const SAMPLES = require('../src/sample-data.js');

const base = {
  productId: 'donut', location: 'hoPlaza', hours: 3, dayOfWeek: 2,
  weekType: 'normal', weather: 'normal', members: 30,
  promos: { instagram: true }
};

test('normal distribution helpers are accurate', () => {
  assert.ok(Math.abs(F._math.normCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(F._math.normCdf(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(F._math.normInv(0.975) - 1.96) < 1e-3);
  assert.ok(Math.abs(F._math.normInv(0.5)) < 1e-9);
});

test('expected sales never exceed the order or the mean', () => {
  for (const Q of [0, 10, 50, 100, 500]) {
    const s = F._math.expectedSales(Q, 100, 30);
    assert.ok(s >= 0 && s <= Q && s <= 100 + 1e-9);
  }
});

test('more members and more hours mean more demand', () => {
  const a = F.baseDemand(base).mean;
  assert.ok(F.baseDemand({ ...base, members: 60 }).mean > a);
  assert.ok(F.baseDemand({ ...base, hours: 5 }).mean > a);
});

test('higher price lowers demand; bad weather lowers outdoor demand', () => {
  const a = F.baseDemand(base).mean;
  assert.ok(F.baseDemand({ ...base, price: 4 }).mean < a);
  assert.ok(F.baseDemand({ ...base, weather: 'bad' }).mean < a);
});

test('calibration moves toward what really happened', () => {
  const predicted = F.baseDemand(base).mean;
  const low = [1, 2, 3].map((i) => ({ id: 'l' + i, source: 'mine', inputs: base, actualSold: predicted * 0.5, soldOut: false }));
  const high = [1, 2, 3].map((i) => ({ id: 'h' + i, source: 'mine', inputs: base, actualSold: predicted * 1.5, soldOut: false }));
  assert.ok(F.calibrate(low, base).factor < 1);
  assert.ok(F.calibrate(high, base).factor > 1);
  assert.equal(F.calibrate([], base).factor, 1);
});

test('more history means less uncertainty', () => {
  const none = F.forecast(base, []);
  const some = F.forecast(base, SAMPLES);
  assert.ok(some.sd / some.mean < none.sd / none.mean);
});

test('order respects pack size and covers presold units', () => {
  const plan = F.plan({ ...base, packSize: 12 }, []);
  assert.equal(plan.order.quantity % 12, 0);

  const presale = F.plan({
    ...base, productId: 'pie', location: 'presaleOnly', hours: 0,
    presale: { enabled: true, sold: 40, daysElapsed: 4, daysTotal: 5, share: 1 }
  }, []);
  assert.ok(presale.order.quantity >= 40);
});

test('order beats both ordering nothing and ordering way too much', () => {
  const plan = F.plan(base, []);
  const econ = plan.inputs;
  const tiny = F.evaluateOrder(0, plan.forecast, econ).expectedProfit;
  const huge = F.evaluateOrder(plan.forecast.mean * 3, plan.forecast, econ).expectedProfit;
  assert.ok(plan.order.expectedProfit > tiny);
  assert.ok(plan.order.expectedProfit > huge);
});

test('cheap items with high margin get a bigger safety buffer', () => {
  const highMargin = F.plan({ ...base, unitCost: 0.5, price: 3, packSize: 1 }, []);
  const lowMargin = F.plan({ ...base, unitCost: 2.5, price: 3, packSize: 1 }, []);
  assert.ok(highMargin.order.quantity > lowMargin.order.quantity);
});

test('losing-money prices are flagged', () => {
  const plan = F.plan({ ...base, unitCost: 4, price: 3 }, []);
  assert.equal(plan.order.losingMoney, true);
});

test('price recommendation stays in a sensible range', () => {
  for (const productId of Object.keys(F.PRODUCTS)) {
    const p = F.PRODUCTS[productId];
    const rec = F.recommendPrice({ ...base, productId }, SAMPLES).best;
    const ref = p.refPrice || Math.max(1, p.unitCost * 2.5);
    assert.ok(rec.price >= ref * 0.5 && rec.price <= ref * 1.5, `${productId}: ${rec.price}`);
    assert.ok(rec.price > p.unitCost, `${productId} priced below cost`);
  }
});

test('demo data is labeled as made up', () => {
  assert.ok(SAMPLES.length > 0);
  for (const s of SAMPLES) {
    assert.equal(s.source, 'sample');
    assert.match(s.club, /^Demo Club/);
  }
});
