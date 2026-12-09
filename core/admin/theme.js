/**
 * KBS.admin.theme – Akzentfarbe aus config/site.json (admin.accent).
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('theme.js: kbs.js zuerst laden');
  }

  KBS.admin = KBS.admin || {};

  var DEFAULT_ACCENT = '#2c5f4a';

  function parseHex(input) {
    var s = String(input || '').trim();
    var m = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) {
      return null;
    }
    var h = m[1];
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      hex: '#' + h.toLowerCase()
    };
  }

  function toHex(r, g, b) {
    function bit(n) {
      var v = Math.max(0, Math.min(255, Math.round(n)));
      var s = v.toString(16);
      return s.length === 1 ? '0' + s : s;
    }
    return '#' + bit(r) + bit(g) + bit(b);
  }

  function channelLin(c) {
    var s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(rgb) {
    return (
      0.2126 * channelLin(rgb.r) +
      0.7152 * channelLin(rgb.g) +
      0.0722 * channelLin(rgb.b)
    );
  }

  function contrastRatio(a, b) {
    var l1 = relativeLuminance(a);
    var l2 = relativeLuminance(b);
    var light = Math.max(l1, l2);
    var dark = Math.min(l1, l2);
    return (light + 0.05) / (dark + 0.05);
  }

  function darken(rgb, factor) {
    return {
      r: rgb.r * (1 - factor),
      g: rgb.g * (1 - factor),
      b: rgb.b * (1 - factor)
    };
  }

  /**
   * Wählt eine Knopffarbe mit mind. 4,5:1 Kontrast zu Weiß.
   */
  function buttonAccent(hex) {
    var rgb = parseHex(hex) || parseHex(DEFAULT_ACCENT);
    var white = { r: 255, g: 255, b: 255 };
    var cur = { r: rgb.r, g: rgb.g, b: rgb.b };
    var guard = 0;
    while (contrastRatio(cur, white) < 4.5 && guard < 24) {
      cur = darken(cur, 0.08);
      guard += 1;
    }
    return toHex(cur.r, cur.g, cur.b);
  }

  function softAccent(hex) {
    var rgb = parseHex(hex) || parseHex(DEFAULT_ACCENT);
    return toHex(
      Math.round(rgb.r * 0.12 + 255 * 0.88),
      Math.round(rgb.g * 0.12 + 255 * 0.88),
      Math.round(rgb.b * 0.12 + 255 * 0.88)
    );
  }

  /**
   * @param {{ admin?: { accent?: string } }|null} site
   */
  function apply(site) {
    var root = document.documentElement;
    var raw =
      site && site.admin && typeof site.admin.accent === 'string'
        ? site.admin.accent
        : '';
    var parsed = parseHex(raw);
    var accent = parsed ? parsed.hex : DEFAULT_ACCENT;
    var btn = buttonAccent(accent);
    root.style.setProperty('--accent', btn);
    root.style.setProperty('--accent-raw', accent);
    root.style.setProperty('--accent-soft', softAccent(accent));
    root.style.setProperty('--focus', btn);
    return { accent: accent, button: btn };
  }

  function reset() {
    apply(null);
  }

  KBS.admin.theme = {
    apply: apply,
    reset: reset,
    parseHex: parseHex,
    contrastRatio: contrastRatio,
    buttonAccent: buttonAccent,
    DEFAULT_ACCENT: DEFAULT_ACCENT
  };
})(window.KBS);
