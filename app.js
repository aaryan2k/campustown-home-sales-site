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
    table.className = "data-table";
    table.innerHTML =
      "<caption>Mean and median sale price in each city, all rows, sorted by the gap</caption>" +
      "<thead><tr><th scope=\"col\">City</th><th scope=\"col\" class=\"num\">Sales</th>" +
      "<th scope=\"col\" class=\"num\">Mean</th><th scope=\"col\" class=\"num\">Median</th>" +
      "<th scope=\"col\" class=\"num\">Gap</th></tr></thead>";
    var tbody = document.createElement("tbody");
    q.items.forEach(function (it) {
      var tr = document.createElement("tr");
      if (topSet[it.city]) { tr.className = "is-answer"; }
      tr.innerHTML = "<td>" + esc(it.city) + "</td>" +
        "<td class=\"num\">" + integer.format(it.n) + "</td>" +
        "<td class=\"num\">" + money.format(Math.round(it.mean)) + "</td>" +
        "<td class=\"num\">" + money.format(it.median) + "</td>" +
        "<td class=\"num\">" + pctOne(it.gap) + "</td>";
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
      status.hidden = true;
      document.getElementById("report").hidden = false;
    })
    .catch(function (error) {
      status.textContent = "Could not load or read the data file (" + error.message + ").";
    });
})();
