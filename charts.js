/*
 * Hand-written SVG charts: horizontal bar, scatter and slope. No library, so the page
 * works without a CDN. Each chart is an SVG with a viewBox, so it scales to the container width.
 * Colors come from CSS custom properties, so the charts follow light and dark mode.
 */
(function (global) {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs, parent) {
    var node = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    }
    if (parent) { parent.appendChild(node); }
    return node;
  }

  function svgText(content, attrs, parent) {
    var node = svgEl("text", attrs, parent);
    node.textContent = content;
    return node;
  }

  // Tooltips in the site's style. One shared box follows the pointer, or sits by the element
  // when it gets keyboard focus. Elements with a tooltip can be reached with Tab.
  var tipBox = null;

  function ensureTipBox() {
    if (!tipBox) {
      tipBox = document.createElement("div");
      tipBox.className = "chart-tip";
      tipBox.setAttribute("role", "tooltip");
      tipBox.hidden = true;
      document.body.appendChild(tipBox);
    }
    return tipBox;
  }

  function showTip(text, x, y) {
    var box = ensureTipBox();
    box.textContent = text;
    box.hidden = false;
    var left = Math.min(x + 14, window.innerWidth - box.offsetWidth - 8);
    box.style.left = Math.max(8, left) + "px";
    box.style.top = (y + 14) + "px";
  }

  function hideTip() {
    if (tipBox) { tipBox.hidden = true; }
  }

  function withTooltip(node, tip) {
    node.setAttribute("tabindex", "0");
    node.setAttribute("data-tip", tip);
    node.classList.add("has-tip");
    node.addEventListener("mousemove", function (e) { showTip(tip, e.clientX, e.clientY); });
    node.addEventListener("mouseenter", function (e) { showTip(tip, e.clientX, e.clientY); });
    node.addEventListener("mouseleave", hideTip);
    node.addEventListener("focus", function () {
      var r = node.getBoundingClientRect();
      showTip(tip, r.right, r.top + r.height / 2);
    });
    node.addEventListener("blur", hideTip);
    return node;
  }

  // A round step size (1, 2, 2.5, 5 or 10 times a power of ten) for about n ticks across span.
  function niceStep(span, n) {
    var raw = span / n;
    var pow = Math.pow(10, Math.floor(Math.log10(raw)));
    var f = raw / pow;
    var nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * pow;
  }

  function ticksBetween(min, max, n) {
    var step = niceStep(max - min, n);
    var out = [];
    var v = Math.floor(min / step) * step;
    while (v <= max + step * 1e-9) {
      out.push(Math.round(v / step) * step);
      v += step;
    }
    return out;
  }

  function fmtAxis(v, format) {
    return format ? format(v) : String(v);
  }

  /*
   * Horizontal bar chart.
   * opts.items: [{ label, value, highlight, tip }]. Items keep the order given.
   * opts.format: formats the value label and tooltip. opts.axisFormat: formats tick labels.
   * opts.axisLabel: caption under the value axis. opts.ariaLabel: text for screen readers.
   */
  function barChart(container, opts) {
    var items = opts.items;
    var W = 640;
    var labelW = 150;
    var rightPad = 96;
    var top = 10;
    var rowH = 28;
    var axisH = 52;
    var H = top + items.length * rowH + axisH;
    var plotW = W - labelW - rightPad;

    var values = items.map(function (it) { return it.value; });
    var lo0 = Math.min(0, Math.min.apply(null, values));
    var hi0 = Math.max(0, Math.max.apply(null, values));
    // Extra room beyond the largest bar so its value label fits.
    var lo = lo0 < 0 ? lo0 * 1.4 : 0;
    var hi = hi0 > 0 ? hi0 * 1.4 : 0;
    if (hi === lo) { hi = 1; }
    var ticks = ticksBetween(lo, hi, 4);
    var xOf = function (v) { return labelW + (v - lo) / (hi - lo) * plotW; };

    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      role: "img",
      "aria-label": opts.ariaLabel || "Bar chart",
      "class": "chart-svg"
    });

    // Gridlines and tick labels.
    var plotBottom = top + items.length * rowH;
    ticks.forEach(function (t) {
      svgEl("line", {
        x1: xOf(t), x2: xOf(t), y1: top, y2: plotBottom,
        "class": t === 0 ? "chart-zero" : "chart-grid"
      }, svg);
      svgText(fmtAxis(t, opts.axisFormat), {
        x: xOf(t), y: plotBottom + 18, "text-anchor": "middle", "class": "chart-tick"
      }, svg);
    });

    if (opts.axisLabel) {
      svgText(opts.axisLabel, {
        x: labelW + plotW / 2, y: H - 8, "text-anchor": "middle", "class": "chart-axis-label"
      }, svg);
    }

    items.forEach(function (it, i) {
      var y = top + i * rowH;
      var zeroX = xOf(0);
      var endX = xOf(it.value);
      var x = Math.min(zeroX, endX);
      var w = Math.abs(endX - zeroX);

      svgText(it.label, {
        x: 4, y: y + rowH / 2 + 4.5, "class": it.highlight ? "chart-cat chart-cat-hi" : "chart-cat"
      }, svg);

      var bar = svgEl("rect", {
        x: x, y: y + 6, width: Math.max(w, 1), height: rowH - 12, rx: 2,
        "class": it.highlight ? "bar bar-hi" : "bar"
      }, svg);
      withTooltip(bar, it.tip || (it.label + ": " + fmtAxis(it.value, opts.format)));

      // Value label sits past the end of the bar: right of positive bars, left of negative ones.
      var positive = it.value >= 0;
      svgText(opts.format ? opts.format(it.value) : String(it.value), {
        x: positive ? endX + 6 : endX - 6,
        y: y + rowH / 2 + 4.5,
        "text-anchor": positive ? "start" : "end",
        "class": it.highlight ? "chart-value chart-value-hi" : "chart-value"
      }, svg);
    });

    container.innerHTML = "";
    container.appendChild(svg);
  }

  /*
   * Scatter chart with a reference diagonal (y = x).
   * opts.points: [{ label, x, y, highlight, tip }]. opts.xLabel, opts.yLabel, opts.format.
   */
  function scatterChart(container, opts) {
    var pts = opts.points;
    var W = 640;
    var H = 400;
    var m = { left: 72, right: 20, top: 16, bottom: 52 };
    var plotW = W - m.left - m.right;
    var plotH = H - m.top - m.bottom;

    var xs = pts.map(function (p) { return p.x; });
    var ys = pts.map(function (p) { return p.y; });
    var lo = Math.min(Math.min.apply(null, xs), Math.min.apply(null, ys));
    var hi = Math.max(Math.max.apply(null, xs), Math.max.apply(null, ys));
    var step = niceStep(hi - lo, 5);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    var ticks = ticksBetween(lo, hi, 5);

    var xOf = function (v) { return m.left + (v - lo) / (hi - lo) * plotW; };
    var yOf = function (v) { return m.top + plotH - (v - lo) / (hi - lo) * plotH; };

    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      role: "img",
      "aria-label": opts.ariaLabel || "Scatter chart",
      "class": "chart-svg"
    });

    ticks.forEach(function (t) {
      svgEl("line", { x1: xOf(t), x2: xOf(t), y1: m.top, y2: m.top + plotH, "class": "chart-grid" }, svg);
      svgEl("line", { x1: m.left, x2: m.left + plotW, y1: yOf(t), y2: yOf(t), "class": "chart-grid" }, svg);
      svgText(opts.format(t), { x: xOf(t), y: m.top + plotH + 18, "text-anchor": "middle", "class": "chart-tick" }, svg);
      svgText(opts.format(t), { x: m.left - 8, y: yOf(t) + 4, "text-anchor": "end", "class": "chart-tick" }, svg);
    });

    // Reference line: where the mean would equal the median.
    svgEl("line", {
      x1: xOf(lo), y1: yOf(lo), x2: xOf(hi), y2: yOf(hi), "class": "chart-ref"
    }, svg);
    svgText("mean = median", {
      x: xOf(hi) - 6, y: yOf(hi) + 16, "text-anchor": "end", "class": "chart-note"
    }, svg);

    svgText(opts.xLabel, {
      x: m.left + plotW / 2, y: H - 10, "text-anchor": "middle", "class": "chart-axis-label"
    }, svg);
    svgText(opts.yLabel, {
      x: 0, y: 0, "text-anchor": "middle", "class": "chart-axis-label",
      transform: "translate(16," + (m.top + plotH / 2) + ") rotate(-90)"
    }, svg);

    pts.forEach(function (p) {
      var c = svgEl("circle", {
        cx: xOf(p.x), cy: yOf(p.y), r: p.highlight ? 7 : 5,
        "class": p.highlight ? "dot dot-hi" : "dot"
      }, svg);
      withTooltip(c, p.tip || (p.label + ": " + opts.format(p.x) + " median, " + opts.format(p.y) + " mean"));
      if (p.highlight) {
        svgText(p.label, {
          x: xOf(p.x) + 10, y: yOf(p.y) + 4, "class": "chart-value chart-value-hi"
        }, svg);
      }
    });

    container.innerHTML = "";
    container.appendChild(svg);
  }

  /*
   * Slope chart: each city's rank on the left (all rows) and on the right (valid prices).
   * opts.rows: [{ label, before, after, highlight, tip }]. Ranks are 1 to n.
   */
  function slopeChart(container, opts) {
    var rows = opts.rows;
    var n = rows.length;
    var W = 640;
    var rowH = 22;
    var top = 56;
    var H = top + n * rowH + 16;
    var leftX = 250;
    var rightX = 390;
    var yOf = function (rank) { return top + (rank - 1) * rowH + rowH / 2; };

    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      role: "img",
      "aria-label": opts.ariaLabel || "Slope chart",
      "class": "chart-svg"
    });

    svgText(opts.leftTitle, { x: leftX, y: 24, "text-anchor": "end", "class": "chart-axis-label" }, svg);
    svgText(opts.rightTitle, { x: rightX, y: 24, "text-anchor": "start", "class": "chart-axis-label" }, svg);
    svgText("Rank 1 is the highest mean", { x: W / 2, y: H - 4, "text-anchor": "middle", "class": "chart-note" }, svg);

    rows.forEach(function (r) {
      var line = svgEl("line", {
        x1: leftX, y1: yOf(r.before), x2: rightX, y2: yOf(r.after),
        "class": r.highlight ? "slope slope-hi" : "slope"
      }, svg);
      withTooltip(line, r.tip || (r.label + ": rank " + r.before + " to " + r.after));
    });

    rows.forEach(function (r) {
      svgText(r.label + "  " + r.before, {
        x: leftX - 8, y: yOf(r.before) + 4, "text-anchor": "end",
        "class": r.highlight ? "chart-cat chart-cat-hi" : "chart-cat"
      }, svg);
      svgText(r.after + "  " + r.label, {
        x: rightX + 8, y: yOf(r.after) + 4, "text-anchor": "start",
        "class": r.highlight ? "chart-cat chart-cat-hi" : "chart-cat"
      }, svg);
      svgEl("circle", { cx: leftX, cy: yOf(r.before), r: 3, "class": r.highlight ? "dot dot-hi" : "dot" }, svg);
      svgEl("circle", { cx: rightX, cy: yOf(r.after), r: 3, "class": r.highlight ? "dot dot-hi" : "dot" }, svg);
    });

    container.innerHTML = "";
    container.appendChild(svg);
  }

  global.Charts = {
    barChart: barChart,
    scatterChart: scatterChart,
    slopeChart: slopeChart
  };
})(window);
