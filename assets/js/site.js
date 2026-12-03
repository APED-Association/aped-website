/* APED site B. No framework, no dependencies. */
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var phone = window.matchMedia("(max-width: 900px)");
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ---- top bar: transparent over the page head, solid once you scroll ---- */
  var top = document.querySelector("[data-top]");
  function paintTop() {
    if (!top) return;
    var y = window.scrollY;
    top.classList.toggle("is-solid", y > 24);
    // over the flyover the bar turns to a dark veil so the clip runs edge to edge
    top.classList.toggle("is-dark", !!F && !phone.matches && y >= F.top - 2 && y <= F.top + F.len);
  }

  /* ---- mobile menu ---- */
  var burger = document.querySelector("[data-burger]");
  var drawer = document.getElementById("nav-drawer");
  if (burger && drawer) {
    burger.addEventListener("click", function () {
      var open = burger.getAttribute("aria-expanded") === "true";
      burger.setAttribute("aria-expanded", String(!open));
      drawer.hidden = open;
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !drawer.hidden) { drawer.hidden = true; burger.setAttribute("aria-expanded", "false"); burger.focus(); }
    });
  }

  /* ---- the flyover: scroll position scrubs the clip ----
     The clip is all-intra H.264 (every frame a keyframe), so a seek never waits on a GOP.
     Scroll sets a target time; a rAF loop eases currentTime toward it and only seeks again after "seeked". */
  var F = null;
  var track = document.querySelector("[data-fly]");
  // Phase boundaries in clip seconds: dig and pour the foundations, walls, roof, doors open (see PLAN.md timing table)
  var T = [0, 5.5, 10.0, 12.0, 16.45];
  if (track && !reduce) {
    var stage = track.querySelector(".fly__stage");
    F = {
      track: track,
      video: track.querySelector("video"),
      poster: track.querySelector(".fly__poster"),
      phases: track.querySelectorAll("[data-phase]"),
      segs: track.querySelectorAll("[data-seg]"),
      anchors: track.querySelectorAll("[data-anchor]"),
      cta: track.querySelector("[data-fly-cta]"),
      pct: track.querySelector("[data-pct]"),
      top: 0, len: 1, p: 0, target: 0, idx: -1, ctaOn: null,
      loaded: false, visible: false, running: false, seeks: 0, seekMs: 0, t0: 0
    };
    F.ctaLink = F.cta ? F.cta.querySelector("a") : null;

    var load = function () {
      if (F.loaded) return;
      F.loaded = true;
      var m = phone.matches;
      F.poster.src = F.poster.getAttribute(m ? "data-poster-m" : "data-poster-d");
      F.video.src = F.video.getAttribute(m ? "data-src-m" : "data-src-d");
      F.video.preload = "auto";
      F.video.load();
      F.video.addEventListener("loadeddata", function () { F.video.classList.add("is-ready"); kick(); }, { once: true });
      F.video.addEventListener("seeked", function () {
        if (F.t0) { F.seekMs += performance.now() - F.t0; F.seeks++; F.t0 = 0; }
      });
    };

    if ("IntersectionObserver" in window) {
      // start fetching when the section is about a viewport and a half away
      new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) load(); }); },
        { rootMargin: "150% 0px 150% 0px" }).observe(track);
      // only run the seek loop while the stage is on screen
      new IntersectionObserver(function (es) { es.forEach(function (e) { F.visible = e.isIntersecting; if (F.visible) kick(); }); })
        .observe(track);
    } else { load(); F.visible = true; }
  }

  function measure() {
    if (!F) return;
    var r = F.track.getBoundingClientRect();
    F.top = r.top + window.scrollY;
    F.len = Math.max(1, F.track.offsetHeight - window.innerHeight);
    var pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    // each phase link lands a little way into its phase
    F.anchors.forEach(function (a, i) { a.style.top = Math.round((i * 0.25 + 0.06) * F.len + pad) + "px"; });
  }

  function timeFor(p) {
    var i = Math.min(3, Math.floor(p * 4));
    var local = p * 4 - i;
    return T[i] + local * (T[i + 1] - T[i]);
  }

  function paintFly() {
    if (!F) return;
    var p = clamp((window.scrollY - F.top) / F.len, 0, 1);
    F.p = p;
    F.target = timeFor(p);
    var idx = Math.min(3, Math.floor(p * 4 + 1e-6));
    if (idx !== F.idx) {
      F.phases.forEach(function (ph, i) {
        var on = i === idx;
        ph.classList.toggle("is-on", on);
        if (on) ph.removeAttribute("aria-hidden"); else ph.setAttribute("aria-hidden", "true");
      });
      F.segs.forEach(function (s, i) { if (i === idx) s.setAttribute("aria-current", "step"); else s.removeAttribute("aria-current"); });
      if (F.pct) F.pct.textContent = "0" + (idx + 1) + " / 04";
      F.idx = idx;
    }
    F.segs.forEach(function (s, i) { s.style.setProperty("--f", clamp(p * 4 - i, 0, 1).toFixed(3)); });
    var ctaOn = p > 0.88;
    if (ctaOn !== F.ctaOn) {
      F.cta.classList.toggle("is-on", ctaOn);
      F.ctaLink.tabIndex = ctaOn ? 0 : -1;
      F.ctaOn = ctaOn;
    }
    kick();
  }

  function kick() { if (F && !F.running && F.visible) { F.running = true; requestAnimationFrame(step); } }

  function step() {
    var v = F.video;
    if (!F.visible) { F.running = false; return; }
    if (v.readyState >= 1 && !v.seeking) {
      var cur = v.currentTime, d = F.target - cur;
      if (Math.abs(d) > 1 / 24) {
        // big jumps ease in over a few frames; small ones go straight to the frame
        var next = Math.abs(d) > 0.5 ? cur + d * 0.6 : F.target;
        F.t0 = performance.now();
        v.currentTime = clamp(next, 0, 16.45);
      } else { F.running = false; return; }
    }
    requestAnimationFrame(step);
  }
  window.__fly = function () { return F ? { p: F.p, target: F.target, t: F.video.currentTime, seeks: F.seeks, avgSeekMs: F.seeks ? F.seekMs / F.seeks : 0, ready: F.video.readyState, src: F.video.currentSrc } : null; };

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; paintTop(); paintFly(); });
  }
  if (F) {
    measure();
    window.addEventListener("resize", function () { measure(); onScroll(); });
    window.addEventListener("load", function () { measure(); onScroll(); });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---- testimony video: loads only when asked, never autoplays on arrival ---- */
  document.querySelectorAll("[data-video] button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var frame = btn.parentNode;
      var v = document.createElement("video");
      v.src = btn.getAttribute("data-src");
      v.controls = true; v.playsInline = true; v.autoplay = true;
      v.muted = true;   // plays muted, English subtitles are burned in; a button turns the sound on
      v.setAttribute("aria-label", btn.getAttribute("aria-label"));
      frame.innerHTML = "";
      frame.appendChild(v);
      var snd = document.createElement("button");
      snd.type = "button"; snd.className = "vid__sound";
      var paint = function () { snd.textContent = v.muted ? "Sound off. Tap for sound" : "Sound on. Tap to mute"; snd.setAttribute("aria-pressed", v.muted ? "false" : "true"); };
      snd.addEventListener("click", function () { v.muted = !v.muted; paint(); });
      v.addEventListener("volumechange", paint);
      paint();
      frame.appendChild(snd);
      // phones: the native control bar sits over the burned-in subtitles, so it shows only while paused; a tap on the film pauses or plays
      v.addEventListener("play", function () { v.controls = false; });
      v.addEventListener("pause", function () { v.controls = true; });
      v.addEventListener("click", function () { if (!v.controls) v.pause(); });
      v.tabIndex = 0;
      v.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); v.paused ? v.play() : v.pause(); } });
      v.focus();
    });
  });

  /* ---- arrivals: [data-reveal] elements enter once as they scroll in (CSS in site.css, "arrivals").
     Only what is still below the fold is set back; anything on screen or above stays as it is, so nothing flashes.
     The quote is split into words, grouped by line; screen readers get the untouched sentence. ---- */
  var RV = document.querySelectorAll("[data-reveal]");
  if (RV.length && !reduce && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
        e.target.classList.replace("is-pre", "is-in");
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -12% 0px" });
    var vh = window.innerHeight;
    RV.forEach(function (el) {
      if (el.getBoundingClientRect().top < vh) return;
      var kind = el.getAttribute("data-reveal");
      if (kind === "lines") {
        var text = el.textContent, sr = document.createElement("span"), vis = document.createElement("span");
        sr.className = "sr"; sr.textContent = text; vis.setAttribute("aria-hidden", "true");
        text.split(/(\s+)/).forEach(function (w) {
          if (!w) return;
          if (/^\s+$/.test(w)) { vis.appendChild(document.createTextNode(w)); return; }
          var s = document.createElement("span"); s.className = "rv-w"; s.textContent = w; vis.appendChild(s);
        });
        el.textContent = ""; el.appendChild(sr); el.appendChild(vis);
        var l = -1, last = null;
        vis.querySelectorAll(".rv-w").forEach(function (s) {
          var t = s.offsetTop;
          if (last === null || t > last + 2) { l++; last = t; }
          s.style.setProperty("--l", l);
        });
      } else if (kind === "steps") {
        Array.prototype.forEach.call(el.children, function (c, i) { c.style.setProperty("--i", i); });
      }
      el.classList.add("is-pre");
      io.observe(el);
    });
  }

  /* ---- forms: same handler and form ids as the live site; never a dead button ---- */
  var ENDPOINT = "https://go.draftclicks.com/api/forms/";
  var FALLBACK_EMAIL = "info@apedassociation.org";
  function attribution() {
    var q = new URLSearchParams(window.location.search);
    return { utmSource: q.get("utm_source") || "", utmMedium: q.get("utm_medium") || "", utmCampaign: q.get("utm_campaign") || "", landingPage: window.location.href, referrer: document.referrer || "" };
  }
  function collect(form) {
    var values = {};
    form.querySelectorAll("[data-ls-field]").forEach(function (el) {
      if ((el.type === "radio" || el.type === "checkbox") && !el.checked) return;
      values[el.getAttribute("data-ls-field")] = (el.value || "").trim();
    });
    var first = form.querySelector('[data-ls-name-part="first"]');
    var last = form.querySelector('[data-ls-name-part="last"]');
    if (first || last) values.name = [first && first.value, last && last.value].filter(Boolean).join(" ").trim();
    return values;
  }
  function notice(form, text, ok) {
    var el = form.querySelector(".form-notice");
    if (!el) { el = document.createElement("p"); el.className = "form-notice"; el.setAttribute("role", "status"); form.appendChild(el); }
    el.style.color = ok ? "inherit" : "#B3261E";
    el.innerHTML = text;
  }
  document.querySelectorAll("form[data-ls-form]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var button = form.querySelector('button[type="submit"]');
      var label = button ? button.textContent : "";
      if (button) { button.disabled = true; button.textContent = "Sending..."; }
      fetch(ENDPOINT + form.getAttribute("data-ls-form") + "/submit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: collect(form), attribution: attribution() })
      }).then(function (res) { if (!res.ok) throw new Error("failed"); return res.json(); })
        .then(function (data) {
          form.reset();
          var redirect = form.getAttribute("data-thanks");
          if (redirect) { window.location.href = redirect; return; }
          notice(form, (data && data.thankYouMessage) || "Thank you. Your message has reached APED, and someone will reply by email.", true);
          if (button) { button.textContent = "Sent"; setTimeout(function () { button.disabled = false; button.textContent = label; }, 4000); }
        })
        .catch(function () {
          if (button) { button.disabled = false; button.textContent = label; }
          notice(form, 'Something went wrong sending that. Please email us directly at <a href="mailto:' + FALLBACK_EMAIL + '">' + FALLBACK_EMAIL + "</a>.", false);
        });
    });
  });
})();
