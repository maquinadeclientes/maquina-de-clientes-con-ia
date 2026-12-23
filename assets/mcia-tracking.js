/**
 * ============================================================================
 * MCIA Tracking & Attribution Engine v2.0 (Single Source of Truth — 9 Páginas)
 *
 * Garantias:
 * 1) Taxonomia congelada no Meta Pixel:
 *    - Standard: PageView, ViewContent (1x/visita), InitiateCheckout (só checkout real), AddPaymentInfo (se real)
 *    - Custom:   Demo_View, Demo_Click, CTA_Click, OfferView
 *    - Todos os micro-eventos ruidosos bloqueados do Meta Pixel (somente Clarity/GA4/Supabase).
 * 2) Deduplicação real com UUID v4 (mesmo event_id entre Pixel/GA4/Supabase para a mesma ocorrência).
 * 3) Separação produção vs teste: Pixel de produção só inicializa em maquinadeclientes.github.io
 *    (nunca polui produção em localhost, 127.0.0.1, file: ou hosts antigos).
 * 4) Origem auditável: persiste 7d utm_source, utm_medium, utm_campaign, utm_content, utm_term,
 *    fbclid, gclid, gbraid, wbraid, src, sck, xcod; decodifica hsrc (Base64 do hotlink Hotmart);
 *    protege origem paga contra sobrescrita por visita orgânica/interna posterior.
 * 5) URLSearchParams limpo em todos os links (zero duplicação de query params) + atualização dinâmica
 *    de href no clique (pointerdown/click/auxclick/focus) capturando _fbp/_fbc/_ga/_ga_* tardios no xcod.
 * 6) Telemetria interna Supabase PII-free com event_id, session_id, UTMs, src/sck, tem_fbclid, tem_gclid,
 *    pagina, aparelho e client_timestamp (com fallback retrocompatível se migration ainda não foi rodada).
 * ============================================================================
 */
