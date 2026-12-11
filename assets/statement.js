/* Chart behaviour for Fiscal Council statements. No dependencies, no network, no storage.
   1. Pointing anywhere over a chart picks the nearest mark ([data-tip]), shows its value in #tip,
      brings it forward and lights the matching row of the chart's data table. Pointing at a row
      of that table lights the row's marks in the chart.
   2. With a chart focused, the arrow keys step through its marks, Home and End jump to the first
      and last. Escape, a tap elsewhere, leaving the chart or scrolling the page clears it.
   3. A chart draws in when it first comes into view, unless the reader prefers reduced motion.
      The motion itself is in site.css. Without this script every chart shows in full.
   4. On narrow screens a time-series chart marked data-latest-right that scrolls sideways opens
      at its right-hand end, where the latest figures are.
   5. A data table that fits its box is taken out of the Tab order, since there is nothing to scroll.
   The tip is hidden from screen readers. They get the same figures from the data table, and a value
   picked with the arrow keys is also read out from a hidden live region. */
(function () {
  "use strict";

  // Run now and again after load: fonts and layout can settle after the
  // deferred script runs, and some engines then reset the scroll position.
  function openAtLatest() {
    var series = document.querySelectorAll("figure.chart[data-latest-right] .chartscroll");
    Array.prototype.forEach.call(series, function (box) {
      if (box.scrollWidth > box.clientWidth) box.scrollLeft = box.scrollWidth;
    });
  }
  openAtLatest();
  if (document.readyState !== "complete") window.addEventListener("load", openAtLatest);

  // Keep a table box in the Tab order only while it has something to scroll.
  var wraps = document.querySelectorAll(".tablewrap[tabindex]");
  function tabStops() {
    Array.prototype.forEach.call(wraps, function (w) {
      if (w.scrollWidth > w.clientWidth) w.setAttribute("tabindex", "0");
      else if (w !== document.activeElement) w.removeAttribute("tabindex");
    });
  }
  tabStops();
  window.addEventListener("load", tabStops);
  window.addEventListener("resize", tabStops);

  var figs = document.querySelectorAll("figure.chart");
  if (!figs.length) return;

  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && "IntersectionObserver" in window) {
    // A chart is faded only after the browser has reported it off screen, and is drawn in when it
    // arrives. One already in view, or one the browser never reports, stays as it is, so a chart
    // can never be left faded.
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var fig = en.target.closest("figure.chart");
        if (!fig.classList.contains("pending")) {
          if (en.isIntersecting) seen.unobserve(en.target);
          else fig.classList.add("pending");
          return;
        }
        if (!en.isIntersecting) return;
        seen.unobserve(en.target);
        fig.classList.add("in");
        window.setTimeout(function () {
          fig.classList.remove("pending");
          fig.classList.remove("in");
        }, 1600);
      });
    }, { threshold: 0, rootMargin: "0px 0px -15% 0px" });
    Array.prototype.forEach.call(figs, function (fig) {
      var art = fig.querySelector("svg");
      if (art) seen.observe(art);
      fig.addEventListener("focusin", function () {
        fig.classList.remove("pending");
        fig.classList.remove("in");
      });
    });
  }

  var tip = document.getElementById("tip");
  if (!tip) {
    tip = document.createElement("div");
    tip.id = "tip";
    tip.setAttribute("aria-hidden", "true");
    document.body.appendChild(tip);
  }

  function place(x, y) {
    var pad = 8;
    var w = tip.offsetWidth;
    var h = tip.offsetHeight;
    var left = Math.min(x + 14, window.innerWidth - w - pad);
    var top = Math.min(y + 14, window.innerHeight - h - pad);
    tip.style.left = Math.max(pad, left) + "px";
    tip.style.top = Math.max(pad, top) + "px";
  }

  function hide() {
    tip.style.opacity = "0";
  }

  // The part of a tip before its last colon names the row: "Mar 2026: 94.8 per cent of GDP".
  function label(el) {
    var t = el.getAttribute("data-tip");
    return t.slice(0, t.lastIndexOf(":"));
  }

  var clears = [];
  function clearAll() {
    clears.forEach(function (c) { c(); });
  }

  Array.prototype.forEach.call(figs, function (fig) {
    var svg = fig.querySelector("svg");
    var box = fig.querySelector(".chartscroll");
    var marks = fig.querySelectorAll("[data-tip]");
    var rows = fig.querySelectorAll(".chartdata tbody tr");
    if (!svg || !marks.length) return;
    var cur = -1;
    var said = null;
    if (box && fig.id) {
      var hint = document.createElement("span");
      hint.className = "vh";
      hint.id = fig.id + "-hint";
      hint.textContent = "Use the arrow keys to read each value.";
      box.appendChild(hint);
      box.setAttribute("aria-describedby", hint.id);
      said = document.createElement("p");
      said.className = "vh";
      said.setAttribute("aria-live", "polite");
      fig.appendChild(said);
    }

    function rowName(row) {
      var th = row.querySelector("th");
      return th ? th.textContent.trim() : "";
    }

    function unlight() {
      svg.classList.remove("has-on");
      Array.prototype.forEach.call(marks, function (m) { m.classList.remove("on"); });
      Array.prototype.forEach.call(rows, function (r) { r.classList.remove("on"); });
    }

    function clear() {
      unlight();
      cur = -1;
      hide();
    }
    clears.push(clear);

    function centre(el) {
      var b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top };
    }

    function pick(i, x, y) {
      var el = marks[i];
      unlight();
      cur = i;
      el.classList.add("on");
      svg.classList.add("has-on");
      var name = label(el);
      Array.prototype.forEach.call(rows, function (r) {
        if (rowName(r) === name) r.classList.add("on");
      });
      tip.textContent = el.getAttribute("data-tip");
      if (x === undefined) {
        if (said) said.textContent = el.getAttribute("data-tip");
        var c = centre(el);
        x = c.x;
        y = c.y;
      }
      place(x, y);
      tip.style.opacity = "1";
    }

    function nearest(px) {
      var best = 0;
      var gap = Infinity;
      Array.prototype.forEach.call(marks, function (m, i) {
        var d = Math.abs(centre(m).x - px);
        if (d < gap) {
          gap = d;
          best = i;
        }
      });
      return best;
    }

    svg.addEventListener("mousemove", function (e) { pick(nearest(e.clientX), e.clientX, e.clientY); });
    svg.addEventListener("mouseleave", clear);
    svg.addEventListener("click", function (e) {
      e.stopPropagation();
      pick(nearest(e.clientX), e.clientX, e.clientY);
    });

    if (box) {
      box.addEventListener("keydown", function (e) {
        var n = marks.length;
        var i;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") i = cur < 0 ? 0 : Math.min(n - 1, cur + 1);
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") i = cur < 0 ? n - 1 : Math.max(0, cur - 1);
        else if (e.key === "Home") i = 0;
        else if (e.key === "End") i = n - 1;
        else return;
        e.preventDefault();
        var b = marks[i].getBoundingClientRect();
        var v = box.getBoundingClientRect();
        if (b.left < v.left || b.right > v.right) {
          box.scrollLeft += b.left - v.left - (v.width - b.width) / 2;
          // The box's scroll event clears the tip, so pick after it has fired.
          window.requestAnimationFrame(function () { pick(i); });
        } else {
          pick(i);
        }
      });
      box.addEventListener("blur", clear);
    }

    Array.prototype.forEach.call(rows, function (r) {
      r.addEventListener("mouseenter", function () {
        var name = rowName(r);
        unlight();
        hide();
        r.classList.add("on");
        Array.prototype.forEach.call(marks, function (m) {
          if (label(m) === name) {
            m.classList.add("on");
            svg.classList.add("has-on");
          }
        });
      });
      r.addEventListener("mouseleave", clear);
    });
  });

  document.addEventListener("click", clearAll);
  window.addEventListener("scroll", clearAll, { passive: true });
  Array.prototype.forEach.call(document.querySelectorAll(".chartscroll"), function (box) {
    box.addEventListener("scroll", clearAll, { passive: true });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" || e.key === "Esc") clearAll();
  });
})();
