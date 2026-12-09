/*
 * Page script: loads the data through Analysis, writes the answers for Q1 to Q6, and draws
 * the charts through Charts. Every number on the page is computed here or in analysis.js.
 */
(function () {
  "use strict";

  var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var integer = new Intl.NumberFormat("en-US");
  var oneDecimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  var CAMPUS_SHORT = {
    "Purdue University": "Purdue",
    "The Pennsylvania State University": "Penn State",
    "The University of Iowa": "Iowa",
    "The University of North Carolina at Chapel Hill": "UNC Chapel Hill",
    "University of California, Davis": "UC Davis",
    "University of Florida": "Florida",
    "University of Georgia": "Georgia",
    "University of Illinois Urbana-Champaign": "Illinois",
    "University of Michigan": "Michigan",
    "University of Virginia": "Virginia",
    "University of Wisconsin-Madison": "Wisconsin"
  };

  function campusShort(name) {
    return CAMPUS_SHORT[name] || name;
  }

  function esc(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function moneyShort(v) {
    if (Math.abs(v) >= 1000000) { return "$" + oneDecimal.format(v / 1000000) + "M"; }
    if (Math.abs(v) >= 1000) { return "$" + integer.format(Math.round(v / 1000)) + "K"; }
    return "$" + integer.format(v);
  }

  function pctOne(v) { return oneDecimal.format(v) + "%"; }

  function plural(n, word) { return integer.format(n) + " " + word + (n === 1 ? "" : "s"); }

  // "A", "A and B", "A, B and C"
  function joinNames(names) {
    if (names.length <= 1) { return names.join(""); }
    if (names.length === 2) { return names[0] + " and " + names[1]; }
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  function ordinal(n) {
    var mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) { return n + "th"; }
    var last = n % 10;
    return n + (last === 1 ? "st" : last === 2 ? "nd" : last === 3 ? "rd" : "th");
  }

  function setAnswer(id, html) {
    document.getElementById(id).innerHTML = html;
  }

  // ---- Counts shown in the rule box -------------------------------------------------

  function renderCounts(rows) {
    var below = 0;
    var above = 0;
    var valid = 0;
    var unreadable = 0;
    rows.forEach(function (r) {
      if (r.price === null) { unreadable++; return; }
      if (r.price < Analysis.PRICE_MIN) { below++; return; }
      if (r.price > Analysis.PRICE_MAX) { above++; return; }
      valid++;
    });
    var text = "The file has " + integer.format(rows.length) + " sales. " +
      integer.format(valid) + " have a valid price ($10,000 to $5,000,000) and are used in Q1, Q3 to Q6, and " +
      integer.format(below) + " are under $10,000 and " + integer.format(above) + " are over $5,000,000.";
    if (unreadable > 0) {
      text += " " + integer.format(unreadable) + " rows have no readable sale price.";
    }
    document.getElementById("counts").textContent = text;

    var campuses = [];
    rows.forEach(function (r) { if (campuses.indexOf(r.campus) < 0) { campuses.push(r.campus); } });
    document.getElementById("n-sales").textContent = integer.format(rows.length);
    document.getElementById("n-cities").textContent = integer.format(Analysis.citiesOf(rows).length);
    document.getElementById("n-campuses").textContent = integer.format(campuses.length);
  }

  // ---- Q1 -----------------------------------------------------------------------------

  function renderQ1(rows) {
    var q = Analysis.q1(rows);
    var top = q.top;
    var first = top[0];
    var text;
    if (top.length === 1) {
      text = "<strong>" + esc(first.city) + "</strong> has the highest median sale price, at <strong>" +
        money.format(first.median) + "</strong>, from " + plural(first.n, "valid sale") + ".";
    } else {
      text = esc(joinNames(top.map(function (t) { return t.city; }))) +
        " tie for the highest median sale price, at <strong>" + money.format(first.median) + "</strong> each.";
    }
    var second = q.items.filter(function (it) { return it.median < first.median; })[0];
    if (second) {
      text += " The next highest is " + esc(second.city) + ", at " + money.format(second.median) + ".";
    }
    setAnswer("q1-answer", text);

    var topSet = {};
    top.forEach(function (t) { topSet[t.city] = true; });
    Charts.barChart(document.getElementById("q1-chart"), {
      ariaLabel: "Bar chart of the median sale price in each city, highest first",
      axisLabel: "Median sale price",
      format: function (v) { return money.format(v); },
      axisFormat: moneyShort,
      items: q.items.map(function (it) {
        return {
          label: it.city,
          value: it.median,
          highlight: !!topSet[it.city],
          tip: it.city + ": median " + money.format(it.median) + " from " + plural(it.n, "valid sale")
        };
      })
    });
  }

  // ---- Q2 -----------------------------------------------------------------------------

  function renderQ2(rows) {
    var q = Analysis.q2(rows);
    var top = q.top[0];
    var text;
    if (q.top.length === 1) {
      text = "<strong>" + esc(top.city) + "</strong> has the largest gap. Its mean sale price is <strong>" +
        money.format(Math.round(top.mean)) + "</strong> and its median is <strong>" + money.format(top.median) +
        "</strong>, so the mean is <strong>" + pctOne(top.gap) + "</strong> above the median.";
    } else {
      text = esc(joinNames(q.top.map(function (t) { return t.city; }))) +
        " tie for the largest gap, at " + pctOne(top.gap) + " above the median.";
    }
    if (top.overMax > 0) {
      text += " The cause is a few very high sales: " + plural(top.overMax, "sale") +
        " in " + esc(top.city.split(",")[0]) + " are above $5,000,000, and the highest is " +
        money.format(top.maxPrice) + ". Without the sales above $5,000,000, the gap is " +
        pctOne(top.gapWithoutOverMax) + ".";
    } else {
      text += " No sale in " + esc(top.city.split(",")[0]) + " is above $5,000,000, so the gap comes from the spread of prices.";
    }
    setAnswer("q2-answer", text);

    var topSet = {};
    q.top.forEach(function (t) { topSet[t.city] = true; });
    Charts.scatterChart(document.getElementById("q2-chart"), {
      ariaLabel: "Scatter chart of each city's median and mean sale price, using all rows",
      xLabel: "Median sale price (all rows)",
      yLabel: "Mean sale price (all rows)",
      format: moneyShort,
      points: q.items.map(function (it) {
        return {
          label: it.city.split(",")[0],
          x: it.median,
          y: it.mean,
          highlight: !!topSet[it.city],
          tip: it.city + ": median " + money.format(it.median) + ", mean " + money.format(Math.round(it.mean)) +
            ", gap " + pctOne(it.gap)
        };
      })
    });

    var wrap = document.getElementById("q2-table");
    wrap.innerHTML = "";
    var table = document.createElement("table");
    table.className = "data-table stack";
    table.innerHTML =
      "<caption>Mean and median sale price in each city, all rows, sorted by the gap</caption>" +
      "<thead><tr><th scope=\"col\">City</th><th scope=\"col\" class=\"num\">Sales</th>" +
      "<th scope=\"col\" class=\"num\">Mean</th><th scope=\"col\" class=\"num\">Median</th>" +
      "<th scope=\"col\" class=\"num\">Gap</th></tr></thead>";
    var tbody = document.createElement("tbody");
    q.items.forEach(function (it) {
      var tr = document.createElement("tr");
      if (topSet[it.city]) { tr.className = "is-answer"; }
      tr.innerHTML = "<td data-label=\"City\">" + esc(it.city) + "</td>" +
        "<td class=\"num\" data-label=\"Sales\">" + integer.format(it.n) + "</td>" +
        "<td class=\"num\" data-label=\"Mean\">" + money.format(Math.round(it.mean)) + "</td>" +
        "<td class=\"num\" data-label=\"Median\">" + money.format(it.median) + "</td>" +
        "<td class=\"num\" data-label=\"Gap\">" + pctOne(it.gap) + "</td>";
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  // ---- Q3 -----------------------------------------------------------------------------

  function renderQ3(rows) {
    var q = Analysis.q3(rows);
    var text;
    if (q.changed.length === 0) {
      text = "No city changes rank between the two rankings.";
    } else {
      var n = q.changed.length;
      text = integer.format(n) + (n === 1 ? " city changes rank: " : " cities change rank: ");
      text += q.changed.map(function (it) {
        var moved = it.places > 0 ? "up" : "down";
        var size = Math.abs(it.places);
        return "<strong>" + esc(it.city) + "</strong> goes from " + ordinal(it.rankAll) + " to " +
          ordinal(it.rankValid) + " (" + moved + " " + size + " place" + (size === 1 ? "" : "s") + ")";
      }).join("; ") + ".";
    }
    setAnswer("q3-answer", text);

    Charts.slopeChart(document.getElementById("q3-chart"), {
      ariaLabel: "Slope chart of each city's rank by mean sale price, all rows and valid prices",
      leftTitle: "Rank, all rows",
      rightTitle: "Rank, valid prices",
      rows: q.items.map(function (it) {
        return {
          label: it.city,
          before: it.rankAll,
          after: it.rankValid,
          highlight: it.places !== 0,
          tip: it.city + ": mean rank " + it.rankAll + " with all rows (" + money.format(Math.round(it.meanAll)) +
            "), " + it.rankValid + " with valid prices (" + money.format(Math.round(it.meanValid)) + ")"
        };
      })
    });
  }

  // ---- Q4 -----------------------------------------------------------------------------

  function renderQ4(rows) {
    var q = Analysis.q4(rows);
    var inc = q.largestIncrease[0];
    var answerIds = {};
    q.largestIncrease.forEach(function (it) { answerIds[it.campus] = true; });
    q.decreases.forEach(function (it) { answerIds[it.campus] = true; });

    var text = "";
    if (q.largestIncrease.length === 1) {
      text = "<strong>" + esc(inc.campus) + "</strong> had the largest increase. Its median rose from " +
        money.format(inc.median2024) + " in 2024 to " + money.format(inc.median2025) + " in 2025, up <strong>" +
        pctOne(inc.pct) + "</strong>.";
    } else {
      text = esc(joinNames(q.largestIncrease.map(function (t) { return t.campus; }))) +
        " tie for the largest increase, at " + pctOne(inc.pct) + ".";
    }
    if (q.decreases.length === 0) {
      text += " No campus area had a decrease.";
    } else {
      text += " " + (q.decreases.length === 1 ? "One campus area had a decrease: " : "The campus areas with decreases are ") +
        q.decreases.map(function (d) {
          return "<strong>" + esc(d.campus) + "</strong> (" + pctOne(d.pct) + ", from " + money.format(d.median2024) +
            " to " + money.format(d.median2025) + ")";
        }).join("; ") + ".";
    }
    setAnswer("q4-answer", text);

    Charts.barChart(document.getElementById("q4-chart"), {
      ariaLabel: "Bar chart of the percent change in median sale price from 2024 to 2025, by campus area",
      axisLabel: "Percent change in median sale price, 2024 to 2025",
      format: function (v) { return (v > 0 ? "+" : "") + pctOne(v); },
      axisFormat: function (v) { return integer.format(v) + "%"; },
      items: q.items.map(function (it) {
        return {
          label: campusShort(it.campus),
          value: it.pct,
          highlight: !!answerIds[it.campus],
          tip: it.campus + ": median " + money.format(it.median2024) + " (2024, " + plural(it.n2024, "sale") +
            ") to " + money.format(it.median2025) + " (2025, " + plural(it.n2025, "sale") + "), " +
            (it.pct > 0 ? "+" : "") + pctOne(it.pct)
        };
      })
    });
  }

  // ---- Q5 -----------------------------------------------------------------------------

  function renderQ5(rows) {
    var q = Analysis.q5(rows);
    var slow = q.slowest[0];
    var fast = q.fastest[0];
    var text = "The slowest campus area is ";
    text += q.slowest.length === 1
      ? "<strong>" + esc(slow.campus) + "</strong>, with a median of <strong>" + oneDecimal.format(slow.median) + " days</strong> on market"
      : esc(joinNames(q.slowest.map(function (t) { return t.campus; }))) + ", tied at " + oneDecimal.format(slow.median) + " days";
    text += " (" + plural(slow.n, "sale") + "). ";
    text += (q.fastest.length === 1 ? "The fastest is " : "The fastest are ");
    text += q.fastest.length === 1
      ? "<strong>" + esc(fast.campus) + "</strong>, with a median of <strong>" + oneDecimal.format(fast.median) + " days</strong>"
      : "<strong>" + esc(joinNames(q.fastest.map(function (t) { return t.campus; }))) + "</strong>, tied at <strong>" +
        oneDecimal.format(fast.median) + " days</strong> each";
    text += ".";
    setAnswer("q5-answer", text);

    var answerIds = {};
    q.slowest.forEach(function (it) { answerIds[it.campus] = true; });
    q.fastest.forEach(function (it) { answerIds[it.campus] = true; });
    Charts.barChart(document.getElementById("q5-chart"), {
      ariaLabel: "Bar chart of the median days on market by campus area, slowest first",
      axisLabel: "Median days on market (listing to contract)",
      format: function (v) { return oneDecimal.format(v) + " days"; },
      axisFormat: function (v) { return integer.format(v); },
      items: q.items.map(function (it) {
        return {
          label: campusShort(it.campus),
          value: it.median,
          highlight: !!answerIds[it.campus],
          tip: it.campus + ": median " + oneDecimal.format(it.median) + " days from " + plural(it.n, "sale")
        };
      })
    });
  }

  // ---- Q6 -----------------------------------------------------------------------------

  function renderQ6(rows) {
    var q = Analysis.q6(rows);
    var hi = q.highest[0];
    var lo = q.lowest[0];
    var answerIds = {};
    q.highest.forEach(function (it) { answerIds[it.campus] = true; });
    q.lowest.forEach(function (it) { answerIds[it.campus] = true; });

    var text = q.highest.length === 1
      ? "The highest tax burden is in <strong>" + esc(hi.campus) + "</strong>, at <strong>" + pctOne(hi.pct) + "</strong> of total sale price"
      : "The highest tax burden is tied between " + esc(joinNames(q.highest.map(function (t) { return t.campus; }))) + ", at " + pctOne(hi.pct);
    text += ". ";
    text += q.lowest.length === 1
      ? "The lowest is in <strong>" + esc(lo.campus) + "</strong>, at <strong>" + pctOne(lo.pct) + "</strong>."
      : "The lowest is tied between " + esc(joinNames(q.lowest.map(function (t) { return t.campus; }))) + ", at " + pctOne(lo.pct) + ".";
    setAnswer("q6-answer", text);

    Charts.barChart(document.getElementById("q6-chart"), {
      ariaLabel: "Bar chart of total annual property tax as a percent of total sale price, by campus area",
      axisLabel: "Total annual property tax as a percent of total sale price",
      format: function (v) { return pctOne(v); },
      axisFormat: function (v) { return oneDecimal.format(v) + "%"; },
      items: q.items.map(function (it) {
        return {
          label: campusShort(it.campus),
          value: it.pct,
          highlight: !!answerIds[it.campus],
          tip: it.campus + ": " + pctOne(it.pct) + " (" + plural(it.n, "sale") + ")"
        };
      })
    });
  }

  // ---- Shared helpers for Q7 to Q10 ----------------------------------------------------

  var MONTHS = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

  // Whole number from an input, or null if it is empty or not a whole number.
  function readWhole(id) {
    var raw = document.getElementById(id).value.trim();
    return /^\d+$/.test(raw) ? parseInt(raw, 10) : null;
  }

  // Dollar or other decimal amount from an input, or null if it is empty or not a number.
  function readAmount(id) {
    var raw = document.getElementById(id).value.trim();
    return /^\d+(\.\d+)?$/.test(raw) ? parseFloat(raw) : null;
  }

  function fillSelect(id, options, selected) {
    var select = document.getElementById(id);
    select.innerHTML = "";
    options.forEach(function (o) {
      var opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.label;
      if (String(o.value) === String(selected)) { opt.selected = true; }
      select.appendChild(opt);
    });
  }

  // Builds a sortable-looking results table. Highlighted rows are the answer.
  function buildTable(wrapId, caption, headers, rowsData) {
    var wrap = document.getElementById(wrapId);
    wrap.innerHTML = "";
    var table = document.createElement("table");
    table.className = "data-table stack";
    var head = "<caption>" + esc(caption) + "</caption><thead><tr>" + headers.map(function (h) {
      return "<th scope=\"col\"" + (h.num ? " class=\"num\"" : "") + ">" + esc(h.label) + "</th>";
    }).join("") + "</tr></thead>";
    table.innerHTML = head;
    var tbody = document.createElement("tbody");
    rowsData.forEach(function (row) {
      var tr = document.createElement("tr");
      if (row.highlight) { tr.className = "is-answer"; }
      tr.innerHTML = row.cells.map(function (c, i) {
        return "<td" + (headers[i].num ? " class=\"num\"" : "") + " data-label=\"" + esc(headers[i].label) + "\">" + esc(c) + "</td>";
      }).join("");
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function clearChart(id) {
    document.getElementById(id).innerHTML = "";
  }

  // ---- Q7 -----------------------------------------------------------------------------

  function renderQ7(rows) {
    function update() {
      var beds = readWhole("q7-beds");
      if (beds === null) {
        setAnswer("q7-answer", "Enter a whole number of bedrooms, for example 3.");
        clearChart("q7-chart");
        document.getElementById("q7-table").innerHTML = "";
        return;
      }
      var q = Analysis.q7(rows, beds);
      var withSales = q.items.filter(function (it) { return it.n > 0; });
      var noun = beds === 1 ? "bedroom" : "bedrooms";
      var text;
      if (q.lowest.length === 0) {
        text = "No valid sales have exactly " + integer.format(beds) + " " + noun + ".";
        clearChart("q7-chart");
      } else {
        var first = q.lowest[0];
        if (q.lowest.length === 1) {
          text = "<strong>" + esc(first.city) + "</strong> has the lowest median sale price for sales with exactly " +
            integer.format(beds) + " " + noun + ": <strong>" + money.format(first.median) + "</strong>, from " +
            plural(first.n, "valid sale") + ".";
        } else {
          text = esc(joinNames(q.lowest.map(function (t) { return t.city; }))) +
            " tie for the lowest median sale price for sales with exactly " + integer.format(beds) + " " + noun +
            ", at <strong>" + money.format(first.median) + "</strong> each.";
        }
        var lowSet = {};
        q.lowest.forEach(function (t) { lowSet[t.city] = true; });
        Charts.barChart(document.getElementById("q7-chart"), {
          ariaLabel: "Bar chart of the median sale price in each city for sales with " + beds + " " + noun,
          axisLabel: "Median sale price",
          format: function (v) { return money.format(v); },
          axisFormat: moneyShort,
          items: withSales.map(function (it) {
            return {
              label: it.city,
              value: it.median,
              highlight: !!lowSet[it.city],
              tip: it.city + ": median " + money.format(it.median) + " from " + plural(it.n, "valid sale")
            };
          })
        });
      }
      var missing = q.items.length - withSales.length;
      if (missing > 0) {
        text += " " + integer.format(missing) + " " + (missing === 1 ? "city has" : "cities have") +
          " no matching sales and " + (missing === 1 ? "is" : "are") + " not ranked.";
      }
      setAnswer("q7-answer", text);
      buildTable("q7-table", "Every city for exactly " + integer.format(beds) + " " + noun + ", valid prices",
        [{ label: "City" }, { label: "Sales", num: true }, { label: "Median sale price", num: true }],
        q.items.map(function (it) {
          return {
            highlight: !!(q.lowest.filter(function (t) { return t.city === it.city; }).length),
            cells: [it.city, integer.format(it.n), it.n ? money.format(it.median) : "No sales"]
          };
        }));
    }
    document.getElementById("q7-beds").addEventListener("input", update);
    update();
  }

  // ---- Q8 -----------------------------------------------------------------------------

  function renderQ8(rows) {
    function update() {
      var minP = readAmount("q8-min");
      var maxP = readAmount("q8-max");
      if (minP === null || maxP === null) {
        setAnswer("q8-answer", "Enter a minimum and a maximum price.");
        clearChart("q8-chart");
        document.getElementById("q8-table").innerHTML = "";
        return;
      }
      if (minP > maxP) {
        setAnswer("q8-answer", "The minimum price is above the maximum. Change one of them.");
        clearChart("q8-chart");
        document.getElementById("q8-table").innerHTML = "";
        return;
      }
      var q = Analysis.q8(rows, minP, maxP);
      var range = money.format(q.clippedLow) + " to " + money.format(q.clippedHigh);
      var withSales = q.items.filter(function (it) { return it.n > 0; });
      var text;
      if (q.shortest.length === 0) {
        text = "No sales in " + range + " have both dates.";
        clearChart("q8-chart");
      } else {
        var first = q.shortest[0];
        if (q.shortest.length === 1) {
          text = "<strong>" + esc(first.city) + "</strong> has the shortest median days on market, at <strong>" +
            oneDecimal.format(first.median) + " days</strong>, from " + plural(first.n, "sale") + ".";
        } else {
          text = esc(joinNames(q.shortest.map(function (t) { return t.city; }))) +
            " tie for the shortest median days on market, at " + oneDecimal.format(first.median) + " days each.";
        }
        var shortSet = {};
        q.shortest.forEach(function (t) { shortSet[t.city] = true; });
        Charts.barChart(document.getElementById("q8-chart"), {
          ariaLabel: "Bar chart of the median days on market in each city for the selected price range",
          axisLabel: "Median days on market (listing to contract)",
          format: function (v) { return oneDecimal.format(v) + " days"; },
          axisFormat: function (v) { return integer.format(v); },
          items: withSales.slice().sort(function (a, b) { return a.median - b.median || a.city.localeCompare(b.city); }).map(function (it) {
            return {
              label: it.city,
              value: it.median,
              highlight: !!shortSet[it.city],
              tip: it.city + ": median " + oneDecimal.format(it.median) + " days from " + plural(it.n, "sale")
            };
          })
        });
      }
      text = "Price range used: " + range + ". " + text;
      var missing = q.items.length - withSales.length;
      if (missing > 0) {
        text += " " + integer.format(missing) + " " + (missing === 1 ? "city has" : "cities have") +
          " no sales with both dates in this range.";
      }
      setAnswer("q8-answer", text);
      buildTable("q8-table", "Every city for the selected price range",
        [{ label: "City" }, { label: "Sales used", num: true }, { label: "Median days on market", num: true }],
        q.items.map(function (it) {
          return {
            highlight: !!(q.shortest.filter(function (t) { return t.city === it.city; }).length),
            cells: [it.city, integer.format(it.n), it.n ? oneDecimal.format(it.median) : "No sales"]
          };
        }));
    }
    document.getElementById("q8-min").addEventListener("input", update);
    document.getElementById("q8-max").addEventListener("input", update);
    update();
  }

  // ---- Q9 -----------------------------------------------------------------------------

  function renderQ9(rows) {
    var cities = Analysis.citiesOf(rows);
    var years = [];
    rows.forEach(function (r) { if (r.year !== null && years.indexOf(r.year) < 0) { years.push(r.year); } });
    years.sort(function (a, b) { return a - b; });
    var defaultCity = cities.indexOf("Gainesville, FL") >= 0 ? "Gainesville, FL" : cities[0];
    fillSelect("q9-city", cities.map(function (c) { return { value: c, label: c }; }), defaultCity);
    fillSelect("q9-year", years.map(function (y) { return { value: y, label: String(y) }; }), years[years.length - 1]);

    function update() {
      var city = document.getElementById("q9-city").value;
      var year = parseInt(document.getElementById("q9-year").value, 10);
      var q = Analysis.q9(rows, city, year);
      var text;
      if (q.total === 0) {
        text = "No sales are recorded for " + esc(city) + " in " + year + ".";
        clearChart("q9-chart");
      } else {
        var names = q.topMonths.map(function (m) { return MONTHS[m - 1]; });
        var best = q.counts[q.topMonths[0] - 1];
        text = "<strong>" + esc(joinNames(names)) + "</strong> " + (names.length === 1 ? "has" : "tie for") +
          " the most sales in " + esc(city) + " in " + year + ": " + plural(best, "sale") + " " +
          (names.length === 1 ? "in that month" : "each") + ". " +
          "There are " + plural(q.total, "sale") + " in " + year + " in total.";
        Charts.barChart(document.getElementById("q9-chart"), {
          ariaLabel: "Bar chart of the number of sales in each month of " + year + " in " + city,
          axisLabel: "Number of sales",
          format: function (v) { return integer.format(v); },
          axisFormat: function (v) { return integer.format(v); },
          items: q.counts.map(function (c, i) {
            return {
              label: MONTHS[i],
              value: c,
              highlight: q.topMonths.indexOf(i + 1) >= 0,
              tip: MONTHS[i] + " " + year + ": " + plural(c, "sale")
            };
          })
        });
      }
      setAnswer("q9-answer", text);
    }
    document.getElementById("q9-city").addEventListener("change", update);
    document.getElementById("q9-year").addEventListener("change", update);
    update();
  }

  // ---- Q10 ----------------------------------------------------------------------------

  function renderQ10(rows) {
    var campuses = [];
    rows.forEach(function (r) { if (campuses.indexOf(r.campus) < 0) { campuses.push(r.campus); } });
    campuses.sort(function (a, b) { return a.localeCompare(b); });
    var defaultCampus = campuses.indexOf("University of Michigan") >= 0 ? "University of Michigan" : campuses[0];
    fillSelect("q10-campus", campuses.map(function (c) { return { value: c, label: c }; }), defaultCampus);

    function update() {
      var campus = document.getElementById("q10-campus").value;
      var budget = readAmount("q10-budget");
      var minBeds = readWhole("q10-beds");
      if (budget === null || minBeds === null) {
        setAnswer("q10-answer", "Enter a maximum budget and a minimum number of bedrooms.");
        clearChart("q10-chart");
        return;
      }
      var q = Analysis.q10(rows, campus, budget, minBeds);
      var conditions = "in " + esc(campus) + " priced up to " + money.format(budget) + " with at least " +
        integer.format(minBeds) + " " + (minBeds === 1 ? "bedroom" : "bedrooms");
      var text;
      if (q.n === 0) {
        text = "No valid sales are " + conditions + ".";
        clearChart("q10-chart");
      } else {
        text = "The median distance to campus is <strong>" + oneDecimal.format(q.median) + " miles</strong> for " +
          plural(q.n, "sale") + " " + conditions + ".";
        var top = Math.max.apply(null, q.miles);
        var bins = [];
        for (var b = 0; b <= Math.floor(top); b++) { bins.push(0); }
        q.miles.forEach(function (m) { bins[Math.floor(m)]++; });
        var medBin = Math.floor(q.median);
        Charts.barChart(document.getElementById("q10-chart"), {
          ariaLabel: "Bar chart of how many matching sales are in each mile band from campus",
          axisLabel: "Sales in each one-mile band from campus",
          format: function (v) { return integer.format(v); },
          axisFormat: function (v) { return integer.format(v); },
          items: bins.map(function (c, i) {
            return {
              label: i + " to " + (i + 1) + " mi",
              value: c,
              highlight: i === medBin,
              tip: i + " to " + (i + 1) + " miles: " + plural(c, "sale") + ". Highlighted band holds the median."
            };
          })
        });
      }
      setAnswer("q10-answer", text);
    }
    ["q10-campus"].forEach(function (id) { document.getElementById(id).addEventListener("change", update); });
    ["q10-budget", "q10-beds"].forEach(function (id) { document.getElementById(id).addEventListener("input", update); });
    update();
  }

  // ---- Light and dark mode --------------------------------------------------------------
  // The page follows the system setting until the visitor picks one. The choice is kept
  // in this browser only (localStorage), if the browser allows it.

  function currentTheme() {
    var stored = null;
    try { stored = localStorage.getItem("theme"); } catch (e) { stored = null; }
    if (stored === "light" || stored === "dark") { return stored; }
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var toggle = document.getElementById("theme-toggle");
    toggle.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    toggle.textContent = theme === "dark" ? "Light mode" : "Dark mode";
  }

  applyTheme(currentTheme());
  document.getElementById("theme-toggle").addEventListener("click", function () {
    var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", next); } catch (e) { /* the choice lasts for this page only */ }
    applyTheme(next);
  });

  // ---- Insights P1: data quality (the impossible-values problem) -----------------------

  function renderP1(rows) {
    var e = Analysis.taxRuleEffect(rows);
    var big = e.largest;
    var va = e.items.filter(function (it) { return it.campus === "University of Virginia"; })[0];
    var withName = e.withTop.length === 1 ? e.withTop[0] : joinNames(e.withTop);
    var withoutName = e.withoutTop.length === 1 ? e.withoutTop[0] : joinNames(e.withoutTop);

    var html = "";
    html += "<p>The data description sheet lists values that are impossible on their face. I worked on the one that changes a result on this site: annual property tax bills. One bill in the file is exactly " +
      money.format(big.tax) + ". Q6 divides total tax by total sale price for each campus area, so a single bill like that would dominate its campus's total.</p>";
    html += "<p>I used the rule set for Q6: a row counts only if its tax is above $0 and below 10% of its sale price. That removes <strong>" +
      integer.format(e.removedTotal) + "</strong> valid-price rows. The largest tax bill among valid-price rows, " + money.format(big.tax) +
      ", is on a " + money.format(big.price) + " sale at " + esc(big.campus) + ", so it is one of the rows removed.</p>";
    var topWith = e.items.filter(function (it) { return it.campus === e.withTop[0]; })[0];
    var topWithout = e.items.filter(function (it) { return it.campus === e.withoutTop[0]; })[0];
    html += "<p>The rule changes the answer. Without it, the highest campus area is <strong>" + esc(withoutName) + "</strong>, at " +
      pctOne(topWithout.withoutRule) + ". With it, the highest is <strong>" + esc(withName) + "</strong>, at " + pctOne(topWith.withRule) +
      ". " + esc(va.campus) + " alone moves from " + pctOne(va.withRule) + " to " + pctOne(va.withoutRule) +
      " when the rule is dropped. The table shows every campus area.</p>";

    html += "<table class=\"data-table stack\"><caption>Annual property tax as a percent of sale price, valid prices, by campus area</caption>" +
      "<thead><tr><th scope=\"col\">Campus area</th><th scope=\"col\" class=\"num\">Rows removed by the rule</th>" +
      "<th scope=\"col\" class=\"num\">With the rule</th><th scope=\"col\" class=\"num\">Without the rule</th></tr></thead><tbody>";
    e.items.forEach(function (it) {
      var hi = it.campus === va.campus;
      html += "<tr" + (hi ? " class=\"is-answer\"" : "") + "><td data-label=\"Campus area\">" + esc(it.campus) + "</td>" +
        "<td class=\"num\" data-label=\"Rows removed\">" + integer.format(it.removed) + "</td>" +
        "<td class=\"num\" data-label=\"With the rule\">" + pctOne(it.withRule) + "</td>" +
        "<td class=\"num\" data-label=\"Without the rule\">" + pctOne(it.withoutRule) + "</td></tr>";
    });
    html += "</tbody></table>";

    html += "<p>Two other impossible values need no rule for the figures on this site. " + integer.format(e.zeroLiving) +
      " valid-price sales have a living area of 0, so price per square foot cannot be calculated for them. The site does not calculate price per square foot. The explore section leaves these sales out when a living-area range is narrowed. Very large lot sizes and an implausible bathroom count also stay in the data, but the site does not use lot size or bathrooms.</p>";
    html += "<p>The 10% cutoff is a judgment, not a county fact. Some of the " + integer.format(e.removedTotal) +
      " removed rows may be real sales with high taxes. The source does not say, so I removed rows from the tax calculation only and corrected no values.</p>";

    document.getElementById("p1-body").innerHTML = html;
  }

  // ---- Start ----------------------------------------------------------------------------

  var status = document.getElementById("status");
  Analysis.load()
    .then(function (rows) {
      renderCounts(rows);
      renderQ1(rows);
      renderQ2(rows);
      renderQ3(rows);
      renderQ4(rows);
      renderQ5(rows);
      renderQ6(rows);
      renderQ7(rows);
      renderQ8(rows);
      renderQ9(rows);
      renderQ10(rows);
      renderP1(rows);
      Explore.init(rows);
      status.hidden = true;
      document.getElementById("report").hidden = false;
    })
    .catch(function (error) {
      status.textContent = "Could not load or read the data file (" + error.message + ").";
    });
})();
