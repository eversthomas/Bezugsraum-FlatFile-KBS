/**
 * KBS.check – Projektprüfung für pruefen.html (Templates ↔ Schemas ↔ Inhalt).
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.fs) {
    throw new Error('check.js: kbs.js und fs.js zuerst laden');
  }

  var BUILTIN_KEYS = {
    nav: true,
    home: true,
    pages: true
  };

  var NAV_ITEM_KEYS = {
    title: true,
    url: true,
    current: true
  };

  var PAGE_ENTRY_KEYS = {
    title: true,
    slug: true,
    url: true,
    description: true,
    current: true,
    id: true
  };

  function finding(level, code, message, where, fix) {
    return {
      level: level,
      code: code,
      message: String(message || ''),
      where: where || '',
      fix: fix ? String(fix) : ''
    };
  }

  function overallStatus(summary) {
    if (KBS.report && KBS.report.overallStatus) {
      return KBS.report.overallStatus(summary);
    }
    if (!summary) {
      return 'grün';
    }
    if (summary.err > 0) {
      return 'rot';
    }
    if (summary.warn > 0) {
      return 'gelb';
    }
    return 'grün';
  }

  function defaultFix(f) {
    if (KBS.report && KBS.report.defaultFix) {
      return KBS.report.defaultFix(f);
    }
    return (f && f.fix) || '';
  }

  /**
   * Markdown-Bericht für config/pruefbericht.md (für Menschen und KI).
   * @param {{ findings?: object[], summary?: object, notSetup?: boolean }} report
   * @param {string} [isoTime]
   */
  function formatPruefbericht(report, isoTime) {
    if (KBS.report && KBS.report.formatMarkdown) {
      return KBS.report.formatMarkdown(report, isoTime);
    }
    return '# Prüfbericht\n\n(report.js fehlt)\n';
  }

  async function writePruefbericht(report) {
    var iso = new Date().toISOString();
    var text = formatPruefbericht(report, iso);
    await KBS.fs.ensureDir('config');
    await KBS.fs.writeText('config/pruefbericht.md', text);
    if (KBS.report && KBS.report.formatJson) {
      var json = KBS.report.formatJson(report, iso);
      await KBS.fs.writeJSON('config/pruefbericht.json', json);
    }
    return text;
  }

  /**
   * Fingerabdruck der prüfrelevanten Projektdateien (ohne pruefbericht.md / dist).
   */
  async function projectFingerprint() {
    var parts = [];
    async function walk(dir) {
      if (!(await KBS.fs.exists(dir))) {
        return;
      }
      var entries = await KBS.fs.list(dir);
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        if (
          !e ||
          e.name === '.DS_Store' ||
          e.name === 'pruefbericht.md' ||
          e.name === 'pruefbericht.json'
        ) {
          continue;
        }
        var p = dir ? dir + '/' + e.name : e.name;
        if (e.kind === 'directory') {
          if (e.name === 'dist' || e.name === '_trash') {
            continue;
          }
          await walk(p);
        } else {
          try {
            var st = await KBS.fs.stat(p);
            parts.push(p + ':' + (st.lastModified || 0) + ':' + (st.size || 0));
          } catch (errStat) {
            parts.push(p + ':?');
          }
        }
      }
    }
    var roots = ['config', 'schemas', 'templates', 'content', 'assets', 'static'];
    for (var r = 0; r < roots.length; r++) {
      await walk(roots[r]);
    }
    parts.sort();
    return parts.join('|');
  }

  function isBuiltinKey(key) {
    if (!key) {
      return false;
    }
    if (BUILTIN_KEYS[key]) {
      return true;
    }
    if (key.indexOf('page.') === 0 || key.indexOf('site.') === 0) {
      return true;
    }
    return false;
  }

  /**
   * Markierungen aus HTML sammeln.
   * Marker unterhalb von [data-partial]-Platzhaltern werden ignoriert
   * (Platzhalterinhalt verschwindet beim Rendern, SPEC 7.2).
   * data-link sind Seiten-Slugs, keine Feld-IDs → out.links.
   * @returns {{ keys: Array<{key:string,attr:string,repeat:string|null,hasIfAncestor:boolean,ifKeys:string[]}>, repeats: string[], partials: string[], links: Array<{slug:string}>, ifKeys: string[], htmlLinks: string[], source: string }}
   */
  function scanHtml(html, sourcePath) {
    var out = {
      keys: [],
      repeats: [],
      partials: [],
      links: [],
      ifKeys: [],
      htmlLinks: [],
      pagesQueries: [],
      source: sourcePath || ''
    };
    if (html == null || html === '') {
      return out;
    }
    var doc = new DOMParser().parseFromString(String(html), 'text/html');
    var root = doc.documentElement || doc.body;
    if (!root) {
      return out;
    }

    function insidePartialPlaceholder(el) {
      var n = el && el.parentElement;
      while (n && n.nodeType === 1) {
        if (n.hasAttribute && n.hasAttribute('data-partial')) {
          return true;
        }
        n = n.parentElement;
      }
      return false;
    }

    function nearestRepeat(el) {
      var n = el;
      while (n && n.nodeType === 1) {
        if (n.hasAttribute && n.hasAttribute('data-repeat')) {
          return String(n.getAttribute('data-repeat') || '').trim();
        }
        n = n.parentElement;
      }
      return null;
    }

    function ifAncestors(el) {
      var keys = [];
      var n = el;
      while (n && n.nodeType === 1) {
        if (n.hasAttribute && n.hasAttribute('data-if')) {
          keys.push(String(n.getAttribute('data-if') || '').trim());
        }
        n = n.parentElement;
      }
      return keys;
    }

    function pushKey(el, attr, key) {
      key = String(key || '').trim();
      if (!key) {
        return;
      }
      var ifKeys = ifAncestors(el);
      out.keys.push({
        key: key,
        attr: attr,
        repeat: nearestRepeat(el),
        hasIfAncestor: ifKeys.indexOf(key) !== -1,
        ifKeys: ifKeys
      });
    }

    var all = root.querySelectorAll
      ? root.querySelectorAll(
          '[data-field],[data-html],[data-image],[data-attr],[data-if],[data-repeat],[data-partial],[data-link],[data-class],[data-style],[data-format],[data-count]'
        )
      : [];
    if (root.nodeType === 1) {
      // root selbst
      var list = [root];
      for (var i = 0; i < all.length; i++) {
        list.push(all[i]);
      }
      all = list;
    }

    var seenEl = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
    for (var ei = 0; ei < all.length; ei++) {
      var el = all[ei];
      if (!el || !el.getAttribute) {
        continue;
      }
      if (seenEl) {
        if (seenEl.has(el)) {
          continue;
        }
        seenEl.add(el);
      }
      // Platzhalter-Inhalt: nur data-partial selbst zählen, innere Marker nicht
      if (insidePartialPlaceholder(el)) {
        continue;
      }
      if (el.hasAttribute('data-field')) {
        pushKey(el, 'data-field', el.getAttribute('data-field'));
      }
      if (el.hasAttribute('data-html')) {
        pushKey(el, 'data-html', el.getAttribute('data-html'));
      }
      if (el.hasAttribute('data-image')) {
        pushKey(el, 'data-image', el.getAttribute('data-image'));
      }
      if (el.hasAttribute('data-if')) {
        var ifKey = String(el.getAttribute('data-if') || '').trim();
        if (ifKey) {
          out.ifKeys.push(ifKey);
          if (ifKey === 'pages') {
            out.pagesQueries.push({
              kind: 'if',
              type: String(el.getAttribute('data-type') || '').trim(),
              where: String(el.getAttribute('data-where') || '').trim(),
              sort: String(el.getAttribute('data-sort') || '').trim(),
              hasRepeatPages: el.getAttribute('data-repeat') === 'pages'
            });
          } else {
            pushKey(el, 'data-if', ifKey);
          }
        }
      }
      if (el.hasAttribute('data-repeat')) {
        var rk = String(el.getAttribute('data-repeat') || '').trim();
        if (rk) {
          out.repeats.push(rk);
          if (rk !== 'pages') {
            pushKey(el, 'data-repeat', rk);
          } else {
            out.pagesQueries.push({
              kind: 'repeat',
              type: String(el.getAttribute('data-type') || '').trim(),
              where: String(el.getAttribute('data-where') || '').trim(),
              sort: String(el.getAttribute('data-sort') || '').trim()
            });
          }
        }
      }
      if (el.hasAttribute('data-count')) {
        var ck = String(el.getAttribute('data-count') || '').trim();
        if (ck === 'pages') {
          out.pagesQueries.push({
            kind: 'count',
            type: String(el.getAttribute('data-type') || '').trim(),
            where: String(el.getAttribute('data-where') || '').trim(),
            sort: String(el.getAttribute('data-sort') || '').trim()
          });
        } else if (ck) {
          pushKey(el, 'data-count', ck);
        }
      }
      if (el.hasAttribute('data-partial')) {
        var pk = String(el.getAttribute('data-partial') || '').trim();
        if (pk) {
          out.partials.push(pk);
        }
      }
      if (el.hasAttribute('data-attr')) {
        var spec = String(el.getAttribute('data-attr') || '');
        spec.split(';').forEach(function (part) {
          part = part.trim();
          if (!part) {
            return;
          }
          var colon = part.indexOf(':');
          if (colon === -1) {
            return;
          }
          pushKey(el, 'data-attr', part.slice(colon + 1).trim());
        });
      }
      if (el.hasAttribute('data-link')) {
        var linkSlug = String(el.getAttribute('data-link') || '').trim();
        if (linkSlug) {
          out.links.push({ slug: linkSlug });
        }
      }
      if (el.hasAttribute('data-class')) {
        var cspec = String(el.getAttribute('data-class') || '');
        cspec.split(';').forEach(function (part) {
          part = part.trim();
          if (!part) {
            return;
          }
          var ccolon = part.indexOf(':');
          if (ccolon === -1) {
            return;
          }
          pushKey(el, 'data-class', part.slice(ccolon + 1).trim());
        });
      }
      if (el.hasAttribute('data-style')) {
        var sspec = String(el.getAttribute('data-style') || '');
        sspec.split(';').forEach(function (part) {
          part = part.trim();
          if (!part) {
            return;
          }
          var scolon = part.indexOf(':');
          if (scolon === -1) {
            return;
          }
          pushKey(el, 'data-style', part.slice(scolon + 1).trim());
        });
      }
      // data-format: nur Muster, kein Feld-Schlüssel
    }

    // Relative .html-Links (Prototyp-Rest) – keine data-link/data-attr-Steuerung
    var anchors = root.querySelectorAll ? root.querySelectorAll('[href]') : [];
    for (var ai = 0; ai < anchors.length; ai++) {
      var a = anchors[ai];
      if (!a || !a.getAttribute) {
        continue;
      }
      if (insidePartialPlaceholder(a)) {
        continue;
      }
      if (a.hasAttribute('data-link') || a.hasAttribute('data-attr')) {
        continue;
      }
      var href = String(a.getAttribute('href') || '').trim();
      if (!href || /^(https?:|mailto:|tel:|#|\/\/)/i.test(href)) {
        continue;
      }
      var pathOnly = href.split(/[?#]/)[0];
      if (/\.html?$/i.test(pathOnly)) {
        out.htmlLinks.push(href);
      }
    }
    return out;
  }

  /** Partial-Pfad → Scan; Namen ohne Pfad. */
  function scansByPartialName(scans) {
    var map = Object.create(null);
    (scans || []).forEach(function (s) {
      if (!s || !s.source) {
        return;
      }
      var m = String(s.source).match(/^templates\/partials\/([^/]+)\.html$/i);
      if (m) {
        map[m[1]] = s;
      }
    });
    return map;
  }

  /**
   * Vorlage + transitív eingebundene Partials (über scan.partials).
   * @returns {object[]}
   */
  function relevantScansForTemplate(tplPath, scans) {
    var byPartial = scansByPartialName(scans);
    var out = [];
    var seenSource = Object.create(null);
    var queue = [];

    (scans || []).forEach(function (s) {
      if (s.source === tplPath) {
        queue.push(s);
      }
    });

    while (queue.length) {
      var scan = queue.shift();
      if (!scan || seenSource[scan.source]) {
        continue;
      }
      seenSource[scan.source] = true;
      out.push(scan);
      (scan.partials || []).forEach(function (name) {
        var ps = byPartial[name];
        if (ps && !seenSource[ps.source]) {
          queue.push(ps);
        }
      });
    }
    return out;
  }

  async function listTemplateFiles() {
    var files = [];
    if (!(await KBS.fs.exists('templates'))) {
      return files;
    }
    var top = await KBS.fs.list('templates');
    for (var i = 0; i < top.length; i++) {
      var e = top[i];
      if (e.kind === 'file' && /\.html$/i.test(e.name)) {
        files.push('templates/' + e.name);
      }
    }
    if (await KBS.fs.exists('templates/partials')) {
      var parts = await KBS.fs.list('templates/partials');
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        if (p.kind === 'file' && /\.html$/i.test(p.name)) {
          files.push('templates/partials/' + p.name);
        }
      }
    }
    return files.sort();
  }

  function schemaFieldIds(schema) {
    var map = KBS.schema.fieldMap(schema);
    return Object.keys(map);
  }

  function subFieldMap(repeaterField) {
    var map = Object.create(null);
    (repeaterField.fields || []).forEach(function (sub) {
      if (sub && sub.id) {
        map[sub.id] = sub;
      }
    });
    return map;
  }

  /**
   * Vollständige Projektprüfung (aktueller KBS.fs-Root).
   * @returns {Promise<{ findings: object[], summary: {ok:number,warn:number,err:number}, exportProbe: object|null }>}
   */
  async function runProject(opts) {
    opts = opts || {};
    var findings = [];
    var exportProbe = null;
    var seenFinding = Object.create(null);

    function add(level, code, message, where, fix) {
      var dedupeKey =
        String(level || '') +
        '\0' +
        String(code || '') +
        '\0' +
        String(where || '') +
        '\0' +
        String(message || '');
      if (seenFinding[dedupeKey]) {
        return;
      }
      seenFinding[dedupeKey] = true;
      findings.push(finding(level, code, message, where, fix));
    }

    // Noch nicht eingerichtet: weder Vorlagen noch Baupläne noch Seiten (nie grün)
    if (KBS.content && KBS.content.assessSetup) {
      var setup = await KBS.content.assessSetup();
      if (setup.notSetup) {
        add(
          'warn',
          'not-setup',
          setup.message,
          'Projekt',
          'Prototyp in _prototype/ ablegen und Einrichtung mit der KI starten (start.html).'
        );
        return {
          findings: findings,
          summary: { ok: 0, warn: 1, err: 0 },
          exportProbe: null,
          notSetup: true,
          hasPrototype: setup.hasPrototype
        };
      }
    }

    // --- Schemas ---
    var types = [];
    var schemas = Object.create(null);
    var globalSchema = null;
    try {
      types = await KBS.schema.listTypes();
    } catch (err) {
      add('err', 'schemas-list', 'schemas/ nicht lesbar: ' + (err && err.message ? err.message : err), 'schemas/');
    }

    for (var ti = 0; ti < types.length; ti++) {
      var t = types[ti];
      try {
        var raw = await KBS.fs.readJSON('schemas/' + t + '.json');
        var msgs = KBS.schema.checkStructure(raw, { global: false });
        var hard = msgs.filter(function (m) {
          return String(m).indexOf('Warnung:') !== 0;
        });
        msgs.forEach(function (m) {
          if (String(m).indexOf('Warnung:') === 0) {
            add('warn', 'schema-structure', m, 'schemas/' + t + '.json');
          }
        });
        if (hard.length) {
          hard.forEach(function (m) {
            add('err', 'schema-structure', m, 'schemas/' + t + '.json');
          });
        } else {
          schemas[t] = raw;
          add('ok', 'schema-ok', 'Bauplan „' + t + '“ ist gültig.', 'schemas/' + t + '.json');
        }
      } catch (errS) {
        add(
          'err',
          'schema-load',
          'Bauplan „' + t + '“ nicht lesbar: ' + (errS && errS.message ? errS.message : errS),
          'schemas/' + t + '.json'
        );
      }
    }

    try {
      var gRaw = await KBS.fs.readJSON('schemas/_global.json');
      var gMsgs = KBS.schema.checkStructure(gRaw, { global: true });
      var gHard = gMsgs.filter(function (m) {
        return String(m).indexOf('Warnung:') !== 0;
      });
      gMsgs.forEach(function (m) {
        if (String(m).indexOf('Warnung:') === 0) {
          add('warn', 'schema-structure', m, 'schemas/_global.json');
        }
      });
      if (gHard.length) {
        gHard.forEach(function (m) {
          add('err', 'schema-structure', m, 'schemas/_global.json');
        });
      } else {
        globalSchema = gRaw;
        add('ok', 'schema-ok', 'Bauplan „_global“ ist gültig.', 'schemas/_global.json');
      }
    } catch (errG) {
      add(
        'err',
        'schema-load',
        'Globales Schema nicht lesbar: ' + (errG && errG.message ? errG.message : errG),
        'schemas/_global.json'
      );
    }

    var globalIds = globalSchema ? schemaFieldIds(globalSchema) : [];
    var globalMap = globalSchema ? KBS.schema.fieldMap(globalSchema) : Object.create(null);

    // --- Templates scannen ---
    var templateFiles = await listTemplateFiles();
    var scans = [];
    for (var fi = 0; fi < templateFiles.length; fi++) {
      var path = templateFiles[fi];
      try {
        var html = await KBS.fs.readText(path);
        var scan = scanHtml(html, path);
        scans.push(scan);
        (scan.htmlLinks || []).forEach(function (target) {
          add(
            'warn',
            'html-link',
            'Relativer Link auf „' +
              target +
              '“ in „' +
              path +
              '“. Das ist typischerweise ein Prototyp-Rest und wird in der Website falsch aufgelöst. Bitte data-link="<slug>" oder einen stamm-relativen Pfad (/slug/) verwenden.',
            path,
            'data-link mit dem Seiten-Slug setzen oder href auf /slug/ bzw. / umstellen.'
          );
        });
      } catch (errT) {
        add(
          'err',
          'template-read',
          'Vorlage nicht lesbar: ' + (errT && errT.message ? errT.message : errT),
          path
        );
      }
    }

    // Cross-Schema-Nutzung (C2a): z. B. hauptkategorie.farbe nutzt farbe am Zieltyp
    var usedByType = Object.create(null);
    function markUsedOnType(typeId, fieldId) {
      if (!typeId || !fieldId || !schemas[typeId]) {
        return;
      }
      if (!usedByType[typeId]) {
        usedByType[typeId] = Object.create(null);
      }
      usedByType[typeId][fieldId] = true;
    }

    function markWhereSortUsage(pq, currentType) {
      if (!pq) {
        return;
      }
      if (pq.where) {
        var wm = String(pq.where).match(
          /^\s*([A-Za-z0-9_.-]+)\s*(~=|!=|=)\s*(.+?)\s*$/
        );
        if (wm) {
          var left = wm[1];
          var right = String(wm[3] || '').trim();
          if (pq.type) {
            markUsedOnType(pq.type, left);
          }
          if (right.indexOf('page.') === 0) {
            markUsedOnType(currentType, right.slice(5));
          }
        }
      }
      if (pq.sort && pq.type) {
        String(pq.sort)
          .split(',')
          .forEach(function (raw) {
            var name = String(raw || '').trim();
            if (!name) {
              return;
            }
            if (name.charAt(0) === '-') {
              name = name.slice(1);
            }
            markUsedOnType(pq.type, name);
          });
      }
    }

    var usedTopByType = Object.create(null);
    var usedSubByType = Object.create(null);
    var relevantByType = Object.create(null);

    // Markierung → Bauplan (Partials nur, wenn die Vorlage sie einbindet)
    Object.keys(schemas).forEach(function (type) {
      var schema = schemas[type];
      var fieldMap = KBS.schema.fieldMap(schema);
      var tplName = schema.template || type + '.html';
      var tplPath = 'templates/' + String(tplName).replace(/^templates\//, '');
      var relevant = relevantScansForTemplate(tplPath, scans);
      relevantByType[type] = relevant;

      var usedTop = Object.create(null);
      var usedGlobal = Object.create(null);
      var usedSub = Object.create(null);
      usedTopByType[type] = usedTop;
      usedSubByType[type] = usedSub;

      relevant.forEach(function (scan) {
        scan.keys.forEach(function (ref) {
          var key = ref.key;
          if (ref.attr === 'data-link') {
            return;
          }
          if (isBuiltinKey(key)) {
            return;
          }
          if (key.indexOf('global.') === 0) {
            var gid = key.slice(7);
            usedGlobal[gid] = true;
            if (globalIds.indexOf(gid) === -1) {
              add(
                'err',
                'marking-unknown',
                'Markierung „' +
                  key +
                  '“ (' +
                  ref.attr +
                  '): kein Feld in schemas/_global.json. Bitte Bauplan ergänzen oder Markierung korrigieren.',
                scan.source
              );
            }
            return;
          }
          if (ref.repeat === 'nav') {
            if (!NAV_ITEM_KEYS[key] && key !== 'nav') {
              // title/url/current ok; andere unbekannt
              if (!BUILTIN_KEYS[key]) {
                add(
                  'warn',
                  'nav-key',
                  'In data-repeat="nav" unerwarteter Schlüssel „' +
                    key +
                    '“. Erwartet: title, url, current.',
                  scan.source
                );
              }
            }
            return;
          }
          if (ref.repeat === 'pages') {
            if (PAGE_ENTRY_KEYS[key] || isBuiltinKey(key)) {
              return;
            }
            var dotPages = key.indexOf('.');
            if (dotPages > 0) {
              var basePages = key.slice(0, dotPages);
              var propPages = key.slice(dotPages + 1);
              // In pages-Karte: Base ist Feld der gelisteten Seite (data-type)
              // → Zielschema unbekannt hier; Punktnotation zählt Nutzung am Base-Feld
              // des Listentyps später über pagesQueries.data-type nicht möglich ohne Schema-Join.
              // Cross-ref: wenn Base in aktuellem Bauplan reference ist (selten in pages-Scope).
              if (fieldMap[basePages] && fieldMap[basePages].type === 'reference') {
                usedTop[basePages] = true;
                var ttPages = fieldMap[basePages].targetType;
                if (ttPages && propPages && !PAGE_ENTRY_KEYS[propPages]) {
                  markUsedOnType(ttPages, propPages);
                }
              }
              return;
            }
            // Feld-IDs des Zieltyps werden nicht streng gegen dieses Schema geprüft
            return;
          }
          // C1: Mehrfach-reference als Repeat-Quelle (wie pages-Eintrag)
          if (
            ref.repeat &&
            fieldMap[ref.repeat] &&
            fieldMap[ref.repeat].type === 'reference' &&
            fieldMap[ref.repeat].multiple
          ) {
            usedTop[ref.repeat] = true;
            if (PAGE_ENTRY_KEYS[key] || isBuiltinKey(key)) {
              return;
            }
            var ttRef = fieldMap[ref.repeat].targetType;
            if (ttRef) {
              if (key.indexOf('.') === -1) {
                markUsedOnType(ttRef, key);
              } else {
                var dotR = key.indexOf('.');
                var baseR = key.slice(0, dotR);
                var propR = key.slice(dotR + 1);
                markUsedOnType(ttRef, baseR);
                // eine Ebene am Ziel – prop am Zieltyp nur wenn Base dort reference wäre; hier Base ist Feld-ID
                void propR;
              }
            }
            return;
          }
          if (ref.repeat && fieldMap[ref.repeat] && fieldMap[ref.repeat].type === 'repeater') {
            if (key === ref.repeat) {
              usedTop[key] = true;
              return;
            }
            var subs = subFieldMap(fieldMap[ref.repeat]);
            usedSub[ref.repeat + '.' + key] = true;
            if (!subs[key]) {
              add(
                'err',
                'marking-unknown',
                'Markierung „' +
                  key +
                  '“ in Liste „' +
                  ref.repeat +
                  '“: kein Unterfeld im Bauplan „' +
                  type +
                  '“. Bitte Bauplan oder Markierung korrigieren.',
                scan.source
              );
            }
            return;
          }
          if (ref.attr === 'data-repeat' || ref.attr === 'data-if') {
            if (fieldMap[key]) {
              usedTop[key] = true;
              return;
            }
            if (key.indexOf('.') === -1 && !isBuiltinKey(key)) {
              add(
                'err',
                'marking-unknown',
                'Markierung „' +
                  key +
                  '“ (' +
                  ref.attr +
                  ') ohne Feld im Bauplan „' +
                  type +
                  '“ (und kein page.*/site.*/global.*/nav/home).',
                scan.source
              );
            }
            return;
          }
          if (fieldMap[key]) {
            usedTop[key] = true;
            return;
          }
          var dot = key.indexOf('.');
          if (dot > 0) {
            var base = key.slice(0, dot);
            var prop = key.slice(dot + 1);
            if (fieldMap[base]) {
              usedTop[base] = true;
              if (fieldMap[base].type === 'reference') {
                var tt = fieldMap[base].targetType;
                if (tt && prop && !PAGE_ENTRY_KEYS[prop]) {
                  markUsedOnType(tt, prop);
                }
              } else if (fieldMap[base].type === 'link') {
                // mehr.url / mehr.label / mehr.target → Base zählt (C2c)
              } else {
                add(
                  'warn',
                  'dot-not-ref',
                  'Punktnotation „' +
                    key +
                    '“: Feld „' +
                    base +
                    '“ ist kein Verweis (reference) und kein link.',
                  scan.source
                );
              }
              return;
            }
          }
          if (key.indexOf('.') === -1) {
            add(
              'err',
              'marking-unknown',
              'Markierung „' +
                key +
                '“ (' +
                ref.attr +
                '): kein Feld im Bauplan „' +
                type +
                '“. Erlaubt ohne Bauplan: page.*, site.*, global.*, nav, home, pages.',
              scan.source
            );
          }
        });

        (scan.pagesQueries || []).forEach(function (pq) {
          markWhereSortUsage(pq, type);
          if (!pq.type) {
            if (pq.kind === 'if' && pq.hasRepeatPages) {
              // Typ kann am selben Element fehlen → trotzdem Fehler
            }
            add(
              'err',
              pq.kind === 'if' ? 'pages-if-type' : 'pages-type',
              'data-' +
                (pq.kind === 'if' ? 'if' : pq.kind) +
                '="pages" ohne data-type (Seitentyp fehlt).',
              scan.source
            );
          } else if (!schemas[pq.type]) {
            add(
              'err',
              'pages-type-unknown',
              'data-' +
                (pq.kind === 'if' ? 'if' : pq.kind) +
                '="pages" data-type="' +
                pq.type +
                '": kein Bauplan schemas/' +
                pq.type +
                '.json.',
              scan.source
            );
          }
        });
      });

      // usedGlobal only counted above for errors; unused global below
      void usedGlobal;
    });

    // Unbenutzte Felder / optionale ohne data-if – zweiter Durchlauf (C2: Cross-Schema)
    Object.keys(schemas).forEach(function (type) {
      var schema = schemas[type];
      var fieldMap = KBS.schema.fieldMap(schema);
      var relevant = relevantByType[type] || [];
      var usedTop = usedTopByType[type] || Object.create(null);
      var usedSub = usedSubByType[type] || Object.create(null);

      Object.keys(fieldMap).forEach(function (id) {
        var field = fieldMap[id];
        if (!usedTop[id] && !(usedByType[type] && usedByType[type][id])) {
          var usedAsRepeat = relevant.some(function (scan) {
            return scan.repeats.indexOf(id) !== -1;
          });
          if (!usedAsRepeat) {
            add(
              'warn',
              'field-unused',
              'Feld „' +
                id +
                '“ (' +
                (field.label || id) +
                ') im Bauplan „' +
                type +
                '“ kommt in keiner Vorlage/Partial vor. Entfernen oder Markierung ergänzen.',
              'schemas/' + type + '.json'
            );
          }
        }
        if (field.type === 'repeater') {
          var sm = subFieldMap(field);
          Object.keys(sm).forEach(function (sid) {
            if (!usedSub[id + '.' + sid]) {
              add(
                'warn',
                'field-unused',
                'Unterfeld „' +
                  sid +
                  '“ der Liste „' +
                  id +
                  '“ (Bauplan „' +
                  type +
                  '“) wird in keiner Vorlage genutzt.',
                'schemas/' + type + '.json'
              );
            }
          });
        }
        if (!field.required && field.type !== 'repeater') {
          var usages = [];
          relevant.forEach(function (scan) {
            scan.keys.forEach(function (ref) {
              if (ref.key === id && ref.attr !== 'data-if' && ref.attr !== 'data-repeat') {
                usages.push({ scan: scan, ref: ref });
              }
            });
          });
          usages.forEach(function (u) {
            if (!u.ref.hasIfAncestor && u.ref.ifKeys.indexOf(id) === -1) {
              add(
                'warn',
                'optional-no-if',
                'Optionales Feld „' +
                  id +
                  '“ (' +
                  (field.label || id) +
                  ') ohne data-if am Element oder einem Elternelement in „' +
                  u.scan.source +
                  '“. Leere Werte können leere Kästen hinterlassen – data-if="' +
                  id +
                  '" am selben Element oder darüber ergänzen.',
                u.scan.source,
                'data-if="' + id + '" am Element oder einem Elternelement ergänzen.'
              );
            }
          });
        }
      });
    });

    if (globalSchema) {
      var allKeys = [];
      scans.forEach(function (scan) {
        scan.keys.forEach(function (ref) {
          allKeys.push(ref);
        });
      });
      Object.keys(globalMap).forEach(function (gid) {
        var used = allKeys.some(function (ref) {
          return ref.key === 'global.' + gid;
        });
        if (!used) {
          add(
            'warn',
            'field-unused',
            'Globales Feld „' +
              gid +
              '“ kommt in keiner Vorlage als global.' +
              gid +
              ' vor.',
            'schemas/_global.json'
          );
        }
        var field = globalMap[gid];
        if (!field.required) {
          allKeys.forEach(function (ref) {
            if (ref.key !== 'global.' + gid) {
              return;
            }
            if (ref.attr === 'data-if') {
              return;
            }
            var guarded =
              ref.hasIfAncestor ||
              ref.ifKeys.indexOf('global.' + gid) !== -1 ||
              ref.ifKeys.indexOf(gid) !== -1;
            if (!guarded) {
              add(
                'warn',
                'optional-no-if',
                'Optionales globales Feld „' +
                  gid +
                  '“ ohne data-if am umschließenden Element.',
                ref.attr
              );
            }
          });
        }
      });
    }

    // --- Inhalte ---
    try {
      await KBS.content.loadSite();
      add('ok', 'site-ok', 'config/site.json ist lesbar.', 'config/site.json');
    } catch (errSite) {
      add(
        'err',
        'site-load',
        'config/site.json: ' + (errSite && errSite.message ? errSite.message : errSite),
        'config/site.json'
      );
    }

    var pages = [];
    try {
      pages = await KBS.content.listPages();
    } catch (errP) {
      add(
        'err',
        'pages-list',
        'Seitenliste: ' + (errP && errP.message ? errP.message : errP),
        'content/pages/'
      );
    }

    var reservedExtra = KBS.slugs ? await KBS.slugs.listStaticReserved() : [];
    var globalObj = await KBS.content.loadGlobal();
    if (globalObj && globalObj._damaged) {
      add(
        'err',
        'content-damaged',
        globalObj._damageReason || 'content/global.json ist beschädigt.',
        'content/global.json'
      );
    } else if (globalSchema) {
      var gv = KBS.content.validateGlobal(globalObj, globalSchema);
      (gv.errors || []).forEach(function (e) {
        add(
          'err',
          'content-invalid',
          e.message || String(e),
          e.path ? 'content/global.json#' + e.path : 'content/global.json'
        );
      });
      if (!(gv.errors && gv.errors.length)) {
        add('ok', 'content-ok', 'Globale Inhalte sind gültig.', 'content/global.json');
      }
    }

    for (var pi = 0; pi < pages.length; pi++) {
      var page = pages[pi];
      var whereP = 'content/pages/' + (page._sourceId || page.id) + '.json';
      if (page._damaged) {
        add(
          'err',
          'content-damaged',
          page._damageReason || 'Seite ist beschädigt.',
          whereP
        );
        continue;
      }
      var sch = schemas[page.type];
      if (!sch) {
        add(
          'err',
          'content-schema',
          'Seite „' +
            (page.title || page.id) +
            '“: Bauplan „' +
            page.type +
            '“ fehlt.',
          whereP
        );
        continue;
      }
      var pv = KBS.content.validatePage(page, sch, {
        pages: pages,
        reservedExtra: reservedExtra
      });
      (pv.errors || []).forEach(function (e) {
        add(
          'err',
          'content-invalid',
          'Seite „' +
            (page.title || page.id) +
            '“: ' +
            (e.message || String(e)),
          whereP
        );
      });
      if (!(pv.errors && pv.errors.length)) {
        add(
          'ok',
          'content-ok',
          'Seite „' + (page.title || page.id) + '“ ist gültig.',
          whereP
        );
      }
    }

    // --- Probeexport ohne dist/ ---
    if (typeof KBS.export !== 'undefined' && KBS.export.run) {
      try {
        exportProbe = await KBS.export.run({ dryRun: true });
        if (exportProbe.ok) {
          add(
            'ok',
            'export-probe',
            'Probeexport im Speicher erfolgreich' +
              (exportProbe.warnings && exportProbe.warnings.length
                ? ' (mit ' + exportProbe.warnings.length + ' Export-Warnung(en)).'
                : '.'),
            'export'
          );
          (exportProbe.warnings || []).forEach(function (w) {
            add('warn', 'export-warn', w, 'export');
          });
        } else {
          add(
            'err',
            'export-probe',
            'Probeexport fehlgeschlagen – Export würde blockieren.',
            'export'
          );
          (exportProbe.errors || []).forEach(function (e) {
            add(
              'err',
              'export-error',
              (e.where ? e.where + ': ' : '') + (e.message || String(e)),
              e.path || 'export'
            );
          });
          (exportProbe.warnings || []).forEach(function (w) {
            add('warn', 'export-warn', w, 'export');
          });
        }
      } catch (errEx) {
        add(
          'err',
          'export-probe',
          'Probeexport abgebrochen: ' + (errEx && errEx.message ? errEx.message : errEx),
          'export'
        );
      }
    }

    var summary = { ok: 0, warn: 0, err: 0 };
    findings.forEach(function (f) {
      if (f.level === 'ok') {
        summary.ok += 1;
      } else if (f.level === 'warn') {
        summary.warn += 1;
      } else {
        summary.err += 1;
      }
    });

    return { findings: findings, summary: summary, exportProbe: exportProbe };
  }

  KBS.check = {
    scanHtml: scanHtml,
    runProject: runProject,
    formatPruefbericht: formatPruefbericht,
    writePruefbericht: writePruefbericht,
    projectFingerprint: projectFingerprint,
    overallStatus: overallStatus,
    _isBuiltinKey: isBuiltinKey
  };
})(typeof window !== 'undefined' ? window.KBS : null);
