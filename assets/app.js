/* Accessibility Reference · app logic. No dependencies. */
(function () {
  "use strict";

  /* ================= Colour math ================= */

  function parseHex(str) {
    if (typeof str !== "string") return null;
    var s = str.trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split("").map(function (c) { return c + c; }).join("");
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function toHex(rgb) {
    return "#" + rgb.map(function (v) {
      var h = Math.round(Math.max(0, Math.min(255, v))).toString(16);
      return h.length === 1 ? "0" + h : h;
    }).join("").toUpperCase();
  }

  // WCAG 2.x relative luminance and ratio
  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function luminance(rgb) { return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]); }
  function ratio(a, b) {
    var la = luminance(a), lb = luminance(b);
    var hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  // APCA 0.0.98G-4g (W3 constants)
  function apcaY(rgb) {
    var y = 0.2126729 * Math.pow(rgb[0] / 255, 2.4) +
            0.7151522 * Math.pow(rgb[1] / 255, 2.4) +
            0.0721750 * Math.pow(rgb[2] / 255, 2.4);
    return y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414);
  }
  function apca(text, bg) {
    var yt = apcaY(text), yb = apcaY(bg), out;
    if (Math.abs(yb - yt) < 0.0005) return 0;
    if (yb > yt) {
      var s = (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14;
      out = s < 0.1 ? 0 : s - 0.027;
    } else {
      var r = (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
      out = r > -0.1 ? 0 : r + 0.027;
    }
    return out * 100;
  }

  // HSL for the nearest-passing search
  function rgbToHsl(rgb) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(hsl) {
    var h = hsl[0], s = hsl[1], l = hsl[2];
    if (s === 0) return [l * 255, l * 255, l * 255];
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255];
  }
  function nearestPassing(fg, bg, target) {
    if (ratio(fg, bg) >= target) return null;
    var hsl = rgbToHsl(fg), best = null;
    [-1, 1].forEach(function (dir) {
      for (var l = hsl[2]; l >= 0 && l <= 1; l += dir * 0.002) {
        var c = hslToRgb([hsl[0], hsl[1], l]).map(Math.round);
        if (ratio(c, bg) >= target) {
          var d = Math.abs(l - hsl[2]);
          if (!best || d < best.d) best = { d: d, rgb: c };
          break;
        }
      }
    });
    return best ? best.rgb : null;
  }

  function fmtRatio(r) { return (Math.floor(r * 100) / 100).toFixed(2) + ":1"; }
  function fmtLc(lc) { var v = Math.round(lc * 10) / 10; return "Lc " + (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(1); }
  function verdict(pass, label) {
    return '<span class="v ' + (pass ? "v-pass" : "v-fail") + '">' + (label || (pass ? "Passes" : "Fails")) + "</span>";
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ================= Router ================= */

  var views = Array.prototype.slice.call(document.querySelectorAll(".view"));
  var links = Array.prototype.slice.call(document.querySelectorAll(".nav-link"));
  var rail = document.getElementById("rail");
  var menuBtn = document.getElementById("menu-btn");
  var first = true;

  function route() {
    var raw = location.hash.slice(1);
    var name = raw.split("?")[0] || "contrast";
    var view = document.getElementById(name);
    if (!view || !view.classList.contains("view")) { name = "contrast"; view = document.getElementById(name); }
    views.forEach(function (v) { v.hidden = v !== view; });
    links.forEach(function (a) {
      if (a.getAttribute("href") === "#" + name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    document.title = view.getAttribute("data-title") + " · Accessibility Reference";
    if (name === "contrast") readQuery(raw);
    closeMenu();
    if (!first) { window.scrollTo(0, 0); view.focus({ preventScroll: true }); }
    first = false;
  }
  window.addEventListener("hashchange", route);

  function closeMenu() { rail.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", "false"); }
  menuBtn.addEventListener("click", function () {
    var open = !rail.classList.contains("is-open");
    rail.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && rail.classList.contains("is-open")) { closeMenu(); menuBtn.focus(); }
  });

  /* ================= Contrast checker ================= */

  var SIZES = [
    { label: "14px bold", px: 14, weight: 700, large: false, apca: 75 },
    { label: "16px regular", px: 16, weight: 400, large: false, apca: 75 },
    { label: "18.66px bold", px: 18.66, weight: 700, large: true, apca: 60 },
    { label: "24px regular", px: 24, weight: 400, large: true, apca: 60 },
    { label: "36px regular", px: 36, weight: 400, large: true, apca: 45 }
  ];
  var PAIRS = [
    { name: "Near-black body", fg: "#0B1320", bg: "#FFFFFF", sample: "The quick brown fox" },
    { name: "Muted grey label", fg: "#6B7587", bg: "#FFFFFF", sample: "The quick brown fox" },
    { name: "Placeholder grey", fg: "#A5ADBC", bg: "#FFFFFF", sample: "The quick brown fox" },
    { name: "Button on blue", fg: "#FFFFFF", bg: "#3F5A99", sample: "Send offer" },
    { name: "White on near-black", fg: "#FFFFFF", bg: "#1A1B1E", sample: "Account settings" },
    { name: "Grey on dark", fg: "#9A9B9E", bg: "#1A1B1E", sample: "Subtle label text" },
    { name: "Blue link on off-white", fg: "#3F5A99", bg: "#F8F7F4", sample: "Configure cookies" },
    { name: "White on green", fg: "#FFFFFF", bg: "#2E8F5C", sample: "Payment received" }
  ];

  var state = { fg: parseHex("#6A6A63"), bg: parseHex("#FFFFFF"), size: 1 };
  var el = function (id) { return document.getElementById(id); };
  var fgHex = el("fg-hex"), bgHex = el("bg-hex"), fgPick = el("fg-pick"), bgPick = el("bg-pick"), sizeSel = el("size");
  var liveTimer;

  function readQuery(raw) {
    var q = raw.split("?")[1];
    if (!q) return;
    var params = {};
    q.split("&").forEach(function (kv) { var p = kv.split("="); params[p[0]] = decodeURIComponent(p[1] || ""); });
    var f = parseHex(params.fg), b = parseHex(params.bg), s = parseInt(params.size, 10);
    if (f) state.fg = f;
    if (b) state.bg = b;
    if (s >= 0 && s < SIZES.length) state.size = s;
    syncInputs();
    renderChecker();
  }
  function writeQuery() {
    var h = "#contrast?fg=" + toHex(state.fg).slice(1) + "&bg=" + toHex(state.bg).slice(1) + "&size=" + state.size;
    if (location.hash !== h && (location.hash === "" || location.hash.indexOf("#contrast") === 0)) history.replaceState(null, "", h);
  }
  function syncInputs() {
    fgHex.value = toHex(state.fg); bgHex.value = toHex(state.bg);
    fgPick.value = toHex(state.fg).toLowerCase(); bgPick.value = toHex(state.bg).toLowerCase();
    sizeSel.value = String(state.size);
    setInvalid(fgHex, "fg-err", false); setInvalid(bgHex, "bg-err", false);
  }
  function setInvalid(input, errId, bad) {
    input.setAttribute("aria-invalid", bad ? "true" : "false");
    el(errId).hidden = !bad;
  }

  function renderChecker() {
    var fg = state.fg, bg = state.bg, size = SIZES[state.size];
    var r = ratio(fg, bg), lc = apca(fg, bg), alc = Math.abs(lc);
    var spec = el("specimen");
    spec.style.background = toHex(bg);
    spec.style.color = toHex(fg);
    spec.style.setProperty("--spec-size", size.px + "px");
    spec.style.setProperty("--spec-weight", size.weight);
    var btn = el("spec-btn"); btn.style.background = toHex(fg); btn.style.color = toHex(bg);

    el("ratio").textContent = fmtRatio(r);
    el("lc").textContent = fmtLc(lc);

    var aa = size.large ? 3 : 4.5, aaa = size.large ? 4.5 : 7;
    var rows = [
      { name: "WCAG 2.x AA, text", sub: "1.4.3 · " + size.label, need: aa + ":1", pass: r >= aa },
      { name: "WCAG 2.x AAA, text", sub: "1.4.6 · " + size.label, need: aaa + ":1", pass: r >= aaa },
      { name: "WCAG 2.1 AA, UI and graphics", sub: "1.4.11 · icons, borders, focus", need: "3:1", pass: r >= 3 },
      { name: "APCA Bronze", sub: size.label + (size.apca === 75 ? " · Lc 90 preferred" : ""), need: "Lc " + size.apca, pass: alc >= size.apca }
    ];
    el("verdicts").innerHTML = rows.map(function (row) {
      return '<li class="verdict"><p class="verdict-name">' + esc(row.name) + "<span>" + esc(row.sub) + '</span></p><p class="verdict-need">needs ' + esc(row.need) + "</p><p>" + verdict(row.pass) + "</p></li>";
    }).join("");

    var fixes = [{ label: "AA", t: aa }, { label: "AAA", t: aaa }].map(function (f) {
      var c = nearestPassing(fg, bg, f.t);
      if (!c) return '<li class="fix"><span class="fix-chip" style="background:' + toHex(fg) + '"></span><p class="fix-text">' + f.label + ": the current colour already passes</p><span></span></li>";
      return '<li class="fix"><span class="fix-chip" style="background:' + toHex(c) + '"></span><p class="fix-text">' + f.label + ' <span class="mono">' + toHex(c) + '</span> <span class="muted">· ' + fmtRatio(ratio(c, bg)) + '</span></p><button type="button" class="btn btn-sm" data-use="' + toHex(c) + '">Use<span class="sr-only"> ' + toHex(c) + " for " + f.label + "</span></button></li>";
    });
    el("fix-list").innerHTML = fixes.join("");

    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () {
      el("cc-live").textContent = fmtRatio(r).replace(":", " to ") + ", " + fmtLc(lc) + ". " +
        (rows[0].pass ? "Passes" : "Fails") + " AA, " + (rows[1].pass ? "passes" : "fails") + " AAA, " +
        (rows[3].pass ? "passes" : "fails") + " APCA.";
    }, 600);
    writeQuery();
  }

  function onHex(input, key, errId) {
    input.addEventListener("input", function () {
      var v = input.value.trim();
      var c = parseHex(v);
      if (c && (v.replace("#", "").length === 6 || v.replace("#", "").length === 3)) {
        state[key] = c; setInvalid(input, errId, false);
        (key === "fg" ? fgPick : bgPick).value = toHex(c).toLowerCase();
        renderChecker();
      }
    });
    input.addEventListener("blur", function () {
      var c = parseHex(input.value);
      if (!c) setInvalid(input, errId, true);
      else { input.value = toHex(c); setInvalid(input, errId, false); }
    });
  }
  onHex(fgHex, "fg", "fg-err");
  onHex(bgHex, "bg", "bg-err");
  fgPick.addEventListener("input", function () { state.fg = parseHex(fgPick.value); fgHex.value = toHex(state.fg); setInvalid(fgHex, "fg-err", false); renderChecker(); });
  bgPick.addEventListener("input", function () { state.bg = parseHex(bgPick.value); bgHex.value = toHex(state.bg); setInvalid(bgHex, "bg-err", false); renderChecker(); });
  sizeSel.addEventListener("change", function () { state.size = parseInt(sizeSel.value, 10); renderChecker(); });
  el("swap").addEventListener("click", function () { var t = state.fg; state.fg = state.bg; state.bg = t; syncInputs(); renderChecker(); });
  el("fix-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-use]"); if (!b) return;
    state.fg = parseHex(b.getAttribute("data-use")); syncInputs(); renderChecker();
    fgHex.focus();
  });

  el("presets").innerHTML = PAIRS.map(function (p, i) {
    return '<button type="button" class="preset" data-pair="' + i + '" style="color:' + p.fg + ";background:" + p.bg + '" aria-label="' + esc(p.name + ", " + p.fg + " on " + p.bg) + '" title="' + esc(p.name) + '">Aa</button>';
  }).join("");
  el("presets").addEventListener("click", function (e) {
    var b = e.target.closest("[data-pair]"); if (!b) return;
    var p = PAIRS[+b.getAttribute("data-pair")];
    state.fg = parseHex(p.fg); state.bg = parseHex(p.bg); syncInputs(); renderChecker();
  });

  /* ================= Compare table ================= */

  el("pairs-body").innerHTML = PAIRS.map(function (p) {
    var f = parseHex(p.fg), b = parseHex(p.bg), r = ratio(f, b), lc = apca(f, b);
    return "<tr>" +
      '<th scope="row"><span class="sample-chip" style="color:' + p.fg + ";background:" + p.bg + '">' + esc(p.sample) + "</span></th>" +
      '<td class="num">' + p.fg + "<br>on " + p.bg + "</td>" +
      '<td class="num">' + fmtRatio(r) + "</td>" +
      '<td class="num">' + fmtLc(lc) + "</td>" +
      "<td>" + verdict(r >= 4.5) + "</td>" +
      "<td>" + verdict(r >= 7) + "</td>" +
      "<td>" + verdict(Math.abs(lc) >= 75, Math.abs(lc) >= 90 ? "Fluent" : Math.abs(lc) >= 75 ? "Passes" : Math.abs(lc) >= 60 ? "Large only" : "Fails") + "</td>" +
      '<td><a class="btn btn-sm" href="#contrast?fg=' + p.fg.slice(1) + "&bg=" + p.bg.slice(1) + '&size=1">Open<span class="sr-only"> ' + esc(p.sample) + " in the checker</span></a></td>" +
      "</tr>";
  }).join("");

  /* ================= APCA ladder ================= */

  var LADDER = [
    { lc: 90, title: "Fluent body text", body: "Preferred for columns of body text at 18px regular or 14px bold and up." },
    { lc: 75, title: "Body text minimum", body: "The floor for body text at 18px regular, 16px medium or 14px bold. Preferred for other content text." },
    { lc: 60, title: "Other content text", body: "Text that is not body copy, at 24px regular or 16px bold and up." },
    { lc: 45, title: "Large headlines", body: "Headlines at 36px regular or 24px bold, and pictograms with fine detail." },
    { lc: 30, title: "Spot text", body: "The absolute minimum for any text: placeholders, disabled labels, copyright lines. Also solid icons." },
    { lc: 15, title: "Non-text only", body: "The minimum for dividers and outlines that must be discernible. Never for text." }
  ];
  function greyForLc(target) {
    var best = 0, bestD = 1e9, white = [255, 255, 255];
    for (var v = 0; v <= 255; v++) {
      var d = Math.abs(apca([v, v, v], white) - target);
      if (d < bestD) { bestD = d; best = v; }
    }
    return [best, best, best];
  }
  el("ladder").innerHTML = LADDER.map(function (s) {
    var g = greyForLc(s.lc), hex = toHex(g);
    return '<li class="rung"><p class="rung-lc">Lc ' + s.lc + '</p><p class="rung-sample" style="color:' + hex + '">' + esc(s.title) + "<span>" + hex + " · " + fmtRatio(ratio(g, [255, 255, 255])) + '</span></p><p class="rung-body">' + esc(s.body) + "</p></li>";
  }).join("");

  /* ================= Redlined patterns ================= */

  Array.prototype.forEach.call(document.querySelectorAll("[data-notes]"), function (ol) {
    var notes = JSON.parse(ol.getAttribute("data-notes"));
    ol.innerHTML = notes.map(function (n, i) {
      var f = parseHex(n[1]), b = parseHex(n[2]), r = ratio(f, b), lc = apca(f, b), v;
      if (n[3] === "ui") v = verdict(r >= 3, r >= 3 ? "Passes 3:1" : "Fails 3:1");
      else if (r >= 7) v = verdict(true, "AAA");
      else if (r >= 4.5) v = verdict(true, "AA only");
      else if (r >= 3) v = verdict(false, "Large only");
      else v = verdict(false, "Fails");
      return '<li class="note"><span class="pin" aria-hidden="true">' + (i + 1) + '</span><p class="note-what">' + esc(n[0]) +
        "<span>" + n[1] + " on " + n[2] + " · " + fmtRatio(r) + " · " + fmtLc(lc) + "</span></p>" + v + "</li>";
    }).join("");
  });

  /* ================= Vision simulator ================= */

  var CONDITIONS = [
    { id: "none", name: "Typical vision", freq: "", filter: "none", note: "The reference. Colour, brightness and pattern as designed." },
    { id: "protanopia", name: "Protanopia", freq: "~1% of men", filter: "url(#f-protanopia)", note: "No working red cones. Reds look dark and brownish; red and green states become hard to tell apart." },
    { id: "protanomaly", name: "Protanomaly", freq: "~1% of men", filter: "url(#f-protanomaly)", note: "Weak red sensitivity. A milder version of protanopia, shown here at 60% severity." },
    { id: "deuteranopia", name: "Deuteranopia", freq: "~1% of men", filter: "url(#f-deuteranopia)", note: "No working green cones. Green, amber and red drift toward the same olive and tan." },
    { id: "deuteranomaly", name: "Deuteranomaly", freq: "~5% of men", filter: "url(#f-deuteranomaly)", note: "The most common colour vision difference. Weak green sensitivity, shown at 60% severity." },
    { id: "tritanopia", name: "Tritanopia", freq: "rare", filter: "url(#f-tritanopia)", note: "No working blue cones. Blue and green merge, and yellow shifts toward pink." },
    { id: "achromatopsia", name: "Achromatopsia", freq: "~1 in 30,000", filter: "url(#f-achromatopsia)", note: "No colour vision. Only lightness differences remain, which is a fast test for any status system." },
    { id: "lowvision", name: "Low vision", freq: "", filter: "blur(2px) contrast(0.75)", note: "Blur and reduced contrast. Small, low-contrast text disappears first; size and spacing carry the hierarchy." },
    { id: "cataracts", name: "Cataracts", freq: "", filter: "blur(1.2px) sepia(0.45) contrast(0.7) brightness(1.06)", note: "Clouding, yellowing and glare. Blues and purples lose saturation and fine lines wash out." }
  ];
  var condList = el("cond-list"), stageInner = el("stage-inner"), condNote = el("cond-note");
  condList.innerHTML = CONDITIONS.map(function (c, i) {
    return '<label class="cond"><input type="radio" name="cond" value="' + c.id + '"' + (i === 0 ? " checked" : "") + '><span>' + esc(c.name) + '</span><span class="mono">' + esc(c.freq) + "</span></label>";
  }).join("");
  function applyCondition(id) {
    var c = CONDITIONS.filter(function (x) { return x.id === id; })[0] || CONDITIONS[0];
    stageInner.style.filter = c.filter;
    condNote.textContent = c.note;
  }
  condList.addEventListener("change", function (e) { if (e.target.name === "cond") applyCondition(e.target.value); });
  applyCondition("none");

  var fileInput = el("file"), userImg = el("user-img"), card = el("status-card"), clearBtn = el("clear-img"), stage = el("stage");
  function showImage(file) {
    if (!file || !/^image\//.test(file.type)) return;
    var url = URL.createObjectURL(file);
    userImg.onload = function () { URL.revokeObjectURL(url); };
    userImg.src = url;
    userImg.hidden = false; card.hidden = true; clearBtn.hidden = false;
    stageInner.classList.add("has-image");
  }
  fileInput.addEventListener("change", function () { showImage(fileInput.files[0]); });
  clearBtn.addEventListener("click", function () {
    userImg.hidden = true; userImg.removeAttribute("src"); card.hidden = false; clearBtn.hidden = true;
    stageInner.classList.remove("has-image"); fileInput.value = "";
  });
  ["dragenter", "dragover"].forEach(function (t) { stage.addEventListener(t, function (e) { e.preventDefault(); stage.classList.add("is-drop"); }); });
  ["dragleave", "drop"].forEach(function (t) { stage.addEventListener(t, function () { stage.classList.remove("is-drop"); }); });
  stage.addEventListener("drop", function (e) { e.preventDefault(); showImage(e.dataTransfer.files[0]); });

  /* ================= Review checklist ================= */

  var CHECKS = [
    { group: "Colour and contrast", items: [
      ["Body text reaches 4.5:1, or Lc 75 in APCA", "1.4.3 · check muted and secondary text first"],
      ["Large text reaches 3:1", "24px regular or 18.66px bold and up"],
      ["Icons, input borders and toggle tracks reach 3:1", "1.4.11 · the off state counts"],
      ["No state relies on colour alone", "1.4.1 · errors, status, chart series, links in text"],
      ["Placeholder text is not the only label", "and it still meets 4.5:1 if it carries information"]
    ]},
    { group: "Type and layout", items: [
      ["Content reflows at 320 CSS px without sideways scrolling", "1.4.10"],
      ["Text can grow to 200% without loss", "1.4.4 · type set in rem"],
      ["Layout survives 1.5× line height and 2× paragraph spacing", "1.4.12"],
      ["Headings form a logical outline", "one h1, no skipped levels"]
    ]},
    { group: "Interaction", items: [
      ["Targets are at least 24 × 24 px, primary ones 44", "2.5.8"],
      ["Every drag has a click or tap alternative", "2.5.7"],
      ["Nothing appears only on hover", "1.4.13 · focus shows it too"],
      ["Time limits can be extended or turned off", "2.2.1"]
    ]},
    { group: "Keyboard and focus", items: [
      ["Every action works with the keyboard alone", "2.1.1"],
      ["Focus order follows the visual order", "2.4.3"],
      ["Focus is always visible and never hidden by sticky UI", "2.4.7 and 2.4.11"],
      ["Dialogs trap focus, close on Escape and return focus", "2.1.2 · use native dialog"],
      ["A skip link jumps past repeated navigation", "2.4.1"]
    ]},
    { group: "Screen readers", items: [
      ["Icon-only buttons have accessible names", "4.1.2"],
      ["Visible labels match accessible names", "2.5.3 · voice control depends on it"],
      ["Form fields have real labels, helper text and error links", "1.3.1 and 3.3.1"],
      ["Async changes are announced with a live region", "4.1.3"],
      ["Meaningful images have alt text; decorative ones have empty alt", "1.1.1"]
    ]},
    { group: "Motion and content", items: [
      ["Animations respect prefers-reduced-motion", "2.3.3"],
      ["Nothing flashes more than three times a second", "2.3.1"],
      ["Copy is plain, specific and free of unexplained jargon", "3.1.5"],
      ["Errors say what happened and how to fix it", "3.3.3"],
      ["Destructive actions confirm or can be undone", "3.3.4"]
    ]}
  ];
  var STORE = "a11y-review-checklist-v1";
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || "{}"); } catch (e) { saved = {}; }
  var total = 0;
  el("check-groups").innerHTML = CHECKS.map(function (g, gi) {
    var items = g.items.map(function (it, ii) {
      total++;
      var id = "c" + gi + "-" + ii;
      return '<label class="check"><input type="checkbox" data-id="' + id + '"' + (saved[id] ? " checked" : "") + '><span class="check-text">' + esc(it[0]) + "<span>" + esc(it[1]) + "</span></span></label>";
    }).join("");
    return '<section class="card check-group" aria-labelledby="cg-' + gi + '"><h2 id="cg-' + gi + '">' + esc(g.group) + ' <span data-group-count="' + gi + '"></span></h2>' + items + "</section>";
  }).join("");

  function updateChecks() {
    var boxes = document.querySelectorAll("#check-groups input"), n = 0;
    Array.prototype.forEach.call(boxes, function (b) { if (b.checked) n++; });
    el("check-count").textContent = n + " of " + total + " checked";
    el("check-bar").style.width = (n / total * 100) + "%";
    CHECKS.forEach(function (g, gi) {
      var done = g.items.filter(function (_, ii) { return document.querySelector('[data-id="c' + gi + "-" + ii + '"]').checked; }).length;
      document.querySelector('[data-group-count="' + gi + '"]').textContent = done + "/" + g.items.length;
    });
  }
  el("check-groups").addEventListener("change", function (e) {
    var id = e.target.getAttribute("data-id"); if (!id) return;
    if (e.target.checked) saved[id] = 1; else delete saved[id];
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch (err) { /* private mode */ }
    updateChecks();
  });
  updateChecks();

  var toast = el("check-toast"), toastTimer;
  function say(msg) { toast.textContent = msg; clearTimeout(toastTimer); toastTimer = setTimeout(function () { toast.textContent = ""; }, 4000); }
  el("check-copy").addEventListener("click", function () {
    var md = "## Accessibility review\n";
    CHECKS.forEach(function (g, gi) {
      md += "\n### " + g.group + "\n";
      g.items.forEach(function (it, ii) { md += "- [" + (saved["c" + gi + "-" + ii] ? "x" : " ") + "] " + it[0] + " (" + it[1] + ")\n"; });
    });
    var done = function () { say("Copied " + total + " items as Markdown"); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(md).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = md; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { say("Copy is blocked here. Select and copy manually."); }
      document.body.removeChild(ta);
    }
  });
  el("check-reset").addEventListener("click", function () {
    saved = {};
    try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ }
    Array.prototype.forEach.call(document.querySelectorAll("#check-groups input"), function (b) { b.checked = false; });
    updateChecks(); say("Checklist cleared");
  });

  /* ================= ARIA demos ================= */

  el("demo-send").addEventListener("click", function () { el("demo-send-out").textContent = "Activated. A div would have done nothing here."; });
  el("demo-disc").addEventListener("click", function () {
    var open = this.getAttribute("aria-expanded") === "true";
    this.setAttribute("aria-expanded", String(!open));
    this.textContent = open ? "Show details" : "Hide details";
    el("demo-panel").hidden = open;
  });
  var saveTimer;
  el("demo-save").addEventListener("click", function () {
    var s = el("demo-status"); s.textContent = "";
    clearTimeout(saveTimer);
    setTimeout(function () { s.textContent = "Saved"; }, 50);
    saveTimer = setTimeout(function () { s.textContent = ""; }, 3000);
  });

  /* ================= Boot ================= */
  syncInputs();
  route();
  renderChecker();
})();
