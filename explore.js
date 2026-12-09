/*
 * The explore section: filters, key numbers, a sortable city table, a two-place comparison,
 * and a copy of the filter settings in the page address (location.hash).
 * The answers to Q1 to Q10 never depend on this file.
 */
(function () {
  "use strict";

  var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var integer = new Intl.NumberFormat("en-US");
  var oneDecimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  var PRICE_MIN = Analysis.PRICE_MIN;
  var PRICE_MAX = Analysis.PRICE_MAX;

  var ids = {
    campus: "f-campus", city: "f-city", year: "f-year", beds: "f-beds",
    pmin: "f-pmin", pmax: "f-pmax", garage: "f-garage", basement: "f-basement", fireplace: "f-fireplace",
    areaMin: "f-area-min", areaMax: "f-area-max", areaMinNum: "n-area-min", areaMaxNum: "n-area-max",
    milesMin: "f-miles-min", milesMax: "f-miles-max", milesMinNum: "n-miles-min", milesMaxNum: "n-miles-max",
    cmpA: "cmp-a", cmpB: "cmp-b"
  };

  var FEATURE_CHOICES = [
    { value: "any", label: "Any" },
    { value: "yes", label: "Yes" },
    { value: "no", label: "No" },
    { value: "unknown", label: "Unknown" }
  ];

  // Column headers for the city table. The key is also used in the page address.
  var COLUMNS = [
    { key: "city", label: "City", num: false },
    { key: "n", label: "Sales", num: true },
    { key: "medianPrice", label: "Median sale price", num: true },
    { key: "medianDays", label: "Median days on market", num: true },
    { key: "medianMiles", label: "Median miles to campus", num: true }
  ];

  var state = {
    rows: [],
    cities: [],
    campuses: [],
    years: [],
    bounds: { areaLo: 0, areaHi: 0, milesLo: 0, milesHi: 0 },
    sort: { key: "n", dir: "desc" },
    mapMode: "city",
    places: { city: [], campus: [] }
  };

  function $(id) { return document.getElementById(id); }

  function readWhole(id) {
    var raw = $(id).value.trim();
    return /^\d+$/.test(raw) ? parseInt(raw, 10) : null;
  }

  function readDecimal(id) {
    var raw = $(id).value.trim();
    return /^\d+(\.\d+)?$/.test(raw) ? parseFloat(raw) : null;
  }

  function fmtMoney(v) { return v === null ? "–" : money.format(Math.round(v)); }
  function fmtDays(v) { return v === null ? "–" : oneDecimal.format(v); }

  function esc(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fillSelect(id, options, selected) {
    var select = $(id);
    select.innerHTML = "";
    options.forEach(function (o) {
      var opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.label;
      if (String(o.value) === String(selected)) { opt.selected = true; }
      select.appendChild(opt);
    });
  }

  // Sets the limits of one range filter (slider pair and its number inputs).
  function setRangeBounds(sliderMinId, sliderMaxId, numMinId, numMaxId, lo, hi, step) {
    [sliderMinId, sliderMaxId, numMinId, numMaxId].forEach(function (id) {
      var el = $(id);
      el.min = lo;
      el.max = hi;
      el.step = step;
    });
  }

  // Keeps a slider pair and its number inputs in sync, and keeps minimum <= maximum.
  function wireRange(prefix, sliderMinId, sliderMaxId, numMinId, numMaxId, lo, hi) {
    function clamp(v) { return Math.min(hi, Math.max(lo, v)); }

    function fromSliders(changed) {
      var a = parseFloat($(sliderMinId).value);
      var b = parseFloat($(sliderMaxId).value);
      if (a > b) {
        if (changed === "min") { b = a; $(sliderMaxId).value = b; }
        else { a = b; $(sliderMinId).value = a; }
      }
      $(numMinId).value = a;
      $(numMaxId).value = b;
      update();
    }

    function fromNumbers() {
      var a = readDecimal(numMinId);
      var b = readDecimal(numMaxId);
      if (a === null) { a = lo; }
      if (b === null) { b = hi; }
      a = clamp(a);
      b = clamp(b);
      if (a > b) { b = a; }
      $(sliderMinId).value = a;
      $(sliderMaxId).value = b;
      update();
    }

    $(sliderMinId).addEventListener("input", function () { fromSliders("min"); });
    $(sliderMaxId).addEventListener("input", function () { fromSliders("max"); });
    $(numMinId).addEventListener("input", fromNumbers);
    $(numMaxId).addEventListener("input", fromNumbers);
  }

  // Reads all controls into a filter object (see Analysis.passesFilters).
  function readFilters() {
    var b = state.bounds;
    var areaA = parseFloat($(ids.areaMin).value);
    var areaB = parseFloat($(ids.areaMax).value);
    var milesA = parseFloat($(ids.milesMin).value);
    var milesB = parseFloat($(ids.milesMax).value);
    var bedsSel = $(ids.beds).value;
    var bedsMin = null;
    var bedsMax = null;
    if (bedsSel === "5") { bedsMin = 5; }
    else if (bedsSel !== "any") { bedsMin = bedsMax = parseInt(bedsSel, 10); }

    var pmin = readWhole(ids.pmin);
    var pmax = readWhole(ids.pmax);

    return {
      campus: $(ids.campus).value || null,
      city: $(ids.city).value || null,
      year: $(ids.year).value ? parseInt($(ids.year).value, 10) : null,
      bedsMin: bedsMin,
      bedsMax: bedsMax,
      minPrice: pmin === null ? null : pmin,
      maxPrice: pmax === null ? null : pmax,
      areaMin: areaA > b.areaLo ? areaA : null,
      areaMax: areaB < b.areaHi ? areaB : null,
      milesMin: milesA > b.milesLo ? milesA : null,
      milesMax: milesB < b.milesHi ? milesB : null,
      garage: $(ids.garage).value,
      basement: $(ids.basement).value,
      fireplace: $(ids.fireplace).value
    };
  }

  // The filter settings as a page address, with defaults left out.
  function writeHash() {
    var p = new URLSearchParams();
    var b = state.bounds;
    if ($(ids.campus).value) { p.set("campus", $(ids.campus).value); }
    if ($(ids.city).value) { p.set("city", $(ids.city).value); }
    if ($(ids.year).value) { p.set("year", $(ids.year).value); }
    if ($(ids.beds).value !== "any") { p.set("beds", $(ids.beds).value); }
    if ($(ids.pmin).value.trim() !== "" && $(ids.pmin).value !== "10000") { p.set("pmin", $(ids.pmin).value.trim()); }
    if ($(ids.pmax).value.trim() !== "" && $(ids.pmax).value !== "5000000") { p.set("pmax", $(ids.pmax).value.trim()); }
    var areaA = $(ids.areaMin).value;
    var areaB = $(ids.areaMax).value;
    if (Number(areaA) > b.areaLo || Number(areaB) < b.areaHi) { p.set("area", areaA + "-" + areaB); }
    var milesA = $(ids.milesMin).value;
    var milesB = $(ids.milesMax).value;
    if (Number(milesA) > b.milesLo || Number(milesB) < b.milesHi) { p.set("miles", milesA + "-" + milesB); }
    if ($(ids.garage).value !== "any") { p.set("garage", $(ids.garage).value); }
    if ($(ids.basement).value !== "any") { p.set("basement", $(ids.basement).value); }
    if ($(ids.fireplace).value !== "any") { p.set("fireplace", $(ids.fireplace).value); }
    if (!(state.sort.key === "n" && state.sort.dir === "desc")) { p.set("sort", state.sort.key + ":" + state.sort.dir); }
    if ($(ids.cmpA).value) { p.set("cmpA", $(ids.cmpA).value); }
    if ($(ids.cmpB).value) { p.set("cmpB", $(ids.cmpB).value); }
    var text = p.toString();
    try {
      history.replaceState(null, "", text ? "#" + text : location.pathname + location.search);
    } catch (e) {
      // Some browsers block history changes. The filters still work without the address.
    }
  }

  // Sets the controls from the page address, if the address has settings.
  function readHash() {
    var p;
    try { p = new URLSearchParams(location.hash.replace(/^#/, "")); } catch (e) { return; }
    function set(id, key) { if (p.has(key)) { $(id).value = p.get(key); } }
    set(ids.campus, "campus");
    set(ids.city, "city");
    set(ids.year, "year");
    set(ids.beds, "beds");
    set(ids.pmin, "pmin");
    set(ids.pmax, "pmax");
    set(ids.garage, "garage");
    set(ids.basement, "basement");
    set(ids.fireplace, "fireplace");
    set(ids.cmpA, "cmpA");
    set(ids.cmpB, "cmpB");
    if (p.has("area")) {
      var a = p.get("area").split("-");
      if (a.length === 2 && !isNaN(a[0]) && !isNaN(a[1])) {
        $(ids.areaMin).value = a[0];
        $(ids.areaMax).value = a[1];
        $(ids.areaMinNum).value = a[0];
        $(ids.areaMaxNum).value = a[1];
      }
    }
    if (p.has("miles")) {
      var m = p.get("miles").split("-");
      if (m.length === 2 && !isNaN(m[0]) && !isNaN(m[1])) {
        $(ids.milesMin).value = m[0];
        $(ids.milesMax).value = m[1];
        $(ids.milesMinNum).value = m[0];
        $(ids.milesMaxNum).value = m[1];
      }
    }
    if (p.has("sort")) {
      var s = p.get("sort").split(":");
      var known = COLUMNS.some(function (c) { return c.key === s[0]; });
      if (known && (s[1] === "asc" || s[1] === "desc")) { state.sort = { key: s[0], dir: s[1] }; }
    }
  }

  function setDefaults() {
    $(ids.campus).value = "";
    $(ids.city).value = "";
    $(ids.year).value = "";
    $(ids.beds).value = "any";
    $(ids.pmin).value = "10000";
    $(ids.pmax).value = "5000000";
    $(ids.garage).value = "any";
    $(ids.basement).value = "any";
    $(ids.fireplace).value = "any";
    $(ids.areaMin).value = state.bounds.areaLo;
    $(ids.areaMax).value = state.bounds.areaHi;
    $(ids.areaMinNum).value = state.bounds.areaLo;
    $(ids.areaMaxNum).value = state.bounds.areaHi;
    $(ids.milesMin).value = state.bounds.milesLo;
    $(ids.milesMax).value = state.bounds.milesHi;
    $(ids.milesMinNum).value = state.bounds.milesLo;
    $(ids.milesMaxNum).value = state.bounds.milesHi;
    state.sort = { key: "n", dir: "desc" };
  }

  // Sort icon: a pair of triangles, with the active direction filled in.
  function sortIcon(dir) {
    var up = dir === "asc" ? "is-on" : "";
    var down = dir === "desc" ? "is-on" : "";
    return "<svg class=\"sort-icon\" viewBox=\"0 0 10 12\" aria-hidden=\"true\" focusable=\"false\">" +
      "<path class=\"sort-up " + up + "\" d=\"M5 1 9 5H1z\"/>" +
      "<path class=\"sort-down " + down + "\" d=\"M5 11 1 7h8z\"/></svg>";
  }

  function sortValue(row, key) {
    if (key === "city") { return row.city; }
    if (key === "n") { return row.n; }
    if (key === "medianPrice") { return row.medianPrice; }
    if (key === "medianDays") { return row.medianDays; }
    return row.medianMiles;
  }

  function renderTable(rows) {
    var wrap = $("explore-table");
    var sorted = rows.slice().sort(function (a, b) {
      var va = sortValue(a, state.sort.key);
      var vb = sortValue(b, state.sort.key);
      // Missing values always go last, whichever direction is chosen.
      if (va === null && vb === null) { return a.city.localeCompare(b.city); }
      if (va === null) { return 1; }
      if (vb === null) { return -1; }
      var diff = typeof va === "string" ? va.localeCompare(vb) : va - vb;
      if (diff === 0) { diff = a.city.localeCompare(b.city); return diff; }
      return state.sort.dir === "asc" ? diff : -diff;
    });

    var html = "<table class=\"data-table sortable stack\"><caption>Each city under the current filters</caption><thead><tr>";
    COLUMNS.forEach(function (c) {
      var active = state.sort.key === c.key;
      var dir = active ? state.sort.dir : "none";
      var ariaSort = active ? (dir === "asc" ? "ascending" : "descending") : "none";
      html += "<th scope=\"col\"" + (c.num ? " class=\"num\"" : "") + " aria-sort=\"" + ariaSort + "\">" +
        "<button type=\"button\" class=\"sort-button\" data-sort=\"" + c.key + "\">" +
        "<span>" + esc(c.label) + "</span>" + sortIcon(dir) + "</button></th>";
    });
    html += "</tr></thead><tbody>";
    sorted.forEach(function (r) {
      html += "<tr>" +
        "<td data-label=\"City\">" + esc(r.city) + "</td>" +
        "<td class=\"num\" data-label=\"Sales\">" + integer.format(r.n) + "</td>" +
        "<td class=\"num\" data-label=\"Median sale price\">" + fmtMoney(r.medianPrice) + "</td>" +
        "<td class=\"num\" data-label=\"Median days on market\">" + fmtDays(r.medianDays) + "</td>" +
        "<td class=\"num\" data-label=\"Median miles to campus\">" + (r.medianMiles === null ? "–" : oneDecimal.format(r.medianMiles)) + "</td>" +
        "</tr>";
    });
    html += "</tbody></table>";
    wrap.innerHTML = html;

    wrap.querySelectorAll("button[data-sort]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-sort");
        if (state.sort.key === key) {
          state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
        } else {
          state.sort = { key: key, dir: key === "city" ? "asc" : "desc" };
        }
        render();
      });
    });
  }

  // Compare panel: two choices, each a city or a campus area, using the other filters.
  function renderCompare(base) {
    var picks = [$(ids.cmpA).value, $(ids.cmpB).value];
    var cols = picks.map(function (value) {
      if (!value) { return null; }
      var parts = value.split("|");
      var kind = parts[0];
      var name = parts.slice(1).join("|");
      var rows = base.filter(function (r) { return kind === "city" ? r.city === name : r.campus === name; });
      var s = Analysis.summarize(rows);
      return { name: name, s: s };
    });

    var metrics = [
      { label: "Sales", fn: function (s) { return integer.format(s.n); } },
      { label: "Median sale price", fn: function (s) { return fmtMoney(s.medianPrice); } },
      { label: "Median days on market", fn: function (s) { return fmtDays(s.medianDays); } },
      { label: "Median miles to campus", fn: function (s) { return s.medianMiles === null ? "–" : oneDecimal.format(s.medianMiles); } }
    ];

    var html = "<table class=\"data-table compare-table stack\"><thead><tr><th scope=\"col\">Measure</th>";
    cols.forEach(function (c) {
      html += "<th scope=\"col\" class=\"num\">" + (c ? esc(c.name) : "Not chosen") + "</th>";
    });
    html += "</tr></thead><tbody>";
    metrics.forEach(function (m) {
      html += "<tr><td data-label=\"Measure\">" + m.label + "</td>";
      cols.forEach(function (c) {
        html += "<td class=\"num\" data-label=\"" + esc(c ? c.name : "Not chosen") + "\">" + (c ? m.fn(c.s) : "–") + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table>";
    $("compare-table").innerHTML = html;
  }

  // ---- Map ---------------------------------------------------------------------------
  // Each place sits at the median latitude and longitude of its sales. The map is drawn
  // as plain SVG, with no basemap, so it needs no outside service.

  var MAP_W = 640;
  var MAP_LON = { min: -124, max: -75 };
  var MAP_LAT = { min: 27, max: 46 };
  var MAP_H = Math.round(MAP_W * (MAP_LAT.max - MAP_LAT.min) / ((MAP_LON.max - MAP_LON.min) * 0.8));

  function projectPoint(lat, lon) {
    return [
      (lon - MAP_LON.min) / (MAP_LON.max - MAP_LON.min) * MAP_W,
      (MAP_LAT.max - lat) / (MAP_LAT.max - MAP_LAT.min) * MAP_H
    ];
  }

  function placesFor(mode) {
    var keyOf = mode === "campus" ? function (r) { return r.campus; } : function (r) { return r.city; };
    var located = state.rows.filter(function (r) { return r.lat !== null && r.lon !== null; });
    var g = {};
    var keys = [];
    located.forEach(function (r) {
      var k = keyOf(r);
      if (!g[k]) { g[k] = { lats: [], lons: [] }; keys.push(k); }
      g[k].lats.push(r.lat);
      g[k].lons.push(r.lon);
    });
    return keys.map(function (k) {
      return { name: k, lat: Analysis.median(g[k].lats), lon: Analysis.median(g[k].lons) };
    });
  }

  function selectedFor(mode) {
    return mode === "campus" ? $(ids.campus).value : $(ids.city).value;
  }

  function renderMap(filtered) {
    var mode = state.mapMode;
    var places = state.places[mode];
    var counts = {};
    filtered.forEach(function (r) {
      var k = mode === "campus" ? r.campus : r.city;
      counts[k] = (counts[k] || 0) + 1;
    });
    var selected = selectedFor(mode);
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + MAP_W + " " + MAP_H);
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "Map of " + (mode === "campus" ? "campus areas" : "cities") + ". Select a place to filter the page.");
    svg.setAttribute("class", "map-svg");

    function line(x1, y1, x2, y2) {
      var l = document.createElementNS(NS, "line");
      l.setAttribute("x1", x1); l.setAttribute("y1", y1); l.setAttribute("x2", x2); l.setAttribute("y2", y2);
      l.setAttribute("class", "map-grid");
      svg.appendChild(l);
    }
    function label(text, x, y, cls) {
      var t = document.createElementNS(NS, "text");
      t.setAttribute("x", x); t.setAttribute("y", y); t.setAttribute("class", cls);
      t.textContent = text;
      svg.appendChild(t);
    }
    [-120, -110, -100, -90, -80].forEach(function (lon) {
      var p = projectPoint(MAP_LAT.max, lon);
      line(p[0], 0, p[0], MAP_H);
      label(Math.abs(lon) + "°W", p[0] + 3, MAP_H - 6, "map-axis");
    });
    [30, 35, 40, 45].forEach(function (lat) {
      var p = projectPoint(lat, MAP_LON.min);
      line(0, p[1], MAP_W, p[1]);
      label(lat + "°N", 4, p[1] - 4, "map-axis");
    });

    places.forEach(function (pl) {
      var n = counts[pl.name] || 0;
      var xy = projectPoint(pl.lat, pl.lon);
      var isSel = pl.name === selected;
      var g = document.createElementNS(NS, "g");
      g.setAttribute("class", "map-place" + (isSel ? " is-selected" : "") + (n === 0 ? " is-empty" : ""));
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "0");
      g.setAttribute("aria-pressed", isSel ? "true" : "false");
      g.setAttribute("aria-label", pl.name + ": " + integer.format(n) + " sales under the filters");
      var title = document.createElementNS(NS, "title");
      title.textContent = pl.name + ": " + integer.format(n) + " sales under the filters. Select to filter.";
      g.appendChild(title);
      var dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", xy[0]); dot.setAttribute("cy", xy[1]);
      dot.setAttribute("r", (4 + Math.sqrt(n) / 5).toFixed(1));
      g.appendChild(dot);
      g.addEventListener("click", function () { selectPlace(pl.name); });
      g.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectPlace(pl.name); }
      });
      svg.appendChild(g);
      if (isSel) {
        label(pl.name, xy[0] + 10, xy[1] + 4, "map-label");
      }
    });

    var box = $("explore-map");
    box.innerHTML = "";
    box.appendChild(svg);

    // Some places sit a few miles apart and their dots overlap at this scale, so every place
    // is also a button below the map.
    var chips = $("map-chips");
    chips.innerHTML = "";
    places.forEach(function (pl) {
      var n = counts[pl.name] || 0;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip" + (pl.name === selected ? " is-selected" : "");
      btn.setAttribute("aria-pressed", pl.name === selected ? "true" : "false");
      btn.textContent = pl.name + " (" + integer.format(n) + ")";
      btn.addEventListener("click", function () { selectPlace(pl.name); });
      chips.appendChild(btn);
    });
    $("map-note").textContent = (mode === "campus" ? "Campus areas" : "Cities") +
      " are placed at the median location of their sales. Select a dot to filter the page to it; select it again to clear.";
  }

  function selectPlace(name) {
    var id = state.mapMode === "campus" ? ids.campus : ids.city;
    $(id).value = $(id).value === name ? "" : name;
    update();
  }

  function setMapMode(mode) {
    state.mapMode = mode;
    $("map-mode-city").setAttribute("aria-pressed", mode === "city" ? "true" : "false");
    $("map-mode-campus").setAttribute("aria-pressed", mode === "campus" ? "true" : "false");
    render();
  }

  // ---- Chart under the filters ----------------------------------------------------

  function renderExploreChart(rows, selectedCity) {
    var summaries = Analysis.summarizeByCity(rows, state.cities).filter(function (s) { return s.n > 0; });
    summaries.sort(function (a, b) { return b.medianPrice - a.medianPrice || a.city.localeCompare(b.city); });
    if (summaries.length === 0) {
      $("explore-chart").innerHTML = "";
      return;
    }
    Charts.barChart($("explore-chart"), {
      ariaLabel: "Bar chart of the median sale price in each city under the current filters",
      axisLabel: "Median sale price under the current filters",
      format: function (v) { return money.format(Math.round(v)); },
      axisFormat: function (v) {
        if (Math.abs(v) >= 1000000) { return "$" + oneDecimal.format(v / 1000000) + "M"; }
        return "$" + integer.format(Math.round(v / 1000)) + "K";
      },
      items: summaries.map(function (s) {
        return {
          label: s.city,
          value: s.medianPrice,
          highlight: s.city === selectedCity,
          tip: s.city + ": median " + money.format(Math.round(s.medianPrice)) + " from " + integer.format(s.n) + " sales"
        };
      })
    });
  }

  function render() {
    var f = readFilters();
    var filtered = Analysis.filterSales(state.rows, f);
    var total = Analysis.summarize(filtered);

    $("k-sales").textContent = integer.format(total.n);
    $("k-price").textContent = fmtMoney(total.medianPrice);
    $("k-days").textContent = fmtDays(total.medianDays);
    $("k-miles").textContent = total.medianMiles === null ? "–" : oneDecimal.format(total.medianMiles);

    var message = "";
    if (total.n === 0) {
      message = "No sales match these filters. Try a wider price range or fewer feature filters.";
    }
    $("explore-message").textContent = message;

    renderMap(filtered);
    renderExploreChart(filtered, f.city);

    // The table compares cities under the filters, including the city filter, so the other cities show no sales.
    renderTable(Analysis.summarizeByCity(filtered, state.cities));

    // The comparison ignores the campus and city filters, since the two choices replace them.
    var noLocation = Object.assign({}, f, { campus: null, city: null });
    renderCompare(Analysis.filterSales(state.rows, noLocation));

    writeHash();
  }

  function update() { render(); }

  function init(rows) {
    state.rows = rows;
    state.cities = Analysis.citiesOf(rows);
    var campuses = [];
    var years = [];
    var areaLo = Infinity;
    var areaHi = -Infinity;
    var milesLo = Infinity;
    var milesHi = -Infinity;
    rows.forEach(function (r) {
      if (campuses.indexOf(r.campus) < 0) { campuses.push(r.campus); }
      if (r.year !== null && years.indexOf(r.year) < 0) { years.push(r.year); }
      if (r.valid && r.living !== null && r.living > 0) {
        areaLo = Math.min(areaLo, r.living);
        areaHi = Math.max(areaHi, r.living);
      }
      if (r.miles !== null) {
        milesLo = Math.min(milesLo, r.miles);
        milesHi = Math.max(milesHi, r.miles);
      }
    });
    campuses.sort(function (a, b) { return a.localeCompare(b); });
    years.sort(function (a, b) { return a - b; });
    state.campuses = campuses;
    state.years = years;
    state.bounds = {
      areaLo: Math.floor(areaLo),
      areaHi: Math.ceil(areaHi),
      milesLo: Math.floor(milesLo * 10) / 10,
      milesHi: Math.ceil(milesHi * 10) / 10
    };

    fillSelect(ids.campus, [{ value: "", label: "All campus areas" }].concat(
      campuses.map(function (c) { return { value: c, label: c }; })), "");
    fillSelect(ids.city, [{ value: "", label: "All cities" }].concat(
      state.cities.map(function (c) { return { value: c, label: c }; })), "");
    fillSelect(ids.year, [{ value: "", label: "All years" }].concat(
      years.map(function (y) { return { value: y, label: String(y) }; })), "");
    [ids.garage, ids.basement, ids.fireplace].forEach(function (id) {
      fillSelect(id, FEATURE_CHOICES, "any");
    });

    var compareOptions = [];
    state.cities.forEach(function (c) { compareOptions.push({ value: "city|" + c, label: "City: " + c }); });
    campuses.forEach(function (c) { compareOptions.push({ value: "campus|" + c, label: "Campus: " + c }); });
    fillSelect(ids.cmpA, compareOptions, "city|Gainesville, FL");
    fillSelect(ids.cmpB, compareOptions, "city|Athens, GA");

    // Step 1 for square feet and "any" for miles, so each slider can reach its exact bounds.
    setRangeBounds(ids.areaMin, ids.areaMax, ids.areaMinNum, ids.areaMaxNum, state.bounds.areaLo, state.bounds.areaHi, 1);
    setRangeBounds(ids.milesMin, ids.milesMax, ids.milesMinNum, ids.milesMaxNum, state.bounds.milesLo, state.bounds.milesHi, "any");
    setDefaults();
    readHash();

    // Keep the number inputs and sliders aligned with the settings from the address.
    $(ids.areaMinNum).value = $(ids.areaMin).value;
    $(ids.areaMaxNum).value = $(ids.areaMax).value;
    $(ids.milesMinNum).value = $(ids.milesMin).value;
    $(ids.milesMaxNum).value = $(ids.milesMax).value;

    wireRange("area", ids.areaMin, ids.areaMax, ids.areaMinNum, ids.areaMaxNum, state.bounds.areaLo, state.bounds.areaHi);
    wireRange("miles", ids.milesMin, ids.milesMax, ids.milesMinNum, ids.milesMaxNum, state.bounds.milesLo, state.bounds.milesHi);

    [ids.campus, ids.city, ids.year, ids.beds, ids.garage, ids.basement, ids.fireplace, ids.cmpA, ids.cmpB].forEach(function (id) {
      $(id).addEventListener("change", update);
    });
    [ids.pmin, ids.pmax].forEach(function (id) {
      $(id).addEventListener("input", update);
    });

    $("f-reset").addEventListener("click", function () {
      setDefaults();
      update();
    });

    state.places = { city: placesFor("city"), campus: placesFor("campus") };
    $("map-mode-city").addEventListener("click", function () { setMapMode("city"); });
    $("map-mode-campus").addEventListener("click", function () { setMapMode("campus"); });

    render();
  }

  window.addEventListener("hashchange", function () {
    if (!state.rows.length) { return; }
    readHash();
    render();
  });

  window.Explore = { init: init };
})();
