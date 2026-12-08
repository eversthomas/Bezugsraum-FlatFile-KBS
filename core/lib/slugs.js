/**
 * KBS.slugs – Slug-Regeln (SPEC 6.1a).
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('slugs.js: kbs.js zuerst laden');
  }

  var FIXED_RESERVED = ['assets', 'media', 'index'];

  function slugifyTitle(title) {
    return String(title || '')
      .toLowerCase()
      .replace(/[äÄ]/g, 'ae')
      .replace(/[öÖ]/g, 'oe')
      .replace(/[üÜ]/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[æÆ]/g, 'ae')
      .replace(/[œŒ]/g, 'oe')
      .replace(/[øØ]/g, 'o')
      .replace(/[łŁ]/g, 'l')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/g, '');
  }

  /**
   * Formatprüfung (ohne Eindeutigkeit / Reservierung).
   * @returns {string[]} Meldungen
   */
  function checkFormat(slug) {
    var msgs = [];
    var raw = String(slug == null ? '' : slug);
    if (raw !== raw.trim()) {
      msgs.push('Die Adresse darf keinen Leerraum am Rand haben.');
    }
    var s = raw.trim();
    if (!s) {
      msgs.push('Die Adresse (Slug) fehlt noch.');
      return msgs;
    }
    if (s.length > 60) {
      msgs.push('Die Adresse darf höchstens 60 Zeichen haben.');
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)) {
      msgs.push(
        'Die Adresse darf nur Kleinbuchstaben, Ziffern und einzelne Bindestriche enthalten (kein Bindestrich am Rand, keine Doppel-Bindestriche).'
      );
    }
    return msgs;
  }

  /**
   * @param {string} slug
   * @param {{ pages?: object[], pageId?: string, reservedExtra?: string[], allowIndex?: boolean }} [opts]
   * @returns {string[]}
   */
  function validate(slug, opts) {
    opts = opts || {};
    var msgs = checkFormat(slug);
    var s = String(slug == null ? '' : slug).trim();
    if (!s) {
      return msgs;
    }

    var reserved = ['assets', 'media'];
    (opts.reservedExtra || []).forEach(function (n) {
      var low = String(n || '').toLowerCase();
      if (low && reserved.indexOf(low) === -1) {
        reserved.push(low);
      }
    });

    if (reserved.indexOf(s.toLowerCase()) !== -1) {
      msgs.push('Die Adresse „' + s + '“ ist reserviert.');
    }

    var pages = opts.pages || [];
    var pageId = opts.pageId;
    var others = pages.filter(function (p) {
      if (!p) {
        return false;
      }
      if (pageId && (p.id === pageId || p._sourceId === pageId)) {
        return false;
      }
      return String(p.slug || '').trim() === s;
    });
    if (others.length) {
      var titles = others
        .map(function (p) {
          return p.title || p.id;
        })
        .join(', ');
      msgs.push('Die Adresse „' + s + '“ ist bereits vergeben (' + titles + ').');
    }

    return msgs;
  }

  /**
   * Regeln für die Startseite (genau eine veröffentlichte index-Seite).
   * @param {object[]} pages
   * @returns {string[]}
   */
  function checkIndexRules(pages) {
    var msgs = [];
    var withIndex = (pages || []).filter(function (p) {
      return String(p.slug || '').trim() === 'index';
    });
    if (withIndex.length === 0) {
      msgs.push('Es fehlt eine Startseite mit der Adresse „index“.');
      return msgs;
    }
    if (withIndex.length > 1) {
      msgs.push('Es darf nur eine Seite die Adresse „index“ haben.');
    }
    var publishedIndex = withIndex.filter(function (p) {
      return p.status === 'published';
    });
    if (publishedIndex.length === 0) {
      msgs.push('Die Startseite („index“) muss veröffentlicht sein.');
    }
    return msgs;
  }

  /**
   * Namen in static/, die mit Slugs kollidieren (SPEC 6.1a / S26):
   * nur exakter Name (Ordner oder Datei), ohne Stem aus Endungen.
   * Groß-/Kleinschreibung wird ignoriert.
   */
  async function listStaticReserved() {
    var names = [];
    if (!(await KBS.fs.exists('static'))) {
      return names;
    }
    try {
      var entries = await KBS.fs.list('static');
      entries.forEach(function (e) {
        if (e.name === '.DS_Store') {
          return;
        }
        var low = String(e.name).toLowerCase();
        if (names.indexOf(low) === -1) {
          names.push(low);
        }
      });
    } catch (err) {
      /* ignore */
    }
    return names;
  }

  /**
   * static/ darf in der obersten Ebene weder assets/, media/ noch index.html enthalten.
   * @returns {Promise<string[]>} Meldungen inkl. Dateiname
   */
  async function checkStaticForbidden() {
    var msgs = [];
    if (!(await KBS.fs.exists('static'))) {
      return msgs;
    }
    try {
      var entries = await KBS.fs.list('static');
      entries.forEach(function (e) {
        var low = String(e.name).toLowerCase();
        if (e.kind === 'directory' && (low === 'assets' || low === 'media')) {
          msgs.push(
            'static/ darf „' + e.name + '/“ nicht enthalten (kollidiert mit dem Export).'
          );
        }
        if (e.kind === 'file' && low === 'index.html') {
          msgs.push(
            'static/ darf „' + e.name + '“ nicht enthalten (kollidiert mit der Startseite).'
          );
        }
      });
    } catch (err) {
      /* ignore */
    }
    return msgs;
  }

  KBS.slugs = {
    slugifyTitle: slugifyTitle,
    checkFormat: checkFormat,
    validate: validate,
    checkIndexRules: checkIndexRules,
    listStaticReserved: listStaticReserved,
    checkStaticForbidden: checkStaticForbidden,
    FIXED_RESERVED: FIXED_RESERVED.slice()
  };
})(typeof window !== 'undefined' ? window.KBS : null);
