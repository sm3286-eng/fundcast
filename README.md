# FundCast 🍩📈

**Know how much to order before your club fundraiser.**

FundCast forecasts demand for student club fundraisers like donut sales, pie presales, bake sales, and merch drops. It tells you **how many units to order** and **what price to charge** so you don't sell out in 20 minutes or end up eating 80 leftover donuts.

![FundCast screenshot](docs/screenshot.png)

---

## The problem

Every club fundraiser starts with a guess: *"How many should we order?"*

- **Order too few** and you sell out early, leaving money on the table.
- **Order too many** and the leftovers come out of your profit (or end up in the trash).

Clubs run these sales a few times a year, leadership changes every year, and nobody writes down what happened last time. So every sale is a fresh guess.

Fundraising platforms like Zeffy, RallyUp, and Givebutter help clubs **collect** money. **FundCast helps them not lose it.**

## What it does

1. **Forecasts demand** from what you're selling, where, when, the time of semester, the weather, your club size, and how you're promoting.
2. **Recommends an order quantity** that maximizes expected profit, rounded to your vendor's pack size (e.g., donuts by the dozen).
3. **Suggests a better price** when one would earn more.
4. **Updates live during a presale.** Enter how many you've presold so far and it re-forecasts from your actual pace.
5. **Learns from past sales.** Log what actually sold after each fundraiser, and FundCast corrects its assumptions for your club. It can also pool sales across clubs, so a new club benefits from everyone else's history.
6. **Explains itself.** A "Why this number?" panel shows every factor behind the forecast.

## Try it

**Option A: just open it**
Download or clone this repo and double-click `index.html`. No install, no account, no internet needed.

**Option B: live link (GitHub Pages)**
In this repo on GitHub, go to **Settings → Pages → Build and deployment**, set **Source** to *Deploy from a branch*, choose **`main`** and **`/ (root)`**, and click **Save**. In a minute or two your site will be at:

```
https://<your-github-username>.github.io/fundcast/
```

## How it works

```
 Sale details ──► 1. Starting forecast ──► 2. Learn from past sales ──► 3. Presale update
                    (rules of thumb)         (calibration factor)          (live pace)
                                                                                │
                                                                                ▼
                   5. Best price  ◄────────────  4. Best order quantity  ◄── Demand range
                   (tries a grid)               (newsvendor model)         (mean ± uncertainty)
```

- **Starting forecast:** walk-up traffic (busy spot × hours × day × semester timing × weather) plus sales through members' own networks (friends, roommates, family).
- **Learning:** compares past predictions with actual results and builds a weighted correction factor. Your own sales count more than pooled ones. Sales that sold out are adjusted upward, since true demand was higher than what you sold. More history also narrows the uncertainty range.
- **Presale update:** projects your presale pace to the end of the presale and blends it with the starting forecast, trusting the presale more as it goes on.
- **Order quantity:** uses the classic **newsvendor model** from operations management. The optimal order is the point where the chance of selling out equals *profit per unit ÷ (profit per unit + loss per leftover)*. High-margin items get a bigger safety buffer.
- **Price:** re-runs the whole forecast at a range of prices and picks the most profitable. After a presale has started, the price is locked.

Full details, formulas, and assumptions: **[docs/MODEL.md](docs/MODEL.md)**

## Project structure

```
fundcast/
├── index.html            # The app (open this)
├── src/
│   ├── forecast.js       # Forecasting engine (works in browser + Node)
│   ├── app.js            # UI: form, results, chart, sales log
│   ├── sample-data.js    # Made-up demo sales from fictional clubs
│   └── styles.css
├── tests/
│   └── forecast.test.js  # Unit tests for the model
├── docs/
│   ├── MODEL.md          # How the math works
│   └── screenshot.png
└── package.json
```

No frameworks, no build step, no dependencies. It's plain HTML, CSS, and JavaScript.

## Run the tests

Requires [Node.js](https://nodejs.org) 18 or newer:

```bash
npm test
```

## Important notes

- **Starting assumptions are educated guesses.** Things like walk-up traffic per hour at Ho Plaza and how much prelim week boosts sales are rough starting points. They're meant to be corrected by real logged sales, so the more you log, the better it gets.
- **The demo data is fictional.** The "Demo Club A–F" sales exist only so the learning feature has something to show on first launch. Turn them off with the checkbox once your club has real data.
- **Your data stays in your browser.** Logged sales are saved locally (localStorage). Use **Export** to back them up or share them with next year's treasurer.

## Roadmap

- [ ] Shared, opt-in sales database so clubs across campus can pool history
- [ ] Pull real presale numbers automatically from Google Forms, Venmo, or a payment platform
- [ ] Weather forecast lookup for the sale date
- [ ] Multi-product sales (e.g., donuts **and** coffee at one table)
- [ ] Post-sale report: "you left $X on the table" or "you wasted $Y"
- [ ] Pilot with a few Cornell clubs and measure forecast accuracy

## About

Built by **Soha Mahapatra** (Cornell, Dyson '30) after a club fundraiser fell short of its goal and the next one had to be planned from scratch.

Licensed under the [MIT License](LICENSE).
