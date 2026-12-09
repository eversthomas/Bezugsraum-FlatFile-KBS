/**
 * data-format – Datum formatieren (SPEC 7.2).
 * Platzhalter: d dd M MM MMM MMMM yy yyyy. Sprache aus site.language.
 * Läuft in Phase value; nach data-field (Text = ISO) oder mit data-field-Lookup.
 */
(function (KBS) {
  'use strict';

  var MONTHS = {
    de: {
      MMM: [
        'Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun',
        'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'
      ],
      MMMM: [
        'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
        'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
      ]
    },
    en: {
      MMM: [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
      ],
      MMMM: [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ]
    }
  };

  var TOKEN_RE = /yyyy|yy|MMMM|MMM|MM|M|dd|d/g;
  var KNOWN = { d: 1, dd: 1, M: 1, MM: 1, MMM: 1, MMMM: 1, yy: 1, yyyy: 1 };

  function parseIso(value) {
    var s = String(value || '').trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) {
      return null;
    }
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) {
      return null;
    }
    return { y: y, m: mo, d: d };
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatDate(iso, pattern, language, warnings) {
    var parsed = parseIso(iso);
    if (!parsed) {
      if (warnings) {
        warnings.push('data-format: kein gültiges ISO-Datum „' + iso + '“');
      }
      return String(iso == null ? '' : iso);
    }
    var lang = String(language || 'de').toLowerCase().slice(0, 2);
    var months = MONTHS[lang] || MONTHS.de;
    var unknown = false;
    var out = String(pattern).replace(TOKEN_RE, function (tok) {
      if (!KNOWN[tok]) {
        unknown = true;
        return tok;
      }
      if (tok === 'yyyy') {
        return String(parsed.y);
      }
      if (tok === 'yy') {
        return pad2(parsed.y % 100);
      }
      if (tok === 'MMMM') {
        return months.MMMM[parsed.m - 1];
      }
      if (tok === 'MMM') {
        return months.MMM[parsed.m - 1];
      }
      if (tok === 'MM') {
        return pad2(parsed.m);
      }
      if (tok === 'M') {
        return String(parsed.m);
      }
      if (tok === 'dd') {
        return pad2(parsed.d);
      }
      if (tok === 'd') {
        return String(parsed.d);
      }
      return tok;
    });
    // Unbekannte Buchstabenfolgen im Muster (nicht in TOKEN_RE) → ISO + Warnung
    if (/[A-Za-z]/.test(String(pattern).replace(TOKEN_RE, ''))) {
      unknown = true;
    }
    if (unknown) {
      if (warnings) {
        warnings.push(
          'data-format: unbekanntes Muster „' + pattern + '“ – ISO unverändert'
        );
      }
      return (
        parsed.y +
        '-' +
        pad2(parsed.m) +
        '-' +
        pad2(parsed.d)
      );
    }
    return out;
  }

  KBS.formatDate = formatDate;

  KBS.directives.register('format', {
    phase: 'value',
    apply: function (element, context) {
      var pattern = element.getAttribute('data-format');
      if (pattern == null || pattern === '') {
        return;
      }

      var raw;
      var key = element.getAttribute('data-field');
      if (key) {
        raw = context.lookup(key);
      } else {
        raw = element.textContent;
      }

      if (raw == null || raw === '') {
        element.textContent = '';
        return;
      }
      if (typeof raw === 'object') {
        context.warnings.push('data-format: Objekt nicht erlaubt');
        element.textContent = '';
        return;
      }

      var lang = context.site && context.site.language;
      element.textContent = formatDate(
        String(raw),
        pattern,
        lang,
        context.warnings
      );
    }
  });
})(window.KBS);
