/**
 * KBS.export – Projekt nach dist/ (SPEC 8, vier Stufen).
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.fs || !KBS.content || !KBS.schema || !KBS.render || !KBS.paths) {
    throw new Error('KBS.export: Bitte kbs.js, fs, paths, schema, content und render zuerst laden');
  }

  function progress(cb, message, ratio) {
    if (typeof cb === 'function') {
      cb({ message: message, ratio: ratio == null ? null : ratio });
    }
  }

  function assertUnderDist(path) {
    var n = KBS.paths.normalize(String(path || ''));
    if (n !== 'dist' && n.indexOf('dist/') !== 0) {
      throw new Error('Export: unsicherer Pfad außerhalb von dist/: „' + path + '“');
    }
    if (String(path).indexOf('..') !== -1) {
      throw new Error('Export: „..“ in dist-Pfad nicht erlaubt: „' + path + '“');
    }
  }

  async function clearDist() {
    if (await KBS.fs.exists('dist')) {
      assertUnderDist('dist');
      await KBS.fs.removeDir('dist');
    }
    await KBS.fs.ensureDir('dist');
  }

  function formatError(where, err) {
    return {
      where: where,
      path: err.path || '',
      message: err.message || String(err)
    };
  }

  function isAssetOrMedia(projectPath) {
    var p = String(projectPath || '');
    return p.indexOf('assets/') === 0 || p === 'assets' ||
      p.indexOf('content/media/') === 0 || p === 'content/media';
  }

  function mediaDisplayPath(projectPath) {
    var p = String(projectPath || '');
    if (p.indexOf('content/') === 0) {
      return p.slice('content/'.length);
    }
    return p;
  }

  /**
   * Verweise aus gerendertem HTML (alle URL-Attribute inkl. <a href>).
   * @returns {Array<{ projectPath: string, raw: string }>}
   */
  function collectRefsFromHtml(html, outputRel) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var refs = [];
    var nodes = doc.querySelectorAll('[src], [href], [poster], [srcset], [action]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      ['src', 'href', 'poster', 'action'].forEach(function (attr) {
        if (!el.hasAttribute(attr)) {
          return;
        }
        var raw = el.getAttribute(attr);
        var proj = KBS.paths.outputToProject(outputRel, raw);
        if (proj) {
          refs.push({ projectPath: proj, raw: raw });
        }
      });
      if (el.hasAttribute('srcset')) {
        var srcset = String(el.getAttribute('srcset'));
        if (!/^\s*data:/i.test(srcset)) {
          srcset.split(',').forEach(function (chunk) {
            var trimmed = chunk.trim();
            if (!trimmed || /^data:/i.test(trimmed)) {
              return;
            }
            var m = trimmed.match(/^(\S+)/);
            if (!m) {
              return;
            }
            var proj2 = KBS.paths.outputToProject(outputRel, m[1]);
            if (proj2) {
              refs.push({ projectPath: proj2, raw: m[1] });
            }
          });
        }
      }
    }
    return refs;
  }

  /**
   * url()-Ziele in CSS-Text → Projektpfade (Query/Anker ignorieren).
   */
  function stripCssComments(cssText) {
    return String(cssText || '').replace(/\/\*[\s\S]*?\*\//g, ' ');
  }

  function collectRefsFromCss(cssText, cssProjectPath) {
    var refs = [];
    var re = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
    var match;
    var cleaned = stripCssComments(cssText);
    while ((match = re.exec(cleaned)) !== null) {
      var raw = match[2].trim();
      if (!raw || KBS.paths.isExemptUrl(raw)) {
        continue;
      }
      var proj = KBS.paths.outputToProject(cssProjectPath, raw);
      if (proj) {
        refs.push({ projectPath: proj, raw: raw });
      }
    }
    return refs;
  }

  async function listAssetCssFiles() {
    var out = [];
    if (!(await KBS.fs.exists('assets'))) {
      return out;
    }
    async function walk(dir) {
      var entries = await KBS.fs.list(dir);
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        if (e.name.charAt(0) === '.') {
          continue;
        }
        var path = dir + '/' + e.name;
        if (e.kind === 'directory') {
          await walk(path);
        } else if (/\.css$/i.test(e.name)) {
          out.push(path);
        }
      }
    }
    await walk('assets');
    return out;
  }

  function fieldLabelForMedia(page, schema, projectPath) {
    if (!page || !schema || !KBS.schema.fieldMap) {
      return null;
    }
    var want = mediaDisplayPath(projectPath);
    var map = KBS.schema.fieldMap(schema);
    var ids = Object.keys(map);
    for (var i = 0; i < ids.length; i++) {
      var field = map[ids[i]];
      if (!field || field.type !== 'image') {
        continue;
      }
      var val = page.fields && page.fields[ids[i]];
      if (val && typeof val === 'object' && val.src) {
        var src = String(val.src).replace(/^\/+/, '');
        if (src === want || 'content/' + src === projectPath || src === projectPath) {
          return field.label || field.id;
        }
      }
    }
    return null;
  }

  async function run(opts) {
    opts = opts || {};
    var onProgress = opts.onProgress;
    var filesWritten = [];
    var warnings = [];
    var errors = [];
    var seenErr = Object.create(null);
    var seenWarn = Object.create(null);

    function pushErr(e) {
      var key = (e.where || '') + '\0' + (e.message || '');
      if (seenErr[key]) {
        return;
      }
      seenErr[key] = true;
      errors.push(e);
    }

    function pushWarn(msg) {
      var m = String(msg || '');
      if (!m || seenWarn[m]) {
        return;
      }
      seenWarn[m] = true;
      warnings.push(m);
    }

    progress(onProgress, 'Inhalte werden geprüft …', 0.05);

    if (KBS.content && KBS.content.assessSetup) {
      var setup = await KBS.content.assessSetup();
      if (setup.notSetup) {
        return {
          ok: false,
          notSetup: true,
          hasPrototype: setup.hasPrototype,
          errors: [{
            where: 'Projekt',
            path: '',
            message: setup.message
          }],
          warnings: [],
          pages: [],
          files: [],
          skippedDrafts: []
        };
      }
    }

    var site = await KBS.content.loadSite();
    var globalData = await KBS.content.loadGlobal();
    var globalSchema = await KBS.schema.loadGlobal();
    var pages = await KBS.content.listPages();
    var schemas = Object.create(null);
    var reservedExtra = KBS.slugs
      ? await KBS.slugs.listStaticReserved()
      : [];

    // S22: abweichende id – nur Warnung, keine Blockade
    KBS.content.idMismatchesFrom(pages).forEach(function (m) {
      pushWarn('Datei „' + (m.file || m.id) + '“: ' + m.message);
    });

    if (globalData && globalData._damaged) {
      pushErr({
        where: 'Globale Inhalte',
        path: 'content/global.json',
        message: globalData._damageReason || 'global.json ist beschädigt und kann nicht exportiert werden.'
      });
    } else {
      var gResult = KBS.content.validateGlobal(globalData, globalSchema);
      gResult.errors.forEach(function (e) {
        pushErr(formatError('Globale Inhalte', e));
      });
    }

    // Nur veröffentlichte Seiten inhaltlich prüfen; Schema erst dann laden (S21)
    for (var i = 0; i < pages.length; i++) {
      var page = pages[i];
      if (page._damaged) {
        var whereD =
          'Seite „' + (page.title || page.id || page._sourceId || '?') + '“';
        var pathD = page._sourceId
          ? 'content/pages/' + page._sourceId + '.json'
          : '';
        if (KBS.content.isPublished(page)) {
          pushErr({
            where: whereD,
            path: pathD,
            message:
              page._damageReason ||
              'Seitendatei ist beschädigt und kann nicht exportiert werden.'
          });
        } else if (
          !Object.prototype.hasOwnProperty.call(page, 'status') &&
          !page.type
        ) {
          // Syntaxfehler / unlesbar → Status unbekannt → blockiert (SPEC 8)
          pushErr({
            where: whereD,
            path: pathD,
            message:
              'Seitendatei ist nicht lesbar (Status unbekannt) und blockiert den Export.'
          });
        } else {
          // Entwurf ohne fields o. Ä. blockiert nicht
          pushWarn(
            whereD +
              ': beschädigt oder ohne fields – Entwurf wird übersprungen.'
          );
        }
        continue;
      }
      if (!KBS.content.isPublished(page)) {
        continue;
      }
      if (!schemas[page.type]) {
        try {
          schemas[page.type] = await KBS.schema.load(page.type);
        } catch (errLoad) {
          pushErr({
            where: 'Seite „' + (page.title || page.id) + '“',
            path: 'schemas/' + page.type + '.json',
            message: 'Schema fehlt oder ist nicht lesbar: „' + page.type + '“.'
          });
          continue;
        }
      }
      if (!schemas[page.type]) {
        continue;
      }
      var result = KBS.content.validatePage(page, schemas[page.type], {
        pages: pages,
        reservedExtra: reservedExtra
      });
      result.errors.forEach(function (e) {
        pushErr(formatError('Seite „' + (page.title || page.id) + '“', e));
      });
    }

    // Slug-Eindeutigkeit über ALLE Seiten (auch Entwürfe)
    var slugOwners = Object.create(null);
    pages.forEach(function (p) {
      if (p._damaged) {
        return;
      }
      var slug = String(p.slug || '').trim();
      if (!slug) {
        return;
      }
      if (!slugOwners[slug]) {
        slugOwners[slug] = [];
      }
      slugOwners[slug].push(p);
    });
    Object.keys(slugOwners).forEach(function (slug) {
      var owners = slugOwners[slug];
      if (owners.length < 2) {
        return;
      }
      owners.forEach(function (p) {
        var others = owners
          .filter(function (o) {
            return o !== p;
          })
          .map(function (o) {
            return o.title || o.id;
          })
          .join(', ');
        pushErr({
          where: 'Seite „' + (p.title || p.id) + '“',
          path: 'slug',
          message: 'Die Adresse „' + slug + '“ ist bereits vergeben (' + others + ').'
        });
      });
    });

    if (KBS.slugs) {
      // Format/Reserviert/static-Kollision nur für veröffentlichte Seiten (N11 / SPEC 8)
      pages.forEach(function (p) {
        if (p._damaged || !KBS.content.isPublished(p)) {
          return;
        }
        // validatePage prüft das bereits inkl. reservedExtra – hier nur Randfälle absichern
        var edge = KBS.slugs.checkFormat(p.slug);
        edge.forEach(function (m) {
          if (/Leerraum/.test(m)) {
            pushErr({
              where: 'Seite „' + (p.title || p.id) + '“',
              path: 'slug',
              message: m
            });
          }
        });
      });
      KBS.slugs.checkIndexRules(pages).forEach(function (m) {
        pushErr({ where: 'Export', path: 'slug', message: m });
      });
      if (typeof KBS.slugs.checkStaticForbidden === 'function') {
        var forbidden = await KBS.slugs.checkStaticForbidden();
        forbidden.forEach(function (m) {
          pushErr({ where: 'static/', path: 'static', message: m });
        });
      }
    }

    // Kein früher Abbruch: weitere Stufen sammeln weitere Fehler (S11)

    progress(onProgress, 'Seiten werden gerendert …', 0.2);

    var packed = await KBS.render.loadPartials();
    (packed.unreadable || []).forEach(function (path) {
      pushErr({
        where: 'Templates',
        path: path,
        message: 'Partial nicht lesbar: „' + path + '“.'
      });
    });

    var published = pages.filter(function (p) {
      return !p._damaged && KBS.content.isPublished(p);
    });
    var skippedDrafts = pages
      .filter(function (p) {
        return !p._damaged && !KBS.content.isPublished(p);
      })
      .map(function (p) {
        return p.id;
      });

    var renderedPages = [];
    var allRefs = [];
    var seedHtmls = [];

    for (var p = 0; p < published.length; p++) {
      var pg = published[p];
      progress(
        onProgress,
        'Seite „' + (pg.title || pg.id) + '“ wird gerendert …',
        0.2 + 0.45 * (p / Math.max(published.length, 1))
      );

      if (!schemas[pg.type]) {
        try {
          schemas[pg.type] = await KBS.schema.load(pg.type);
        } catch (err2) {
          pushErr({
            where: 'Seite „' + (pg.title || pg.id) + '“',
            path: 'schemas/' + pg.type + '.json',
            message: 'Schema fehlt oder ist nicht lesbar: „' + pg.type + '“.'
          });
          continue;
        }
      }
      var schema = schemas[pg.type];
      if (!schema || !schema.template) {
        pushErr({
          where: 'Seite „' + (pg.title || pg.id) + '“',
          path: 'template',
          message: 'Im Schema fehlt der Template-Name.'
        });
        continue;
      }
      var templatePath = 'templates/' + schema.template;
      if (!(await KBS.fs.exists(templatePath))) {
        pushErr({
          where: 'Seite „' + (pg.title || pg.id) + '“',
          path: templatePath,
          message: 'Template fehlt: „' + templatePath + '“.'
        });
        continue;
      }

      var templateHtml;
      try {
        templateHtml = await KBS.fs.readText(templatePath);
      } catch (errTpl) {
        pushErr({
          where: 'Seite „' + (pg.title || pg.id) + '“',
          path: templatePath,
          message: 'Template nicht lesbar: „' + templatePath + '“.'
        });
        continue;
      }
      seedHtmls.push(templateHtml);

      // Relative .html-Links in Vorlage (Prototyp-Rest)
      (function warnHtmlLinks(html, srcPath) {
        var doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
        var nodes = doc.querySelectorAll ? doc.querySelectorAll('[href]') : [];
        for (var hi = 0; hi < nodes.length; hi++) {
          var el = nodes[hi];
          if (!el || el.hasAttribute('data-link') || el.hasAttribute('data-attr')) {
            continue;
          }
          var href = String(el.getAttribute('href') || '').trim();
          if (!href || /^(https?:|mailto:|tel:|#|\/\/)/i.test(href)) {
            continue;
          }
          var pathOnly = href.split(/[?#]/)[0];
          if (/\.html?$/i.test(pathOnly)) {
            pushWarn(
              'Vorlage „' +
                srcPath +
                '“: relativer Link auf „' +
                href +
                '“ – Prototyp-Rest. Bitte data-link="<slug>" oder /slug/ verwenden.'
            );
          }
        }
      })(templateHtml, templatePath);

      var rendered = KBS.render.page({
        templateHtml: templateHtml,
        templatePath: templatePath,
        page: pg,
        pages: pages,
        global: globalData,
        site: site,
        partials: packed.partials,
        partialPaths: packed.partialPaths
      });

      (rendered.warnings || []).forEach(function (w) {
        pushWarn('Seite „' + (pg.title || pg.id) + '“: ' + w);
      });

      var outRel = KBS.paths.outputPathForPage(pg);
      collectRefsFromHtml(rendered.html, outRel).forEach(function (ref) {
        allRefs.push({
          projectPath: ref.projectPath,
          raw: ref.raw,
          page: pg,
          schema: schema
        });
        // Nur der Rohpfad im HTML/CSS zählt (S3) – projectPath ist oft content/media/…
        if (/(?:^|\/)content\/media\//.test(ref.raw)) {
          pushWarn(
            'Seite „' +
              (pg.title || pg.id) +
              '“: Verweis „' +
              ref.raw +
              '“ zeigt auf content/media/ – in dist/ liegt die Datei unter media/. Bitte media/… verwenden.'
          );
        }
      });

      renderedPages.push({
        id: pg.id,
        outRel: outRel,
        html: rendered.html,
        page: pg,
        schema: schema
      });
    }

    // K7: nur von Templates aus erreichbare Partials (ungenutzte Dateien ignorieren)
    var missingPartials = KBS.render.missingPartialRefs(seedHtmls, packed);
    missingPartials.forEach(function (name) {
      pushErr({
        where: 'Templates',
        path: 'templates/partials/' + name + '.html',
        message: 'Partial fehlt: „' + name + '“ (templates/partials/' + name + '.html).'
      });
    });

    progress(onProgress, 'Dateien werden geprüft …', 0.65);

    // CSS url() aus assets/
    try {
      var cssFiles = await listAssetCssFiles();
      for (var ci = 0; ci < cssFiles.length; ci++) {
        var cssPath = cssFiles[ci];
        var cssText = await KBS.fs.readText(cssPath);
        collectRefsFromCss(cssText, cssPath).forEach(function (ref) {
          allRefs.push({
            projectPath: ref.projectPath,
            raw: ref.raw,
            page: null,
            schema: null,
            fromCss: cssPath
          });
        });
      }
    } catch (errCss) {
      pushWarn('CSS-Verweise konnten nicht vollständig geprüft werden.');
    }

    var seenRef = Object.create(null);
    for (var ri = 0; ri < allRefs.length; ri++) {
      var item = allRefs[ri];
      var refPath = item.projectPath;
      if (seenRef[refPath]) {
        continue;
      }
      seenRef[refPath] = true;

      if (isAssetOrMedia(refPath)) {
        if (!(await KBS.fs.exists(refPath))) {
          var where = item.page
            ? 'Seite „' + (item.page.title || item.page.id) + '“'
            : item.fromCss
              ? 'Datei „' + item.fromCss + '“'
              : 'Medien';
          var label = fieldLabelForMedia(item.page, item.schema, refPath);
          var shown = mediaDisplayPath(refPath);
          var msg = label
            ? label + ': Datei ' + shown + ' fehlt.'
            : 'Datei ' + shown + ' fehlt.';
          pushErr({
            where: where,
            path: refPath,
            message: msg
          });
        }
        continue;
      }

      // static/: erfüllt wenn Datei unter static/ liegt, sonst Warnung
      var staticCandidate = 'static/' + refPath;
      if (await KBS.fs.exists(staticCandidate)) {
        continue;
      }
      // Seiten-URL?
      var slugGuess = String(refPath).replace(/\/index\.html$/i, '').replace(/\/$/, '');
      var pageHit = pages.some(function (pg2) {
        return (
          !pg2._damaged &&
          KBS.content.isPublished(pg2) &&
          String(pg2.slug || '').trim() === slugGuess
        );
      });
      if (pageHit) {
        continue;
      }
      if (slugGuess && !/\.[a-z0-9]+$/i.test(slugGuess)) {
        pushWarn('Verweis auf Seite „' + slugGuess + '“: keine veröffentlichte Seite mit dieser Adresse.');
        continue;
      }
      pushWarn('Lokaler Verweis ohne Ziel: „' + refPath + '“.');
    }

    if (errors.length) {
      return { ok: false, errors: errors, warnings: warnings };
    }

    // Probeexport: prüfen und rendern, dist/ unberührt lassen
    if (opts.dryRun) {
      progress(onProgress, 'Probeexport fertig (ohne Schreiben).', 1);
      return {
        ok: true,
        dryRun: true,
        pages: renderedPages.map(function (item) {
          return item.id;
        }),
        files: [],
        warnings: warnings,
        skippedDrafts: skippedDrafts
      };
    }

    progress(onProgress, 'dist/ wird geleert …', 0.75);
    await clearDist();

    progress(onProgress, 'assets/, media/ und static/ werden kopiert …', 0.85);
    var skipExportNames = ['.DS_Store', 'LIESMICH.txt'];
    if (await KBS.fs.exists('assets')) {
      await KBS.fs.copyDir('assets', 'dist/assets', {
        skipHidden: true,
        skipNames: skipExportNames
      });
      assertUnderDist('dist/assets');
      filesWritten.push('dist/assets/');
    }
    if (await KBS.fs.exists('content/media')) {
      await KBS.fs.copyDir('content/media', 'dist/media', {
        skipHidden: true,
        skipNames: skipExportNames
      });
      assertUnderDist('dist/media');
      filesWritten.push('dist/media/');
    }
    if (await KBS.fs.exists('static')) {
      var staticEntries = await KBS.fs.list('static');
      for (var si = 0; si < staticEntries.length; si++) {
        var se = staticEntries[si];
        if (skipExportNames.indexOf(se.name) !== -1) {
          continue;
        }
        var ssrc = 'static/' + se.name;
        var sdst = 'dist/' + se.name;
        assertUnderDist(sdst);
        if (se.kind === 'directory') {
          await KBS.fs.copyDir(ssrc, sdst, { skipNames: skipExportNames });
        } else {
          var blob = await KBS.fs.readBlob(ssrc);
          await KBS.fs.writeBlob(sdst, blob);
        }
        filesWritten.push(sdst + (se.kind === 'directory' ? '/' : ''));
      }
    }

    var exportedPages = [];
    for (var r = 0; r < renderedPages.length; r++) {
      var itemOut = renderedPages[r];
      var outPath = 'dist/' + itemOut.outRel;
      assertUnderDist(outPath);
      var dir = KBS.paths.dirname(outPath);
      if (dir) {
        assertUnderDist(dir);
        await KBS.fs.ensureDir(dir);
      }
      await KBS.fs.writeText(outPath, itemOut.html);
      filesWritten.push(outPath);
      exportedPages.push(itemOut.id);
    }

    progress(onProgress, 'Export fertig.', 1);

    return {
      ok: true,
      pages: exportedPages,
      files: filesWritten,
      warnings: warnings,
      skippedDrafts: skippedDrafts
    };
  }

  KBS.export = {
    run: run
  };
})(typeof window !== 'undefined' ? window.KBS : null);
