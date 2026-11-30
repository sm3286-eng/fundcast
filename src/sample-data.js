/*
 * DEMO DATA – MADE UP.
 * These are fictional sales from imaginary clubs ("Demo Club A", etc.).
 * They exist only so the "learn from past sales" feature has something to
 * work with on first launch. Turn them off in the app once your own club
 * has logged a few real sales.
 */
(function (root) {
  const SAMPLE_SALES = [
    {
      "id": "sample-1",
      "source": "sample",
      "club": "Demo Club A",
      "label": "Demo Club A: Donut (single)",
      "inputs": {
        "productId": "donut",
        "unitCost": 1.25,
        "price": 3,
        "salvage": 0,
        "packSize": 12,
        "fixedCosts": 0,
        "location": "hoPlaza",
        "hours": 3,
        "dayOfWeek": 2,
        "weekType": "prelim",
        "weather": "normal",
        "members": 40,
        "promos": {
          "instagram": 1,
          "groupme": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 136,
      "soldOut": false
    },
    {
      "id": "sample-2",
      "source": "sample",
      "club": "Demo Club A",
      "label": "Demo Club A: Donut (single)",
      "inputs": {
        "productId": "donut",
        "unitCost": 1.25,
        "price": 3,
        "salvage": 0,
        "packSize": 12,
        "fixedCosts": 0,
        "location": "straight",
        "hours": 2,
        "dayOfWeek": 4,
        "weekType": "normal",
        "weather": "bad",
        "members": 40,
        "promos": {
          "instagram": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 78,
      "soldOut": true
    },
    {
      "id": "sample-3",
      "source": "sample",
      "club": "Demo Club B",
      "label": "Demo Club B: Whole pie",
      "inputs": {
        "productId": "pie",
        "unitCost": 9,
        "price": 20,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "presaleOnly",
        "hours": 0,
        "dayOfWeek": 3,
        "weekType": "preBreak",
        "weather": "normal",
        "members": 55,
        "promos": {
          "groupme": 1,
          "memberQuota": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 20,
      "soldOut": false
    },
    {
      "id": "sample-4",
      "source": "sample",
      "club": "Demo Club B",
      "label": "Demo Club B: Pretzel nugget cup",
      "inputs": {
        "productId": "pretzelCup",
        "unitCost": 2,
        "price": 5,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "duffield",
        "hours": 3,
        "dayOfWeek": 1,
        "weekType": "normal",
        "weather": "normal",
        "members": 55,
        "promos": {
          "instagram": 1,
          "flyers": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 79,
      "soldOut": false
    },
    {
      "id": "sample-5",
      "source": "sample",
      "club": "Demo Club C",
      "label": "Demo Club C: Cookie / baked good",
      "inputs": {
        "productId": "cookie",
        "unitCost": 0.75,
        "price": 2.5,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "mann",
        "hours": 4,
        "dayOfWeek": 3,
        "weekType": "finals",
        "weather": "bad",
        "members": 25,
        "promos": {
          "flyers": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 73,
      "soldOut": false
    },
    {
      "id": "sample-6",
      "source": "sample",
      "club": "Demo Club C",
      "label": "Demo Club C: Boba / bubble tea",
      "inputs": {
        "productId": "boba",
        "unitCost": 2.5,
        "price": 6,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "hoPlaza",
        "hours": 3,
        "dayOfWeek": 2,
        "weekType": "start",
        "weather": "nice",
        "members": 25,
        "promos": {
          "instagram": 1,
          "groupme": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 86,
      "soldOut": true
    },
    {
      "id": "sample-7",
      "source": "sample",
      "club": "Demo Club D",
      "label": "Demo Club D: Club T-shirt / merch",
      "inputs": {
        "productId": "tshirt",
        "unitCost": 8,
        "price": 20,
        "salvage": 4,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "hoPlaza",
        "hours": 2,
        "dayOfWeek": 3,
        "weekType": "start",
        "weather": "nice",
        "members": 70,
        "promos": {
          "instagram": 1,
          "memberQuota": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 43,
      "soldOut": false
    },
    {
      "id": "sample-8",
      "source": "sample",
      "club": "Demo Club D",
      "label": "Demo Club D: Donut box (dozen)",
      "inputs": {
        "productId": "donutDozen",
        "unitCost": 9,
        "price": 18,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "presaleOnly",
        "hours": 0,
        "dayOfWeek": 5,
        "weekType": "normal",
        "weather": "normal",
        "members": 70,
        "promos": {
          "groupme": 1,
          "memberQuota": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 24,
      "soldOut": false
    },
    {
      "id": "sample-9",
      "source": "sample",
      "club": "Demo Club E",
      "label": "Demo Club E: Donut (single)",
      "inputs": {
        "productId": "donut",
        "unitCost": 1.25,
        "price": 3,
        "salvage": 0,
        "packSize": 12,
        "fixedCosts": 0,
        "location": "collegetown",
        "hours": 3,
        "dayOfWeek": 5,
        "weekType": "normal",
        "weather": "bad",
        "members": 30,
        "promos": {},
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 48,
      "soldOut": false
    },
    {
      "id": "sample-10",
      "source": "sample",
      "club": "Demo Club E",
      "label": "Demo Club E: Cookie / baked good",
      "inputs": {
        "productId": "cookie",
        "unitCost": 0.75,
        "price": 2.5,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "straight",
        "hours": 3,
        "dayOfWeek": 1,
        "weekType": "prelim",
        "weather": "normal",
        "members": 30,
        "promos": {
          "instagram": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 105,
      "soldOut": true
    },
    {
      "id": "sample-11",
      "source": "sample",
      "club": "Demo Club F",
      "label": "Demo Club F: Pretzel nugget cup",
      "inputs": {
        "productId": "pretzelCup",
        "unitCost": 2,
        "price": 5,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "hoPlaza",
        "hours": 4,
        "dayOfWeek": 4,
        "weekType": "normal",
        "weather": "nice",
        "members": 45,
        "promos": {
          "instagram": 1,
          "groupme": 1,
          "flyers": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 112,
      "soldOut": false
    },
    {
      "id": "sample-12",
      "source": "sample",
      "club": "Demo Club F",
      "label": "Demo Club F: Whole pie",
      "inputs": {
        "productId": "pie",
        "unitCost": 9,
        "price": 20,
        "salvage": 0,
        "packSize": 1,
        "fixedCosts": 0,
        "location": "straight",
        "hours": 2,
        "dayOfWeek": 2,
        "weekType": "preBreak",
        "weather": "normal",
        "members": 45,
        "promos": {
          "memberQuota": 1
        },
        "presale": {
          "enabled": false
        }
      },
      "actualSold": 15,
      "soldOut": false
    }
  ];
  if (typeof module === 'object' && module.exports) module.exports = SAMPLE_SALES;
  else root.FUNDCAST_SAMPLE_SALES = SAMPLE_SALES;
})(typeof self !== 'undefined' ? self : this);
