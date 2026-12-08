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

  async function loadPartials() {
    var partials = {};
    var partialPaths = {};
    var missing = [];
    var entries = [];
    try {
      entries = await KBS.fs.list('templates/partials');
    } catch (err) {
      return { partials: partials, partialPaths: partialPaths, missing: missing };
    }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.kind !== 'file' || e.name.slice(-5) !== '.html') {
        continue;
      }
      var name = e.name.slice(0, -5);
      var path = 'templates/partials/' + e.name;
      try {
        partials[name] = await KBS.fs.readText(path);
        partialPaths[name] = path;
      } catch (err2) {
        missing.push(path);
      }
    }
    return { partials: partials, partialPaths: partialPaths, missing: missing };
  }

  function formatError(where, err) {
    return {
      where: where,
      path: err.path || '',
      message: err.message || String(err)
    };
  }

  function collectRefsFromHtml(html, outputRel) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var refs = [];
    var nodes = doc.querySelectorAll('[src], [href], [poster], [srcset]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      ['src', 'href', 'poster'].forEach(function (attr) {
        if (!el.hasAttribute(attr)) {
          return;
        }
        if (el.tagName === 'A' && attr === 'href') {
          return;
        }
        var raw = el.getAttribute(attr);
        var proj = KBS.paths.outputToProject(outputRel, raw);
        if (proj) {
          refs.push(proj);
        }
      });
      if (el.hasAttribute('srcset')) {
        String(el.getAttribute('srcset'))
          .split(',')
          .forEach(function (chunk) {
            var m = chunk.trim().match(/^(\S+)/);
            if (!m) {
              return;
            }
            var proj = KBS.paths.outputToProject(outputRel, m[1]);
            if (proj) {
              refs.push(proj);
            }
          });
      }
    }
    return refs;
  }

  async function run(opts) {
    opts = opts || {};
    var onProgress = opts.onProgress;
    var filesWritten = [];
    var warnings = [];
    var errors = [];
    var seenErr = Object.create(null);

    function pushErr(e) {
      var key = (e.where || '') + '\0' + (e.message || '');
      if (seenErr[key]) {
        return;
      }
      seenErr[key] = true;
      errors.push(e);
    }

    progress(onProgress, 'Inhalte werden geprüft …', 0.05);

    var site = await KBS.content.loadSite();
    var globalData = await KBS.content.loadGlobal();
    var globalSchema = await KBS.schema.loadGlobal();
    var pages = await KBS.content.listPages();
    var schemas = Object.create(null);
    var reservedExtra = KBS.slugs
      ? await KBS.slugs.listStaticReserved()
      : [];

    KBS.content.idMismatchesFrom(pages).forEach(function (m) {
      pushErr({
        where: 'Seite „' + m.id + '“',
        path: 'id',
        message: m.message
      });
    });

    var gResult = KBS.content.validateGlobal(globalData, globalSchema);
    gResult.errors.forEach(function (e) {
      pushErr(formatError('Globale Inhalte', e));
    });

    // Nur veröffentlichte Seiten inhaltlich prüfen (SPEC 8)
    for (var i = 0; i < pages.length; i++) {
      var page = pages[i];
      if (!schemas[page.type]) {
        schemas[page.type] = await KBS.schema.load(page.type);
      }
      if (!KBS.content.isPublished(page)) {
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

    // Format/Reserviert für alle Seiten-Slugs (Kurzcheck)
    if (KBS.slugs) {
      pages.forEach(function (p) {
        var fmt = KBS.slugs.checkFormat(p.slug);
        // Leere Slugs und Format nur bei veröffentlichten schon über validatePage;
        // bei Entwürfen nur Reserviert + Format wenn gesetzt
        if (!KBS.content.isPublished(p) && p.slug) {
          var reserved = KBS.slugs.validate(p.slug, {
            pages: [],
            reservedExtra: reservedExtra
          }).filter(function (m) {
            return /reserviert/.test(m);
          });
          reserved.forEach(function (m) {
            pushErr({
              where: 'Seite „' + (p.title || p.id) + '“',
              path: 'slug',
              message: m
            });
          });
        }
        fmt.forEach(function (m) {
          if (/fehlt/.test(m) && !KBS.content.isPublished(p)) {
            return;
          }
          if (!KBS.content.isPublished(p) && /fehlt/.test(m)) {
            return;
          }
        });
      });
      KBS.slugs.checkIndexRules(pages).forEach(function (m) {
        pushErr({ where: 'Export', path: 'slug', message: m });
      });
    }

    if (errors.length) {
      return { ok: false, errors: errors };
    }

    progress(onProgress, 'Seiten werden gerendert …', 0.2);

    var packed = await loadPartials();
    packed.missing.forEach(function (path) {
      pushErr({
        where: 'Templates',
        path: path,
        message: 'Partial fehlt: „' + path + '“.'
      });
    });

    var published = pages.filter(KBS.content.isPublished);
    var skippedDrafts = pages
      .filter(function (p) {
        return !KBS.content.isPublished(p);
      })
      .map(function (p) {
        return p.id;
      });

    var renderedPages = [];
    var allRefs = [];

    for (var p = 0; p < published.length; p++) {
      var pg = published[p];
      progress(
        onProgress,
        'Seite „' + (pg.title || pg.id) + '“ wird gerendert …',
        0.2 + 0.45 * (p / Math.max(published.length, 1))
      );

      var schema = schemas[pg.type];
      var templatePath = 'templates/' + schema.template;
      if (!(await KBS.fs.exists(templatePath))) {
        pushErr({
          where: 'Seite „' + (pg.title || pg.id) + '“',
          path: templatePath,
          message: 'Template fehlt: „' + templatePath + '“.'
        });
        continue;
      }

      var templateHtml = await KBS.fs.readText(templatePath);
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
        warnings.push('Seite „' + (pg.title || pg.id) + '“: ' + w);
      });

      var outRel = KBS.paths.outputPathForPage(pg);
      collectRefsFromHtml(rendered.html, outRel).forEach(function (ref) {
        allRefs.push(ref);
      });

      renderedPages.push({
        id: pg.id,
        outRel: outRel,
        html: rendered.html
      });
    }

    if (errors.length) {
      return { ok: false, errors: errors };
    }

    progress(onProgress, 'Dateien werden geprüft …', 0.65);
    var seenRef = Object.create(null);
    for (var ri = 0; ri < allRefs.length; ri++) {
      var ref = allRefs[ri];
      if (seenRef[ref]) {
        continue;
      }
      seenRef[ref] = true;
      if (!(await KBS.fs.exists(ref))) {
        pushErr({
          where: 'Medien',
          path: ref,
          message: 'Referenzierte Datei fehlt: „' + ref + '“.'
        });
      }
    }

    if (errors.length) {
      return { ok: false, errors: errors };
    }

    progress(onProgress, 'dist/ wird geleert …', 0.75);
    await clearDist();

    progress(onProgress, 'assets/, media/ und static/ werden kopiert …', 0.85);
    if (await KBS.fs.exists('assets')) {
      await KBS.fs.copyDir('assets', 'dist/assets', { skipHidden: true });
      assertUnderDist('dist/assets');
      filesWritten.push('dist/assets/');
    }
    if (await KBS.fs.exists('content/media')) {
      await KBS.fs.copyDir('content/media', 'dist/media', { skipHidden: true });
      assertUnderDist('dist/media');
      filesWritten.push('dist/media/');
    }
    if (await KBS.fs.exists('static')) {
      // static/ → Stamm von dist/, inkl. .htaccess, ohne .DS_Store
      var staticEntries = await KBS.fs.list('static');
      for (var si = 0; si < staticEntries.length; si++) {
        var se = staticEntries[si];
        if (se.name === '.DS_Store') {
          continue;
        }
        var ssrc = 'static/' + se.name;
        var sdst = 'dist/' + se.name;
        assertUnderDist(sdst);
        if (se.kind === 'directory') {
          await KBS.fs.copyDir(ssrc, sdst, { skipNames: ['.DS_Store'] });
        } else {
          var blob = await KBS.fs.readBlob(ssrc);
          await KBS.fs.writeBlob(sdst, blob);
        }
        filesWritten.push(sdst + (se.kind === 'directory' ? '/' : ''));
      }
    }

    var exportedPages = [];
    for (var r = 0; r < renderedPages.length; r++) {
      var item = renderedPages[r];
      var outPath = 'dist/' + item.outRel;
      assertUnderDist(outPath);
      var dir = KBS.paths.dirname(outPath);
      if (dir) {
        assertUnderDist(dir);
        await KBS.fs.ensureDir(dir);
      }
      await KBS.fs.writeText(outPath, item.html);
      filesWritten.push(outPath);
      exportedPages.push(item.id);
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
