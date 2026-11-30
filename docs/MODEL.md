# How FundCast's model works

Everything lives in [`src/forecast.js`](../src/forecast.js). This page explains the logic in plain terms, with the formulas.

## 1. Starting forecast (the "prior")

Demand comes from two groups of buyers:

```
walk-up  = baseRate × hours × location × semesterTiming × day × weather × walkUpPromo × priceFactor
network  = members  × memberRate × semesterTiming × networkPromo × priceFactor
demand   = walk-up + network
```

| Factor | Meaning | Example values |
|---|---|---|
| `baseRate` | walk-up units per hour at a busy spot on a normal weekday | donut 22, pie 3, boba 12 |
| `memberRate` | units each member moves through friends/family | donut 1.2, pie 0.3 |
| `location` | foot traffic relative to Ho Plaza | Straight 0.9, Mann 0.75, pickup-only 0 |
| `semesterTiming` | time of semester | first weeks 1.15, prelim week 1.1, before break 0.7 |
| `day` | day of week | Tue/Wed 1.05, Fri 0.85, Sat 0.5 |
| `weather` | outdoor spots are hit harder | bad weather: 0.7 outdoor, 0.9 indoor |
| `promo` | additive lifts | everyone-sells-to-friends +40% to network sales |

**Price response** is linear around the item's typical price, using a price elasticity:

```
priceFactor = max(0.05, 1 + elasticity × (price / typicalPrice − 1))
```

For example, with an elasticity of −1.4, charging 10% more cuts demand by about 14%. A linear curve was chosen over a constant-elasticity curve because the latter recommends absurd prices far from the typical one.

> **All of these numbers are starting assumptions, not measured facts.** They exist to give a reasonable first answer. Calibration (step 2) is what makes the forecast accurate for a real club.

## 2. Learning from past sales (calibration)

For every logged sale, FundCast compares what actually sold with what the starting model would have predicted:

```
ratio = actualSold / predicted        (× 1.15 if the sale sold out, since true demand was higher)
ratio is clipped to [0.3, 3] so one weird sale can't dominate
```

The correction factor is a weighted average that starts anchored at 1.0:

```
factor = (3 × 1.0 + Σ wᵢ × ratioᵢ) / (3 + Σ wᵢ)
```

- The prior counts as 3 "average" sales, so a single sale can't swing everything.
- Your own sales have weight 1. Pooled sales from other clubs have weight 0.5.
- Sales of the same product count 1.5× more.

## 3. Uncertainty

Demand is modeled as Normal(mean, sd), with `sd = mean × cv`:

```
cv = max(0.15, 0.45 / sqrt(1 + effectiveSales / 4))
```

With no history, cv = 0.45 (very uncertain). As weighted history builds up, it shrinks toward 0.15. The app shows the 10th–90th percentile range (mean ± 1.28 sd).

## 4. Presale update

If a presale is running:

```
fraction        = daysElapsed / daysTotal
projectedPresale = presoldSoFar / fraction
impliedTotal    = projectedPresale / presaleShare     (presaleShare = expected % of sales from presale)
weight          = min(0.8, 0.8 × fraction^0.7)
mean            = (1 − weight) × prior + weight × impliedTotal
cv              = cv × (1 − 0.5 × weight)
mean            ≥ presoldSoFar                      (you must cover what's already sold)
```

The presale is trusted more as it runs, but never 100%, because presales often have a last-minute rush or stall.

## 5. How much to order: the newsvendor model

This is the textbook operations-management answer to "order once, sell once, leftovers are (mostly) worthless."

```
underage cost Cu = price − unitCost              (profit lost per missed sale)
overage cost  Co = unitCost − leftoverValue      (money lost per unsold unit)
critical ratio   = Cu / (Cu + Co)
target order     = mean + z(criticalRatio) × sd
```

Intuition: if you make $1.75 per donut sold and lose $1.25 per leftover, the critical ratio is 1.75 / 3.00 = 58%. So you should order enough to cover demand 58% of the time, which is a bit more than the average.

FundCast then checks whole vendor packs around the target (e.g., multiples of 12) and picks the one with the highest expected profit:

```
expectedSales  = E[min(Demand, Q)] = mean − sd × L(z),   L(z) = φ(z) − z(1 − Φ(z)),   z = (Q − mean)/sd
expectedProfit = price × expectedSales + leftoverValue × (Q − expectedSales) − unitCost × Q − fixedCosts
```

## 6. What price to charge

FundCast tries a grid of prices from 0.5× to 1.5× the typical price ($0.50 steps under $10, $1 steps above). For each price it re-runs steps 1–5 and keeps the one with the highest expected profit. The app only suggests a change if it's worth at least $5 or 3% more profit, and it says nothing once a presale has started, since buyers already paid the posted price.

Price effects are the least certain part of the model, so treat price suggestions as something to test, not a sure thing.

## Known limitations

- The starting assumptions are guesses for a Cornell-sized campus and need real data to be trustworthy.
- Demand is assumed to be Normal, which is fine for sales of more than about 20 units and rougher for very small ones.
- Items are forecast one at a time. Bundles and cross-selling aren't modeled yet.
- The "sold out" adjustment (×1.15) is a simple rule. A more rigorous version would model censored demand directly.