(function (w, d) {
  "use strict";

  var CFG = Object.assign(
    {
      metaPixelId: "1139251765610400",
      ga4Id: "G-YBEZRSXCGY",
      googleAdsId: "AW-17435559267",
      clarityId: "ztpa622kx1",
      supabaseUrl: "https://hukhmpftivtweugztsqa.supabase.co/rest/v1/eventos_lp",
      supabasePublishableKey: "sb_publishable_4iIx_sAZNl7gH2uTugNbPg_xcVDjSjO",
      productName: "Máquina de Clientes con IA",
      value: 12,
      currency: "USD",
      step: "lp",
      demo: "",
      supaPageEvent: "",
      allowedProdHosts: ["maquinadeclientes.github.io"],
    },
    w.MCIA_CFG || {},
    w.MCIA_PAGE || {}
  );

  var ATTR_KEYS = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "fbclid",
    "gclid",
    "gbraid",
    "wbraid",
    "src",
    "sck",
    "xcod",
  ];

  var META_STANDARD_ALLOWED = {
    PageView: 1,
    ViewContent: 1,
    InitiateCheckout: 1,
    AddPaymentInfo: 1,
  };

  var META_CUSTOM_ALLOWED = {
    Demo_View: 1,
    Demo_Click: 1,
    CTA_Click: 1,
    OfferView: 1,
  };

  // 1) UUID v4 determinístico por ocorrência (deduplicação real)
  function uuidV4() {
    try {
      if (w.crypto && typeof w.crypto.randomUUID === "function") {
        return w.crypto.randomUUID();
      }
      if (w.crypto && typeof w.crypto.getRandomValues === "function") {
        var b = new Uint8Array(16);
        w.crypto.getRandomValues(b);
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        var h = [];
        for (var i = 0; i < 16; i++) h.push((b[i] + 0x100).toString(16).slice(1));
        return (
          h.slice(0, 4).join("") +
          "-" +
          h.slice(4, 6).join("") +
          "-" +
          h.slice(6, 8).join("") +
          "-" +
          h.slice(8, 10).join("") +
          "-" +
          h.slice(10, 16).join("")
        );
      }
    } catch (e) {}
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
  w.mciaEid = function () {
    return uuidV4();
  };

  // 2) Host Gate (Produção vs Teste)
  var curHost = String((w.location && w.location.hostname) || "").toLowerCase();
  var CQ = new URLSearchParams(w.location ? w.location.search : "");
  var testPixelOverride = String(CQ.get("mcia_test_pixel") || "").replace(/\D/g, "");
  var isProdHost = CFG.allowedProdHosts.indexOf(curHost) !== -1;
  var activePixelId = isProdHost ? CFG.metaPixelId : testPixelOverride || "";
  var isDryRun = !isProdHost && !testPixelOverride;

  w.__MCIA_TRACKING_LOG__ = w.__MCIA_TRACKING_LOG__ || [];
  w.__MCIA_SUPABASE_LOG__ = w.__MCIA_SUPABASE_LOG__ || [];

  // 3) Helpers de Cookies, Base64 hsrc e Origem Paga
  function readCookie(name) {
    try {
      var m = d.cookie.match(new RegExp("(?:^|;\\s*)" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]+)"));
      return m ? decodeURIComponent(m[1]) : "";
    } catch (e) {
      return "";
    }
  }

  function decodeBase64Safe(val) {
    try {
      var s = String(val || "").trim();
      if (!s || s.length > 200) return "";
      var decoded = w.atob(s.replace(/-/g, "+").replace(/_/g, "/"));
      return /^[A-Za-z0-9._|\-\/]{1,120}$/.test(decoded) ? decoded : "";
    } catch (e) {
      return "";
    }
  }

  function isPaidOrigin(obj) {
    if (!obj) return false;
    var med = String(obj.utm_medium || "").toLowerCase();
    var src = String(obj.src || "").toLowerCase();
    return Boolean(
      obj.fbclid ||
        obj.gclid ||
        obj.gbraid ||
        obj.wbraid ||
        src === "meta_ads" ||
        src === "google_ads" ||
        med === "paid_social" ||
        med === "cpc" ||
        med === "paid_search"
    );
  }

  function isOrganicOrInternal(obj) {
    if (!obj) return false;
    var med = String(obj.utm_medium || "").toLowerCase();
    var src = String(obj.src || "").toLowerCase();
    return Boolean(
      med === "organic_social" ||
        med === "organic" ||
        src.indexOf("org_") === 0 ||
        src.indexOf("gracias") === 0 ||
        src.indexOf("poscompra") === 0 ||
        src.indexOf("recuperacao") === 0
    );
  }

  // 4) Persistência de Atribuição 7 dias (com proteção de origem paga + decodificação hsrc)
  var stored = {};
  var storedMeta = { fbclid_ts: 0 };
  try {
    var lsRaw = JSON.parse(w.localStorage.getItem("mcia_utms_v2") || "{}");
    if (lsRaw && lsRaw.exp && lsRaw.exp > Date.now() && lsRaw.data) {
      stored = Object.assign({}, lsRaw.data);
      if (lsRaw.meta) storedMeta = Object.assign(storedMeta, lsRaw.meta);
    }
  } catch (e) {}
  try {
    var ssRaw = JSON.parse(w.sessionStorage.getItem("mcia_utms") || "{}");
    stored = Object.assign(stored, ssRaw);
  } catch (e) {}

  var incoming = {};
  ATTR_KEYS.forEach(function (k) {
    var v = CQ.get(k);
    if (v && v.trim()) incoming[k] = v.trim();
  });

  // Hotmart hotlink (go.hotmart.com) converte src=... em hsrc=<base64>
  if (!incoming.src && CQ.get("hsrc")) {
    var decSrc = decodeBase64Safe(CQ.get("hsrc"));
    if (decSrc) incoming.src = decSrc;
  }

  var attr = Object.assign({}, stored);
  var storedIsPaid = isPaidOrigin(stored);
  var incomingIsPaid = isPaidOrigin(incoming);
  var incomingHasAny = Object.keys(incoming).length > 0;

  if (incomingIsPaid) {
    // Novo clique pago substitui origem anterior (limpa eventual click-id conflitante apenas se novo click-id vier)
    ATTR_KEYS.forEach(function (k) {
      if (incoming[k]) attr[k] = incoming[k];
    });
    if (incoming.fbclid) storedMeta.fbclid_ts = Date.now();
  } else if (storedIsPaid && incomingHasAny && isOrganicOrInternal(incoming)) {
    // PROTEÇÃO DE ORIGEM PAGA: orgânico/interno NÃO sobrescreve origem paga!
    attr._last_touch_src = incoming.src || incoming.utm_source || "";
  } else if (incomingHasAny) {
    ATTR_KEYS.forEach(function (k) {
      if (incoming[k]) attr[k] = incoming[k];
    });
  }

  // Fallback seguro para src/sck somente se ausentes (nunca sobrescreve padrão explícito!)
  if (!attr.src && attr.utm_source) {
    var medLow = String(attr.utm_medium || "").toLowerCase();
    attr.src =
      String(attr.utm_source).toLowerCase() === "meta" && (medLow === "paid_social" || medLow === "cpc")
        ? "meta_ads"
        : attr.utm_source;
  }
  if (!attr.sck && attr.utm_content) {
    attr.sck = [attr.utm_content, attr.utm_campaign || ""].filter(Boolean).join("|").slice(0, 120);
  }

  // Persiste _fbc se fbclid chegou e ainda não há cookie _fbc
  if (attr.fbclid && !readCookie("_fbc")) {
    var fbcTs = storedMeta.fbclid_ts || Date.now();
    storedMeta.fbclid_ts = fbcTs;
    try {
      d.cookie =
        "_fbc=fb.1." +
        fbcTs +
        "." +
        encodeURIComponent(attr.fbclid) +
        ";path=/;max-age=7776000;SameSite=Lax";
    } catch (e) {}
  }

  try {
    var cleanToSave = {};
    ATTR_KEYS.forEach(function (k) {
      if (attr[k]) cleanToSave[k] = attr[k];
    });
    w.sessionStorage.setItem("mcia_utms", JSON.stringify(cleanToSave));
    w.localStorage.setItem(
      "mcia_utms_v2",
      JSON.stringify({ exp: Date.now() + 7 * 86400000, data: cleanToSave, meta: storedMeta })
    );
  } catch (e) {}

  // Session ID persistente na aba
  var sid = "";
  try {
    sid = w.sessionStorage.getItem("mcia_sid") || "s_" + uuidV4().replace(/-/g, "").slice(0, 16);
    w.sessionStorage.setItem("mcia_sid", sid);
  } catch (e) {
    sid = "s_" + uuidV4().replace(/-/g, "").slice(0, 16);
  }

  // 5) Construção dinâmica de xcod (chamada no load E novamente no clique!)
  function extractGaClientId() {
    var raw = readCookie("_ga");
    // Ex.: GA1.1.1234567890.1797900000 -> 1234567890.1797900000
    var m = raw.match(/GA\d+\.\d+\.(\d+\.\d+)/);
    return m ? m[1] : "";
  }

  function extractGaSessionId() {
    var suffix = String(CFG.ga4Id || "").replace(/^G-/, "");
    if (!suffix) return "";
    var raw = readCookie("_ga_" + suffix);
    if (!raw) return "";
    // GA4 GS1.1.<sid>.... ou GS2.1.s<sid>$...
    var m1 = raw.match(/^GS1\.\d+\.(\d{6,})/);
    if (m1) return m1[1];
    var m2 = raw.match(/s(\d{6,})/);
    return m2 ? m2[1] : "";
  }

  function buildXcod() {
    var fbc = readCookie("_fbc");
    if (!fbc && attr.fbclid) {
      fbc = "fb.1." + (storedMeta.fbclid_ts || Date.now()) + "." + attr.fbclid;
    }
    var fbp = readCookie("_fbp") || "";
    var gaCid = extractGaClientId();
    var gaSid = extractGaSessionId();
    var gtok = attr.gclid
      ? "gc:" + attr.gclid
      : attr.gbraid
        ? "gb:" + attr.gbraid
        : attr.wbraid
          ? "wb:" + attr.wbraid
          : "";

    if (!fbc && !fbp && !gaCid && !gaSid && !gtok) {
      return String(attr.xcod || "").slice(0, 220);
    }

    var full = ["v2", fbc, fbp, gaCid, gaSid, gtok].join("|");
    if (full.length <= 220) return full;
    // Se ultrapassar 220 chars, preserva prioritariamente fbc + fbp + gaCid + gaSid
    var trimmed = ["v2", fbc, fbp, gaCid, gaSid, ""].join("|");
    if (trimmed.length <= 220) return trimmed;
    return ["v2", fbc, fbp, "", "", ""].join("|").slice(0, 220);
  }

  // 6) URL Builders via URLSearchParams (ZERO duplicação de query params!)
  function isRealHotmartCheckout(urlStr) {
    try {
      var u = new URL(urlStr, w.location.href);
      var h = u.hostname.toLowerCase();
      return h === "pay.hotmart.com" || h === "checkout.hotmart.com";
    } catch (e) {
      return false;
    }
  }

  function isMailtoUrl(urlStr) {
    return /^mailto:/i.test(String(urlStr || "").trim());
  }

  function isWhatsAppUrl(urlStr) {
    try {
      var u = new URL(urlStr, w.location.href);
      var h = u.hostname.toLowerCase();
      return h === "wa.me" || h === "api.whatsapp.com" || h === "web.whatsapp.com";
    } catch (e) {
      return false;
    }
  }

  function buildCheckoutUrl(baseUrl) {
    if (!baseUrl) return "";
    try {
      var u = new URL(baseUrl, w.location.href);
      ATTR_KEYS.forEach(function (k) {
        if (k === "xcod") return;
        if (attr[k]) u.searchParams.set(k, attr[k]);
      });
      var x = buildXcod();
      if (x) u.searchParams.set("xcod", x);
      return u.toString();
    } catch (e) {
      return baseUrl;
    }
  }

  function buildInternalUrl(baseUrl) {
    if (!baseUrl) return "";
    try {
      var u = new URL(baseUrl, w.location.href);
      var linkSrc = u.searchParams.get("src");
      if (linkSrc && isPaidOrigin(attr) && isOrganicOrInternal({ src: linkSrc })) {
        // Preserva o src pago e registra origem interna separada
        u.searchParams.set("nav_from", linkSrc);
        u.searchParams.set("src", attr.src);
      }
      ATTR_KEYS.forEach(function (k) {
        if (k === "xcod") return;
        if (attr[k]) u.searchParams.set(k, attr[k]);
      });
      var x = buildXcod();
      if (x) u.searchParams.set("xcod", x);
      return u.toString();
    } catch (e) {
      return baseUrl;
    }
  }

  // 7) Inicialização Stage 1 (Meta Pixel) + Stage 2 (GA4/Google Ads/Clarity 4G-safe)
  if (activePixelId) {
    !(function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = !0;
      n.version = "2.0";
      n.queue = [];
      t = b.createElement(e);
      t.async = !0;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    })(w, d, "script", "https://connect.facebook.net/en_US/fbevents.js");
    w.fbq("init", activePixelId);
  }

  w.dataLayer = w.dataLayer || [];
  w.gtag =
    w.gtag ||
    function () {
      w.dataLayer.push(arguments);
    };
  if (isProdHost) {
    w.gtag("js", new Date());
    w.gtag("set", "linker", { domains: ["maquinadeclientes.github.io", "pay.hotmart.com"] });
    if (CFG.ga4Id) w.gtag("config", CFG.ga4Id);
    if (CFG.googleAdsId) w.gtag("config", CFG.googleAdsId);
  }

  w.clarity =
    w.clarity ||
    function () {
      (w.clarity.q = w.clarity.q || []).push(arguments);
    };
  try {
    w.clarity("set", "funnel_step", CFG.step || "lp");
    w.clarity("set", "session_id", sid);
    if (CFG.demo) w.clarity("set", "demo_page", CFG.demo);
    if (attr.utm_content) w.clarity("set", "ad_creative", attr.utm_content);
    if (attr.utm_campaign) w.clarity("set", "campaign", attr.utm_campaign);
    if (attr.utm_source) w.clarity("set", "source", attr.utm_source);
  } catch (e) {}

  if (isProdHost) {
    var s2Loaded = false;
    var loadStage2 = function () {
      if (s2Loaded) return;
      s2Loaded = true;
      var h = d.head || d.getElementsByTagName("head")[0];
      if (CFG.ga4Id || CFG.googleAdsId) {
        var gs = d.createElement("script");
        gs.async = true;
        gs.src = "https://www.googletagmanager.com/gtag/js?id=" + (CFG.ga4Id || CFG.googleAdsId);
        h.appendChild(gs);
      }
      if (CFG.clarityId) {
        var cs = d.createElement("script");
        cs.async = true;
        cs.src = "https://www.clarity.ms/tag/" + CFG.clarityId;
        h.appendChild(cs);
      }
    };
    if (d.readyState === "complete") {
      setTimeout(loadStage2, 150);
    } else {
      w.addEventListener(
        "load",
        function () {
          setTimeout(loadStage2, 150);
        },
        { once: true }
      );
    }
    setTimeout(loadStage2, 900);
    w.addEventListener("pointerdown", loadStage2, { once: true, passive: true });
  }

  // 8) Telemetria Interna Supabase (100% PII-free, com fallback retrocompatível)
  function detectDevice() {
    var ua = String((w.navigator && w.navigator.userAgent) || "");
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
    return "outro";
  }

  function mapCanonicalSupabaseEvent(rawEv) {
    var s = String(rawEv || "").toLowerCase();
    if (s === "visita" || s === "video_play" || s === "scroll75" || s === "oferta_vista" || s === "clique_comprar") {
      return s;
    }
    if (s.indexOf("video") !== -1) return "video_play";
    if (s.indexOf("scroll") !== -1) return "scroll75";
    if (s.indexOf("oferta") !== -1) return "oferta_vista";
    if (s.indexOf("clique") !== -1 || s.indexOf("cta") !== -1 || s.indexOf("checkout") !== -1) return "clique_comprar";
    return "visita";
  }

  function trackSupabase(evento, eventId) {
    if (!evento) return;
    var eid = eventId || uuidV4();
    var getU = function (k, maxLen) {
      var v = String(attr[k] || "").slice(0, maxLen);
      return v || null;
    };
    var canonicalEv = mapCanonicalSupabaseEvent(evento);
    var extendedPayload = {
      event_id: eid,
      session_id: sid,
      evento: canonicalEv,
      evento_detalhe: String(evento).slice(0, 80),
      utm_source: getU("utm_source", 100),
      utm_medium: getU("utm_medium", 100),
      utm_campaign: getU("utm_campaign", 150),
      utm_content: getU("utm_content", 150),
      utm_term: getU("utm_term", 150),
      src: getU("src", 100),
      sck: getU("sck", 100),
      tem_fbclid: Boolean(attr.fbclid),
      tem_gclid: Boolean(attr.gclid || attr.gbraid || attr.wbraid),
      pagina: String((w.location && w.location.pathname) || "/").slice(0, 150),
      aparelho: detectDevice(),
      client_timestamp: new Date().toISOString(),
    };

    w.__MCIA_SUPABASE_LOG__.push(extendedPayload);

    if (!isProdHost || !CFG.supabaseUrl || !CFG.supabasePublishableKey) {
      return;
    }
    try {
      var headers = {
        apikey: CFG.supabasePublishableKey,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      };
      w.fetch(CFG.supabaseUrl, {
        method: "POST",
        keepalive: true,
        headers: headers,
        body: JSON.stringify(extendedPayload),
      })
        .then(function (resp) {
          if (resp && resp.status === 400) {
            // Fallback seguro caso a migration aditiva 001 ainda não tenha sido aplicada no banco
            var legacyPayload = {
              evento: extendedPayload.evento,
              utm_source: extendedPayload.utm_source,
              utm_content: extendedPayload.utm_content,
              sck: extendedPayload.sck,
              tem_fbclid: extendedPayload.tem_fbclid,
              aparelho: extendedPayload.aparelho,
            };
            return w.fetch(CFG.supabaseUrl, {
              method: "POST",
              keepalive: true,
              headers: headers,
              body: JSON.stringify(legacyPayload),
            });
          }
        })
        .catch(function () {});
    } catch (e) {}
  }

  // 9) Emissor Unificado com Trava Estrita de Taxonomia Congelada
  function trackMeta(name, params, isStandard, opts) {
    var options = opts || {};
    var allowed = isStandard ? Boolean(META_STANDARD_ALLOWED[name]) : Boolean(META_CUSTOM_ALLOWED[name]);
    if (!allowed) {
      return null;
    }

    var eid = options.eventId || uuidV4();
    var payload = Object.assign(
      {
        content_name: CFG.productName,
        content_type: "product",
        value: CFG.value,
        currency: CFG.currency,
        utm_content: attr.utm_content || "direct",
      },
      params || {}
    );
    var method = isStandard ? "track" : "trackCustom";

    var logEntry = {
      channel: "meta",
      method: method,
      eventName: name,
      eventID: eid,
      payload: payload,
      dryRun: isDryRun,
      activePixelId: activePixelId || null,
      timestamp: Date.now(),
    };
    w.__MCIA_TRACKING_LOG__.push(logEntry);

    if (activePixelId && typeof w.fbq === "function") {
      w.fbq(method, name, payload, { eventID: eid });
    } else if (typeof w.__MCIA_TEST_FBQ_SPY__ === "function") {
      w.__MCIA_TEST_FBQ_SPY__(method, name, payload, { eventID: eid });
    }

    if (options.gaEvent !== false && typeof w.gtag === "function" && CFG.ga4Id) {
      var gaName = options.gaEvent || name.toLowerCase();
      w.gtag("event", gaName, Object.assign({ send_to: CFG.ga4Id, event_id: eid }, payload));
    }
    if (typeof w.clarity === "function") {
      try {
        w.clarity("event", name);
      } catch (e) {}
    }
    if (options.supaEvent) {
      trackSupabase(options.supaEvent, eid);
    }
    return eid;
  }

  function trackInternal(name, params, supaEvent) {
    var eid = uuidV4();
    var payload = Object.assign({ event_id: eid }, params || {});
    w.__MCIA_TRACKING_LOG__.push({
      channel: "internal",
      eventName: name,
      eventID: eid,
      payload: payload,
      timestamp: Date.now(),
    });
    if (typeof w.gtag === "function" && CFG.ga4Id) {
      w.gtag("event", String(name).toLowerCase(), Object.assign({ send_to: CFG.ga4Id }, payload));
    }
    if (typeof w.clarity === "function") {
      try {
        w.clarity("event", String(name));
      } catch (e) {}
    }
    if (supaEvent) {
      trackSupabase(supaEvent, eid);
    }
    return eid;
  }

  var onceGuards = {};
  function trackViewContentOnce(trigger, supaEvent) {
    if (onceGuards.__view_content__) return null;
    onceGuards.__view_content__ = 1;
    return trackMeta("ViewContent", { trigger: trigger || "engaged" }, true, {
      gaEvent: "view_content",
      supaEvent: supaEvent || "engajado_vc",
    });
  }

  function onceMeta(key, metaName, params, isStandard, opts) {
    if (onceGuards[key]) return null;
    onceGuards[key] = 1;
    return trackMeta(metaName, params, isStandard, opts);
  }

  function onceInternal(key, name, params, supaEvent) {
    if (onceGuards[key]) return null;
    onceGuards[key] = 1;
    return trackInternal(name, params, supaEvent);
  }

  // 10) Binding inteligente de CTAs (Checkout Real vs WhatsApp) com refresh de href no clique!
  function bindCheckoutLink(el, opts) {
    if (!el || el.dataset.mciaBound === "1") return;
    el.dataset.mciaBound = "1";
    var options = opts || {};
    var rawTarget = options.targetUrl || el.getAttribute("href") || "";
    var position = options.position || el.getAttribute("data-pos") || el.id || "cta";
    var fireIc = Boolean(options.fireInitiateCheckout);
    var prodName = options.productName || CFG.productName;
    var val = options.value !== undefined ? options.value : CFG.value;
    var cur = options.currency || CFG.currency;

    function refreshHref() {
      if (!rawTarget || rawTarget.charAt(0) === "#") return rawTarget;
      var updated = isRealHotmartCheckout(rawTarget) ? buildCheckoutUrl(rawTarget) : rawTarget;
      el.href = updated;
      return updated;
    }

    refreshHref();
    el.addEventListener("pointerdown", refreshHref, { passive: true });
    el.addEventListener("focus", refreshHref, { passive: true });
    el.addEventListener("auxclick", refreshHref, { passive: true });

    el.addEventListener("click", function () {
      var finalUrl = refreshHref();
      var realCheckout = isRealHotmartCheckout(finalUrl);
      var waDest = isWhatsAppUrl(finalUrl);
      var mailDest = isMailtoUrl(finalUrl);

      if (realCheckout) {
        if (fireIc) {
          onceMeta(
            "ic_" + position,
            "InitiateCheckout",
            { content_name: prodName, value: val, currency: cur, button_position: position },
            true,
            { gaEvent: "begin_checkout", supaEvent: "iniciar_checkout" }
          );
        } else {
          onceMeta(
            "cta_" + position,
            "CTA_Click",
            { content_name: prodName, value: val, currency: cur, button_position: position, destination: "hotmart_checkout" },
            false,
            { gaEvent: "cta_click", supaEvent: "clique_comprar" }
          );
        }
      } else if (waDest) {
        // REGRA INVIOLÁVEL: WhatsApp JAMAIS dispara InitiateCheckout nem begin_checkout!
        onceMeta(
          "cta_wa_" + position,
          "CTA_Click",
          { content_name: prodName, value: val, currency: cur, button_position: position, destination: "whatsapp" },
          false,
          { gaEvent: "whatsapp_cta_click", supaEvent: "clique_whatsapp" }
        );
      } else if (mailDest) {
        // REGRA INVIOLÁVEL: E-mail/Lista de espera JAMAIS dispara InitiateCheckout!
        onceMeta(
          "cta_mail_" + position,
          "CTA_Click",
          { content_name: prodName, value: val, currency: cur, button_position: position, destination: "email_waitlist" },
          false,
          { gaEvent: "email_cta_click", supaEvent: "clique_cta" }
        );
      } else {
        onceMeta(
          "cta_" + position,
          "CTA_Click",
          { content_name: prodName, value: val, currency: cur, button_position: position, destination: "other" },
          false,
          { gaEvent: "cta_click", supaEvent: "clique_cta" }
        );
      }
    });
  }

  function bindInternalLink(el) {
    if (!el || el.dataset.mciaIntBound === "1") return;
    el.dataset.mciaIntBound = "1";
    var rawHref = el.getAttribute("href") || "";
    if (!rawHref || rawHref.charAt(0) === "#" || isWhatsAppUrl(rawHref)) return;

    function refreshIntHref() {
      el.href = buildInternalUrl(rawHref);
    }

    refreshIntHref();
    el.addEventListener("pointerdown", refreshIntHref, { passive: true });
    el.addEventListener("focus", refreshIntHref, { passive: true });
    el.addEventListener("click", refreshIntHref, { passive: true });
  }

  // 11) Envio automático inicial de PageView (+ Demo_View nas 3 demos) com UUID único
  var pvEid = trackMeta("PageView", {}, true, {
    gaEvent: false, // gtag config já envia page_view
    supaEvent: CFG.supaPageEvent || "",
  });

  if (CFG.step === "demo" && CFG.demo) {
    trackMeta("Demo_View", { demo: CFG.demo }, false, {
      gaEvent: "demo_view",
      supaEvent: "demo_vista",
    });
  } else if (CFG.step && CFG.step !== "lp") {
    trackInternal(CFG.step + "_view", {
      content_name: CFG.productName,
      value: CFG.value,
      currency: CFG.currency,
    });
  }

  w.MCIA_TRACK = {
    version: "2.0.0",
    isProdHost: isProdHost,
    isDryRun: isDryRun,
    activePixelId: activePixelId || null,
    pageViewEventId: pvEid,
    uuid: uuidV4,
    getAttribution: function () {
      return Object.assign({}, attr);
    },
    getSessionId: function () {
      return sid;
    },
    buildXcod: buildXcod,
    buildCheckoutUrl: buildCheckoutUrl,
    buildInternalUrl: buildInternalUrl,
    isRealHotmartCheckout: isRealHotmartCheckout,
    isWhatsAppUrl: isWhatsAppUrl,
    trackMeta: trackMeta,
    trackInternal: trackInternal,
    trackSupabase: trackSupabase,
    trackViewContentOnce: trackViewContentOnce,
    onceMeta: onceMeta,
    onceInternal: onceInternal,
    bindCheckoutLink: bindCheckoutLink,
    bindInternalLink: bindInternalLink,
  };
})(window, document);
