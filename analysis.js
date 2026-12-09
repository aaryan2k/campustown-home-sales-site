/*
 * Loads data/college_town_home_sales.csv and computes the answers to Q1 to Q6.
 * No DOM code in this file. Every number on the site comes from these functions.
 *
 * Rules (from the project brief):
 *  - A "valid price" is a sale_price from $10,000 to $5,000,000, inclusive.
 *  - City means city and state together, e.g. "Champaign, IL". Campus area means the university column.
 *  - Days on market = contract_date minus list_date, in days. Only rows with both dates.
 *  - Year comes from sale_date.
 *  - Medians unless a question asks for a mean. Blank dates and blank values are never zero.
 */
(function (global) {
  "use strict";

  var CSV_URL = "data/college_town_home_sales.csv";
  var PRICE_MIN = 10000;
  var PRICE_MAX = 5000000;
  var DAY_MS = 24 * 60 * 60 * 1000;

  // Minimal CSV reader: quoted fields, commas inside quotes, and "" escapes.
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (inQuotes) {
        if (c === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i++; }
          else { inQuotes = false; }
        } else {
          field += c;
        }
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(field);
        field = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && text.charAt(i + 1) === "\n") { i++; }
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += c;
      }
    }
    if (field !== "" || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  // Dates are YYYY-MM-DD text. Returns milliseconds (UTC midnight) or null.
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((s || "").trim());
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }

  function parseWhole(s) {
    var t = (s || "").trim();
    return /^-?\d+$/.test(t) ? parseInt(t, 10) : null;
  }

  function parseNumber(s) {
    var t = (s || "").trim();
    return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
  }

  // Turns the CSV text into one object per row. Only the fields the site uses are kept.
  function toRows(text) {
    var table = parseCSV(text.replace(/^﻿/, ""));
    var header = table[0];

    function col(name) {
      var i = header.indexOf(name);
      if (i < 0) { throw new Error("The data file has no " + name + " column."); }
      return i;
    }

    var idx = {
      city: col("city"),
      state: col("state"),
      campus: col("university"),
      price: col("sale_price"),
      saleDate: col("sale_date"),
      listDate: col("list_date"),
      contractDate: col("contract_date"),
      tax: col("tax_annual_amount"),
      beds: col("beds"),
      miles: col("miles_to_campus"),
      living: col("living_area_sqft"),
      garage: col("has_garage"),
      basement: col("has_basement"),
      fireplace: col("has_fireplace"),
      lat: col("latitude"),
      lon: col("longitude")
    };

    var rows = [];
    for (var r = 1; r < table.length; r++) {
      var f = table[r];
      if (f.length < header.length) { continue; }

      var price = parseWhole(f[idx.price]);
      var saleMs = parseDate(f[idx.saleDate]);
      var listMs = parseDate(f[idx.listDate]);
      var contractMs = parseDate(f[idx.contractDate]);
      var tax = parseNumber(f[idx.tax]);

      rows.push({
        city: f[idx.city].trim() + ", " + f[idx.state].trim(),
        campus: f[idx.campus].trim(),
        price: price,
        year: saleMs === null ? null : new Date(saleMs).getUTCFullYear(),
        month: saleMs === null ? null : new Date(saleMs).getUTCMonth() + 1,
        daysOnMarket: (listMs !== null && contractMs !== null) ? Math.round((contractMs - listMs) / DAY_MS) : null,
        tax: tax,
        beds: parseWhole(f[idx.beds]),
        miles: parseNumber(f[idx.miles]),
        living: parseWhole(f[idx.living]),
        garage: parseWhole(f[idx.garage]),
        basement: parseWhole(f[idx.basement]),
        fireplace: parseWhole(f[idx.fireplace]),
        lat: parseNumber(f[idx.lat]),
        lon: parseNumber(f[idx.lon]),
        valid: price !== null && price >= PRICE_MIN && price <= PRICE_MAX
      });
    }
    return rows;
  }

  function median(values) {
    var s = values.slice().sort(function (a, b) { return a - b; });
    var n = s.length;
    var mid = Math.floor(n / 2);
    return n % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function mean(values) {
    var sum = 0;
    for (var i = 0; i < values.length; i++) { sum += values[i]; }
    return sum / values.length;
  }

  // Groups rows by a key. Rows whose key is null are skipped. Keys keep their first-seen order.
  function groupBy(rows, keyOf) {
    var groups = {};
    var keys = [];
    rows.forEach(function (row) {
      var key = keyOf(row);
      if (key === null) { return; }
      if (!groups[key]) { groups[key] = []; keys.push(key); }
      groups[key].push(row);
    });
    return { keys: keys, groups: groups };
  }

  // Returns the items that share the highest value (ties included).
  function topTied(items, valueOf) {
    var best = Math.max.apply(null, items.map(valueOf));
    return items.filter(function (it) { return valueOf(it) === best; });
  }

  function bottomTied(items, valueOf) {
    var best = Math.min.apply(null, items.map(valueOf));
    return items.filter(function (it) { return valueOf(it) === best; });
  }

  // Competition ranking, highest value first: 1 is the highest, and equal values share a rank.
  function rankHighestFirst(items, valueOf) {
    return items.map(function (it) {
      var higher = items.filter(function (o) { return valueOf(o) > valueOf(it); }).length;
      return higher + 1;
    });
  }

  // Q1. Which city has the highest median sale price? Valid prices only.
  function q1(rows) {
    var valid = rows.filter(function (r) { return r.valid; });
    var g = groupBy(valid, function (r) { return r.city; });
    var items = g.keys.map(function (city) {
      var prices = g.groups[city].map(function (r) { return r.price; });
      return { city: city, median: median(prices), n: prices.length };
    });
    items.sort(function (a, b) { return b.median - a.median || a.city.localeCompare(b.city); });
    return { items: items, top: topTied(items, function (it) { return it.median; }) };
  }

  // Q2. Using all rows (no price rule), which city's mean is furthest above its median, as a percent of the median?
  function q2(rows) {
    var all = rows.filter(function (r) { return r.price !== null; });
    var g = groupBy(all, function (r) { return r.city; });
    var items = g.keys.map(function (city) {
      var prices = g.groups[city].map(function (r) { return r.price; });
      var m = mean(prices);
      var med = median(prices);
      var over5m = prices.filter(function (p) { return p > PRICE_MAX; });
      var within = prices.filter(function (p) { return p <= PRICE_MAX; });
      return {
        city: city,
        n: prices.length,
        mean: m,
        median: med,
        gap: (m - med) / med * 100,
        maxPrice: Math.max.apply(null, prices),
        overMax: over5m.length,
        // The gap if the sales above $5,000,000 were removed. Used only to explain the gap.
        gapWithoutOverMax: within.length ? (mean(within) - median(within)) / median(within) * 100 : null
      };
    });
    items.sort(function (a, b) { return b.gap - a.gap || a.city.localeCompare(b.city); });
    return { items: items, top: topTied(items, function (it) { return it.gap; }) };
  }

  // Q3. Rank cities by mean sale price, once with all rows and once with valid prices. Rank 1 is the highest mean.
  function q3(rows) {
    var all = rows.filter(function (r) { return r.price !== null; });
    var valid = all.filter(function (r) { return r.valid; });

    var gAll = groupBy(all, function (r) { return r.city; });
    var gValid = groupBy(valid, function (r) { return r.city; });

    var base = gAll.keys.map(function (city) {
      var pricesAll = gAll.groups[city].map(function (r) { return r.price; });
      var pricesValid = gValid.groups[city].map(function (r) { return r.price; });
      return { city: city, meanAll: mean(pricesAll), meanValid: mean(pricesValid), nAll: pricesAll.length, nValid: pricesValid.length };
    });

    var rankAll = rankHighestFirst(base, function (it) { return it.meanAll; });
    var rankValid = rankHighestFirst(base, function (it) { return it.meanValid; });
    base.forEach(function (it, i) {
      it.rankAll = rankAll[i];
      it.rankValid = rankValid[i];
      // Positive means the city is higher in the valid-price ranking than in the all-rows ranking.
      it.places = it.rankAll - it.rankValid;
    });

    base.sort(function (a, b) { return a.rankAll - b.rankAll || a.city.localeCompare(b.city); });
    return {
      items: base,
      changed: base.filter(function (it) { return it.places !== 0; })
    };
  }

  // Q4. For each campus area, percent change in median sale price from 2024 to 2025 (valid prices).
  function q4(rows) {
    var valid = rows.filter(function (r) { return r.valid && (r.year === 2024 || r.year === 2025); });
    var g = groupBy(valid, function (r) { return r.campus; });
    var items = g.keys.map(function (campus) {
      var p24 = g.groups[campus].filter(function (r) { return r.year === 2024; }).map(function (r) { return r.price; });
      var p25 = g.groups[campus].filter(function (r) { return r.year === 2025; }).map(function (r) { return r.price; });
      var m24 = p24.length ? median(p24) : null;
      var m25 = p25.length ? median(p25) : null;
      return {
        campus: campus,
        median2024: m24,
        median2025: m25,
        n2024: p24.length,
        n2025: p25.length,
        pct: (m24 && m25) ? (m25 - m24) / m24 * 100 : null
      };
    }).filter(function (it) { return it.pct !== null; });
    items.sort(function (a, b) { return b.pct - a.pct || a.campus.localeCompare(b.campus); });
    return {
      items: items,
      largestIncrease: topTied(items, function (it) { return it.pct; }),
      decreases: items.filter(function (it) { return it.pct < 0; })
    };
  }

  // Q5. For each campus area, median days on market (contract minus list). Valid prices, rows with both dates.
  function q5(rows) {
    var usable = rows.filter(function (r) { return r.valid && r.daysOnMarket !== null; });
    var g = groupBy(usable, function (r) { return r.campus; });
    var items = g.keys.map(function (campus) {
      var days = g.groups[campus].map(function (r) { return r.daysOnMarket; });
      return { campus: campus, median: median(days), n: days.length };
    });
    items.sort(function (a, b) { return b.median - a.median || a.campus.localeCompare(b.campus); });
    return {
      items: items,
      slowest: topTied(items, function (it) { return it.median; }),
      fastest: bottomTied(items, function (it) { return it.median; })
    };
  }

  // Q6. For each campus area, total annual property tax as a percent of total sale price.
  // Valid prices, and tax greater than 0 and less than 10% of the sale price.
  function q6(rows) {
    var usable = rows.filter(function (r) {
      return r.valid && r.tax !== null && r.tax > 0 && r.tax < 0.1 * r.price;
    });
    var g = groupBy(usable, function (r) { return r.campus; });
    var items = g.keys.map(function (campus) {
      var taxSum = 0;
      var priceSum = 0;
      g.groups[campus].forEach(function (r) { taxSum += r.tax; priceSum += r.price; });
      return { campus: campus, taxSum: taxSum, priceSum: priceSum, n: g.groups[campus].length, pct: taxSum / priceSum * 100 };
    });
    items.sort(function (a, b) { return b.pct - a.pct || a.campus.localeCompare(b.campus); });
    return {
      items: items,
      highest: topTied(items, function (it) { return it.pct; }),
      lowest: bottomTied(items, function (it) { return it.pct; })
    };
  }

  function citiesOf(rows) {
    return groupBy(rows, function (r) { return r.city; }).keys.slice().sort(function (a, b) { return a.localeCompare(b); });
  }

  // Q7. For exactly `bedrooms` bedrooms, which city has the lowest median sale price? Valid prices.
  // Every city is listed; a city with no matching sales has n = 0 and no median.
  function q7(rows, bedrooms) {
    var usable = rows.filter(function (r) { return r.valid && r.beds === bedrooms; });
    var g = groupBy(usable, function (r) { return r.city; });
    var items = citiesOf(rows).map(function (city) {
      var prices = (g.groups[city] || []).map(function (r) { return r.price; });
      return { city: city, n: prices.length, median: prices.length ? median(prices) : null };
    });
    var withSales = items.filter(function (it) { return it.n > 0; });
    items.sort(function (a, b) {
      if (a.median === null) { return 1; }
      if (b.median === null) { return -1; }
      return a.median - b.median || a.city.localeCompare(b.city);
    });
    return {
      items: items,
      lowest: withSales.length ? bottomTied(withSales, function (it) { return it.median; }) : []
    };
  }

  // Q8. For a price range, which city has the shortest median days on market?
  // The range is inclusive. The valid-price rule still applies, so the range is clipped to $10,000 to $5,000,000.
  // Rows need both dates.
  function q8(rows, minPrice, maxPrice) {
    var lo = Math.max(minPrice, PRICE_MIN);
    var hi = Math.min(maxPrice, PRICE_MAX);
    var usable = rows.filter(function (r) {
      return r.price !== null && r.price >= lo && r.price <= hi && r.daysOnMarket !== null;
    });
    var g = groupBy(usable, function (r) { return r.city; });
    var items = citiesOf(rows).map(function (city) {
      var days = (g.groups[city] || []).map(function (r) { return r.daysOnMarket; });
      return { city: city, n: days.length, median: days.length ? median(days) : null };
    });
    var withSales = items.filter(function (it) { return it.n > 0; });
    items.sort(function (a, b) {
      if (a.median === null) { return 1; }
      if (b.median === null) { return -1; }
      return a.median - b.median || a.city.localeCompare(b.city);
    });
    return {
      items: items,
      clippedLow: lo,
      clippedHigh: hi,
      shortest: withSales.length ? bottomTied(withSales, function (it) { return it.median; }) : []
    };
  }

  // Q9. For a city and year, how many sales in each month? All rows with a sale date (no price rule).
  function q9(rows, city, year) {
    var counts = [];
    for (var m = 1; m <= 12; m++) { counts.push(0); }
    rows.forEach(function (r) {
      if (r.city === city && r.year === year && r.month !== null) { counts[r.month - 1]++; }
    });
    var total = counts.reduce(function (a, b) { return a + b; }, 0);
    var best = Math.max.apply(null, counts);
    var topMonths = [];
    if (total > 0) {
      counts.forEach(function (c, i) { if (c === best) { topMonths.push(i + 1); } });
    }
    return { counts: counts, total: total, topMonths: topMonths };
  }

  // Q10. For a campus area, maximum budget and minimum bedrooms, what is the median distance to campus?
  // Valid prices, capped at the budget (inclusive). Beds at or above the minimum (inclusive).
  function q10(rows, campus, maxBudget, minBeds) {
    var usable = rows.filter(function (r) {
      return r.valid && r.campus === campus && r.price <= maxBudget &&
        r.beds !== null && r.beds >= minBeds && r.miles !== null;
    });
    var miles = usable.map(function (r) { return r.miles; });
    return {
      n: usable.length,
      median: usable.length ? median(miles) : null,
      miles: miles
    };
  }

  /*
   * Explore filters. f has these fields; null means "no filter":
   *   campus, city (strings), year (number), bedsMin and bedsMax (whole numbers, inclusive),
   *   minPrice and maxPrice (dollars, inclusive, clipped to the valid-price rule),
   *   areaMin and areaMax (sq ft), milesMin and milesMax (miles), all inclusive. A narrowed area or distance
   *   range leaves out rows whose value is blank (and, for area, 0).
   *   garage, basement, fireplace: "yes", "no", "unknown" (blank), or null for any.
   */
  function passesFilters(r, f) {
    if (!r.valid) { return false; }
    if (f.campus && r.campus !== f.campus) { return false; }
    if (f.city && r.city !== f.city) { return false; }
    if (f.year !== null && f.year !== undefined && r.year !== f.year) { return false; }
    if (f.bedsMin !== null && f.bedsMin !== undefined && (r.beds === null || r.beds < f.bedsMin)) { return false; }
    if (f.bedsMax !== null && f.bedsMax !== undefined && (r.beds === null || r.beds > f.bedsMax)) { return false; }

    var lo = Math.max(f.minPrice === null || f.minPrice === undefined ? PRICE_MIN : f.minPrice, PRICE_MIN);
    var hi = Math.min(f.maxPrice === null || f.maxPrice === undefined ? PRICE_MAX : f.maxPrice, PRICE_MAX);
    if (r.price < lo || r.price > hi) { return false; }

    var areaNarrowed = (f.areaMin !== null && f.areaMin !== undefined) || (f.areaMax !== null && f.areaMax !== undefined);
    if (areaNarrowed) {
      if (r.living === null || r.living <= 0) { return false; }
      if (f.areaMin !== null && f.areaMin !== undefined && r.living < f.areaMin) { return false; }
      if (f.areaMax !== null && f.areaMax !== undefined && r.living > f.areaMax) { return false; }
    }

    var milesNarrowed = (f.milesMin !== null && f.milesMin !== undefined) || (f.milesMax !== null && f.milesMax !== undefined);
    if (milesNarrowed) {
      if (r.miles === null) { return false; }
      if (f.milesMin !== null && f.milesMin !== undefined && r.miles < f.milesMin) { return false; }
      if (f.milesMax !== null && f.milesMax !== undefined && r.miles > f.milesMax) { return false; }
    }

    return featureMatches(r.garage, f.garage) &&
      featureMatches(r.basement, f.basement) &&
      featureMatches(r.fireplace, f.fireplace);
  }

  function featureMatches(value, choice) {
    if (choice === null || choice === undefined || choice === "any") { return true; }
    if (choice === "yes") { return value === 1; }
    if (choice === "no") { return value === 0; }
    if (choice === "unknown") { return value === null; }
    return true;
  }

  function filterSales(rows, f) {
    return rows.filter(function (r) { return passesFilters(r, f); });
  }

  // Key numbers for a set of sales. Medians are null when no sale has the value.
  function summarize(rows) {
    var prices = rows.map(function (r) { return r.price; });
    var days = rows.filter(function (r) { return r.daysOnMarket !== null; }).map(function (r) { return r.daysOnMarket; });
    var miles = rows.filter(function (r) { return r.miles !== null; }).map(function (r) { return r.miles; });
    return {
      n: rows.length,
      medianPrice: prices.length ? median(prices) : null,
      nDays: days.length,
      medianDays: days.length ? median(days) : null,
      nMiles: miles.length,
      medianMiles: miles.length ? median(miles) : null
    };
  }

  // One summary per city in `cities` (use citiesOf on the full data), including cities with no matching sales.
  function summarizeByCity(rows, cities) {
    var g = groupBy(rows, function (r) { return r.city; });
    return cities.map(function (city) {
      var s = summarize(g.groups[city] || []);
      s.city = city;
      return s;
    });
  }

  /*
   * Effect of the Q6 tax rule (tax above $0 and below 10% of sale price), for P1.
   * Valid prices only. "Without" keeps every row with tax above $0.
   */
  function taxRuleEffect(rows) {
    var valid = rows.filter(function (r) { return r.valid && r.tax !== null && r.tax > 0; });
    var g = groupBy(valid, function (r) { return r.campus; });
    var items = g.keys.map(function (campus) {
      var kept = g.groups[campus].filter(function (r) { return r.tax < 0.1 * r.price; });
      var taxKept = 0, priceKept = 0, taxAll = 0, priceAll = 0;
      kept.forEach(function (r) { taxKept += r.tax; priceKept += r.price; });
      g.groups[campus].forEach(function (r) { taxAll += r.tax; priceAll += r.price; });
      return {
        campus: campus,
        removed: g.groups[campus].length - kept.length,
        withRule: taxKept / priceKept * 100,
        withoutRule: taxAll / priceAll * 100
      };
    });
    var withTop = topTied(items, function (it) { return it.withRule; }).map(function (it) { return it.campus; });
    var withoutTop = topTied(items, function (it) { return it.withoutRule; }).map(function (it) { return it.campus; });
    var largest = null;
    rows.forEach(function (r) {
      if (r.valid && r.tax !== null && (largest === null || r.tax > largest.tax)) { largest = r; }
    });
    return {
      items: items.sort(function (a, b) { return b.withoutRule - a.withoutRule; }),
      removedTotal: items.reduce(function (sum, it) { return sum + it.removed; }, 0),
      withTop: withTop,
      withoutTop: withoutTop,
      largest: largest,
      zeroLiving: rows.filter(function (r) { return r.valid && r.living === 0; }).length
    };
  }

  function load(url) {
    return fetch(url || CSV_URL)
      .then(function (response) {
        if (!response.ok) { throw new Error("HTTP " + response.status); }
        return response.text();
      })
      .then(toRows);
  }

  global.Analysis = {
    CSV_URL: CSV_URL,
    PRICE_MIN: PRICE_MIN,
    PRICE_MAX: PRICE_MAX,
    load: load,
    toRows: toRows,
    median: median,
    mean: mean,
    q1: q1,
    q2: q2,
    q3: q3,
    q4: q4,
    q5: q5,
    q6: q6,
    q7: q7,
    q8: q8,
    q9: q9,
    q10: q10,
    citiesOf: citiesOf,
    passesFilters: passesFilters,
    filterSales: filterSales,
    summarize: summarize,
    summarizeByCity: summarizeByCity,
    taxRuleEffect: taxRuleEffect
  };
})(window);
