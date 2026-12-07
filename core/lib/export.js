/**
 * KBS.export – Projekt nach dist/ exportieren (SPEC 8).
 * Validierung über content.js; bei Fehlern kein Schreiben.
 * Erst alle Seiten im Speicher rendern, dann dist/ leeren und schreiben (S1).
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

  /** Nur Pfade unter dist/ – nie darüber hinaus. */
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
    var entries = [];
    try {
      entries = await KBS.fs.list('templates/partials');
    } catch (err) {
      return { partials: partials, partialPaths: partialPaths };
    }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.kind !== 'file' || e.name.slice(-5) !== '.html') {
        continue;
      }
      var name = e.name.slice(0, -5);
      var path = 'templates/partials/' + e.name;
      partials[name] = await KBS.fs.readText(path);
      partialPaths[name] = path;
    }
    return { partials: partials, partialPaths: partialPaths };
  }

  function formatError(where, err) {
    return {
      where: where,
      path: err.path || '',
      message: err.message || String(err)
    };
  }

  /** media/… in Inhalten → content/media/… */
  function projectMediaPath(src) {
    var s = String(src || '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (!s) {
      return null;
    }
    if (s.indexOf('content/media/') === 0) {
      return s;
    }
    if (s.indexOf('media/') === 0) {
      return 'content/' + s;
    }
    return s;
  }

  function collectImageSrcs(value, out) {
    if (!value) {
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(function (v) {
        collectImageSrcs(v, out);
      });
      return;
    }
    if (typeof value === 'object') {
      if (Object.prototype.hasOwnProperty.call(value, 'src') && value.src) {
        out.push(String(value.src));
      }
      Object.keys(value).forEach(function (k) {
        if (k === 'src' || k === 'alt') {
          return;
        }
        collectImageSrcs(value[k], out);
      });
    }
  }

  /**
   * @param {{ onProgress?: Function }} [opts]
   * @returns {Promise<{
   *   ok: boolean,
   *   errors?: Array<{where,path,message}>,
   *   pages?: string[],
   *   files?: string[],
   *   warnings?: string[],
   *   skippedDrafts?: string[]
   * }>}
   */
  async function run(opts) {
    opts = opts || {};
    var onProgress = opts.onProgress;
    var filesWritten = [];
    var warnings = [];
    var errors = [];

    progress(onProgress, 'Inhalte werden geprüft …', 0.05);

    var site = await KBS.content.loadSite();
    var globalData = await KBS.content.loadGlobal();
    var globalSchema = await KBS.schema.loadGlobal();
    var pages = await KBS.content.listPages();
    var schemas = Object.create(null);

    var mismatches = KBS.content.idMismatchesFrom(pages);
    mismatches.forEach(function (m) {
      errors.push({
        where: 'Seite „' + m.id + '“',
        path: 'id',
        message: m.message
      });
    });

    var gResult = KBS.content.validateGlobal(globalData, globalSchema);
    gResult.errors.forEach(function (e) {
      errors.push(formatError('Globale Inhalte', e));
    });

    for (var i = 0; i < pages.length; i++) {
      var page = pages[i];
      if (!schemas[page.type]) {
        schemas[page.type] = await KBS.schema.load(page.type);
      }
      var result = KBS.content.validatePage(page, schemas[page.type]);
      result.errors.forEach(function (e) {
        errors.push(formatError('Seite „' + (page.title || page.id) + '“', e));
      });
    }

    // K4: doppelte Slugs unter veröffentlichten Seiten
    var publishedForCheck = pages.filter(function (p) {
      return p.status === 'published';
    });
    var slugSeen = Object.create(null);
    publishedForCheck.forEach(function (p) {
      var slug = String(p.slug || '').trim();
      if (!slug) {
        return;
      }
      if (slugSeen[slug]) {
        errors.push({
          where: 'Export',
          path: 'slug',
          message:
            'Doppelte Adresse (Slug) „' +
            slug +
            '“: Seiten „' +
            slugSeen[slug] +
            '“ und „' +
            (p.title || p.id) +
            '“.'
        });
      } else {
        slugSeen[slug] = p.title || p.id;
      }
    });

    // S8: referenzierte Bilddateien müssen existieren
    var imageSrcs = [];
    collectImageSrcs(globalData && globalData.fields ? globalData.fields : globalData, imageSrcs);
    pages.forEach(function (p) {
      collectImageSrcs(p.fields, imageSrcs);
    });
    var seenSrc = Object.create(null);
    for (var si = 0; si < imageSrcs.length; si++) {
      var raw = imageSrcs[si];
      if (seenSrc[raw]) {
        continue;
      }
      seenSrc[raw] = true;
      var proj = projectMediaPath(raw);
      if (!proj) {
        continue;
      }
      if (!(await KBS.fs.exists(proj))) {
        errors.push({
          where: 'Medien',
          path: raw,
          message: 'Bilddatei fehlt: „' + raw + '“ (erwartet unter „' + proj + '“).'
        });
      }
    }

    if (errors.length) {
      return { ok: false, errors: errors };
    }

    progress(onProgress, 'Seiten werden gerendert …', 0.2);

    var packed = await loadPartials();
    var published = publishedForCheck;
    var skippedDrafts = pages
      .filter(function (p) {
        return p.status === 'draft';
      })
      .map(function (p) {
        return p.id;
      });

    var renderedPages = [];
    for (var p = 0; p < published.length; p++) {
      var pg = published[p];
      var ratio = 0.2 + (0.45 * (p / Math.max(published.length, 1)));
      progress(
        onProgress,
        'Seite „' + (pg.title || pg.id) + '“ wird gerendert …',
        ratio
      );

      var schema = schemas[pg.type];
      var templatePath = 'templates/' + schema.template;
      var templateHtml;
      try {
        templateHtml = await KBS.fs.readText(templatePath);
      } catch (err) {
        return {
          ok: false,
          errors: [
            {
              where: 'Seite „' + (pg.title || pg.id) + '“',
              path: templatePath,
              message:
                'Template fehlt: „' +
                templatePath +
                '“ (' +
                (err && err.message ? err.message : err) +
                ').'
            }
          ]
        };
      }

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
      renderedPages.push({
        id: pg.id,
        outRel: outRel,
        html: rendered.html
      });
    }

    progress(onProgress, 'dist/ wird geleert …', 0.7);
    await clearDist();

    progress(onProgress, 'assets/ und media/ werden kopiert …', 0.8);
    if (await KBS.fs.exists('assets')) {
      await KBS.fs.copyDir('assets', 'dist/assets');
      assertUnderDist('dist/assets');
      filesWritten.push('dist/assets/');
    }
    if (await KBS.fs.exists('content/media')) {
      await KBS.fs.copyDir('content/media', 'dist/media');
      assertUnderDist('dist/media');
      filesWritten.push('dist/media/');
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
