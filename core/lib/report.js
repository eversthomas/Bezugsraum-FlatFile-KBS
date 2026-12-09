/**
 * KBS.report – gruppiert Befunde/Warnungen für Prüfbericht und Export-UI.
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('report.js: kbs.js zuerst laden');
  }

  function overallStatus(summary) {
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
    if (f && f.fix) {
      return f.fix;
    }
    if (f && f.level === 'ok') {
      return '';
    }
    var code = f && f.code ? f.code : '';
    if (code === 'not-setup') {
      return 'Prototyp in _prototype/ ablegen und Einrichtung mit der KI starten (start.html).';
    }
    if (code === 'marking-unknown') {
      return 'Bauplan um das Feld ergänzen oder die Markierung in der Vorlage korrigieren.';
    }
    if (code === 'field-unused') {
      return 'Markierung in der Vorlage ergänzen oder das Feld aus dem Bauplan entfernen.';
    }
    if (code === 'optional-no-if') {
      return 'data-if mit derselben Feld-ID am Element oder einem Elternelement ergänzen.';
    }
    if (code === 'export-error' || code === 'export-probe') {
      return 'Die genannten Export-Fehler beheben und erneut prüfen.';
    }
    if (code === 'html-link') {
      return 'Statt relativer .html-Links data-link="<slug>" oder einen stamm-relativen Pfad (/slug/) verwenden.';
    }
    if (code === 'export-warn' || code === 'link-draft' || code === 'link-missing') {
      return 'Zielseite veröffentlichen oder den Link entfernen.';
    }
    // Kein generischer Text für unbekannte Codes (vermeidet irreführende Abhilfe bei Grün/Sonstigem)
    return '';
  }

  /**
   * Normalisiert Export-/Render-Warnungen zu Gruppenschlüsseln.
   * @param {string} raw
   * @returns {{ key: string, title: string, detail: string, where: string }}
   */
  function classifyWarning(raw) {
    var text = String(raw || '').trim();
    var m;
    m = text.match(/^Seite\s+„([^“]+)“:\s*(.*)$/);
    if (m) {
      var rest = m[2];
      var inner = classifyWarning(rest);
      if (inner.key.indexOf('raw:') !== 0) {
        return {
          key: inner.key,
          title: inner.title,
          detail: inner.detail || rest,
          where: m[1]
        };
      }
      return {
        key: 'page:' + rest,
        title: rest,
        detail: rest,
        where: m[1]
      };
    }
    m = text.match(/^data-link="([^"]+)":\s*Zielseite\s+„([^“]*)“\s+ist Entwurf/i);
    if (m) {
      return {
        key: 'link-draft:' + m[1],
        title: 'Link auf Entwurf',
        detail: 'data-link="' + m[1] + '" → „' + m[2] + '“',
        where: ''
      };
    }
    m = text.match(/^data-link="([^"]+)":\s*keine Seite/i);
    if (m) {
      return {
        key: 'link-missing:' + m[1],
        title: 'Link ohne Zielseite',
        detail: 'data-link="' + m[1] + '"',
        where: ''
      };
    }
    return {
      key: 'raw:' + text,
      title: text,
      detail: text,
      where: ''
    };
  }

  function targetLabelFromDetail(detail) {
    var m = String(detail || '').match(/→\s*„([^“]+)“/);
    if (m) {
      return m[1];
    }
    m = String(detail || '').match(/data-link="([^"]+)"/);
    return m ? m[1] : String(detail || '');
  }

  /**
   * @param {string[]} warnings
   * @returns {Array<{ key: string, title: string, detail: string, count: number, wheres: string[], targets: string[] }>}
   */
  function groupWarnings(warnings) {
    var map = Object.create(null);
    var order = [];
    (warnings || []).forEach(function (w) {
      var c = classifyWarning(w);
      if (!map[c.key]) {
        map[c.key] = {
          key: c.key,
          title: c.title,
          detail: c.detail,
          count: 0,
          wheres: [],
          targets: []
        };
        order.push(c.key);
      }
      map[c.key].count += 1;
      if (c.where && map[c.key].wheres.indexOf(c.where) === -1) {
        map[c.key].wheres.push(c.where);
      }
      var t = targetLabelFromDetail(c.detail);
      if (t && map[c.key].targets.indexOf(t) === -1) {
        map[c.key].targets.push(t);
      }
    });
    var raw = order.map(function (k) {
      return map[k];
    });
    return mergeSameCause(raw);
  }

  /** Gleiche Ursache, mehrere Ziele → ein Eintrag. */
  function mergeSameCause(groups) {
    var drafts = [];
    var missing = [];
    var rest = [];
    (groups || []).forEach(function (g) {
      if (g.key.indexOf('link-draft:') === 0) {
        drafts.push(g);
      } else if (g.key.indexOf('link-missing:') === 0) {
        missing.push(g);
      } else {
        rest.push(g);
      }
    });
    function pack(list, kind) {
      if (!list.length) {
        return null;
      }
      var targets = [];
      var wheres = [];
      var count = 0;
      list.forEach(function (g) {
        count += g.count;
        (g.targets || []).forEach(function (t) {
          if (targets.indexOf(t) === -1) {
            targets.push(t);
          }
        });
        (g.wheres || []).forEach(function (w) {
          if (wheres.indexOf(w) === -1) {
            wheres.push(w);
          }
        });
      });
      var title =
        kind === 'draft'
          ? targets.length +
            ' Link' +
            (targets.length === 1 ? '' : 's') +
            ' zeigen auf Entwürfe: ' +
            targets.join(', ')
          : targets.length +
            ' Link' +
            (targets.length === 1 ? '' : 's') +
            ' ohne Zielseite: ' +
            targets.join(', ');
      return {
        key: kind === 'draft' ? 'link-draft' : 'link-missing',
        title: title,
        detail: title,
        count: count,
        wheres: wheres,
        targets: targets
      };
    }
    var out = [];
    var d = pack(drafts, 'draft');
    var m = pack(missing, 'missing');
    if (d) {
      out.push(d);
    }
    if (m) {
      out.push(m);
    }
    return out.concat(rest);
  }

  function pageCountOf(report) {
    if (report && report.exportProbe && report.exportProbe.pages) {
      return report.exportProbe.pages.length;
    }
    if (report && typeof report.pageCount === 'number') {
      return report.pageCount;
    }
    var n = 0;
    (report && report.findings ? report.findings : []).forEach(function (f) {
      if (f && f.code === 'content-ok' && /Seite/.test(f.message || '')) {
        n += 1;
      }
    });
    return n;
  }

  function formatWheres(wheres, pageCount) {
    return (wheres || []).map(function (w) {
      var m = String(w).match(/^templates\/partials\/([^/]+)\.html$/i);
      if (m) {
        var label = 'Partial „' + m[1] + '“';
        if (pageCount > 0) {
          label += ' (betrifft alle ' + pageCount + ' Seiten)';
        }
        return label;
      }
      return w;
    });
  }

  /**
   * Gruppiert Prüffindings nach Ursache.
   * @param {object[]} findings
   * @param {{ pageCount?: number }} [opts]
   * @returns {{ errors: object[], hints: object[], okSummary: string[], bundled: { ok:number, warn:number, err:number } }}
   */
  function groupFindings(findings, opts) {
    opts = opts || {};
    var errors = [];
    var hints = [];
    var okCodes = Object.create(null);
    var errMap = Object.create(null);
    var hintMap = Object.create(null);
    var pageCount = opts.pageCount || 0;

    function groupKey(f) {
      var msg = String(f.message || '');
      var c = classifyWarning(msg);
      if (c.key.indexOf('link-draft:') === 0) {
        return String(f.code || '') + '\0link-draft';
      }
      if (c.key.indexOf('link-missing:') === 0) {
        return String(f.code || '') + '\0link-missing';
      }
      return String(f.code || '') + '\0' + msg;
    }

    (findings || []).forEach(function (f) {
      if (!f) {
        return;
      }
      if (f.level === 'ok') {
        var label =
          f.code === 'schema-ok'
            ? 'Baupläne'
            : f.code === 'content-ok'
              ? 'Inhalte'
              : f.code === 'site-ok'
                ? 'site.json'
                : f.code === 'export-probe'
                  ? 'Probeexport'
                  : f.message || f.code;
        if (!okCodes[label]) {
          okCodes[label] = true;
        }
        return;
      }
      var bucket = f.level === 'err' ? errMap : hintMap;
      var list = f.level === 'err' ? errors : hints;
      var gk = groupKey(f);
      var c = classifyWarning(f.message || '');
      if (!bucket[gk]) {
        var entry = {
          code: f.code || '',
          level: f.level,
          message: f.message || '',
          where: f.where || '',
          fix: defaultFix(f),
          count: 0,
          wheres: [],
          targets: []
        };
        bucket[gk] = entry;
        list.push(entry);
      }
      bucket[gk].count += 1;
      if (f.where && bucket[gk].wheres.indexOf(f.where) === -1) {
        bucket[gk].wheres.push(f.where);
      }
      if (c.key.indexOf('link-') === 0) {
        var t = targetLabelFromDetail(c.detail);
        if (t && bucket[gk].targets.indexOf(t) === -1) {
          bucket[gk].targets.push(t);
        }
      }
    });

    function finalize(list) {
      return list.map(function (g) {
        if (g.targets && g.targets.length) {
          if (/Entwurf/i.test(g.message || '')) {
            g.message =
              g.targets.length +
              ' Link' +
              (g.targets.length === 1 ? '' : 's') +
              ' zeigen auf Entwürfe: ' +
              g.targets.join(', ');
          } else if (/keine Seite/i.test(g.message || '')) {
            g.message =
              g.targets.length +
              ' Link' +
              (g.targets.length === 1 ? '' : 's') +
              ' ohne Zielseite: ' +
              g.targets.join(', ');
          }
        }
        g.wheres = formatWheres(g.wheres, pageCount);
        return g;
      });
    }

    errors = finalize(errors);
    hints = finalize(hints);

    return {
      errors: errors,
      hints: hints,
      okSummary: Object.keys(okCodes),
      bundled: {
        err: errors.length,
        warn: hints.length,
        ok: Object.keys(okCodes).length
      }
    };
  }

  /**
   * Markdown im gebündelten Format (B6).
   */
  function formatMarkdown(report, isoTime) {
    report = report || {};
    var pageCount = pageCountOf(report);
    var grouped = groupFindings(report.findings || [], { pageCount: pageCount });
    var bundled = grouped.bundled || { ok: 0, warn: 0, err: 0 };
    var status = report.notSetup && bundled.err === 0
      ? 'gelb'
      : overallStatus(bundled);
    if (report.notSetup && status === 'grün') {
      status = 'gelb';
    }
    var exportHint =
      bundled.err === 0 ? ' (Export möglich)' : ' (Export blockiert)';
    var lines = [];
    lines.push(
      '# Prüfbericht – ' +
        (isoTime || new Date().toISOString()) +
        ' · Status: ' +
        status.toUpperCase() +
        exportHint
    );
    lines.push('');

    var probe = report.exportProbe;
    if (probe) {
      var pageN = (probe.pages || []).length;
      var draftN = (probe.skippedDrafts || []).length;
      lines.push(
        'Export (Probe, im Speicher): ' +
          (probe.ok ? 'erfolgreich' : 'fehlgeschlagen') +
          ' · ' +
          pageN +
          ' Seiten' +
          (draftN ? ' · ' + draftN + ' Entwürfe übersprungen' : '')
      );
    }

    lines.push(
      'Kurz: ' +
        bundled.err +
        ' Fehler, ' +
        bundled.warn +
        ' Hinweis' +
        (bundled.warn === 1 ? '' : 'e') +
        ' (gebündelt)'
    );
    lines.push('');

    lines.push('## Fehler (' + grouped.errors.length + ')');
    if (!grouped.errors.length) {
      lines.push('Keine.');
    } else {
      grouped.errors.forEach(function (g, i) {
        lines.push(
          (i + 1) +
            '. **' +
            (g.message || g.code) +
            '**' +
            (g.count > 1 ? ' (' + g.count + '×)' : '')
        );
        if (g.wheres.length) {
          lines.push('   Betrifft: ' + g.wheres.join(', '));
        }
        if (g.fix) {
          lines.push('   Abhilfe: ' + g.fix);
        }
      });
    }
    lines.push('');

    lines.push('## Hinweise (' + grouped.hints.length + ')');
    if (!grouped.hints.length) {
      lines.push('Keine.');
    } else {
      grouped.hints.forEach(function (g, i) {
        lines.push(
          (i + 1) +
            '. **' +
            (g.message || g.code) +
            '**' +
            (g.count > 1 ? ' (' + g.count + '×)' : '')
        );
        if (g.wheres.length) {
          lines.push('   Betrifft: ' + g.wheres.join(', '));
        }
        if (g.fix) {
          lines.push('   Abhilfe: ' + g.fix);
        }
      });
    }
    lines.push('');

    lines.push('## Ohne Befund');
    if (grouped.okSummary.length) {
      lines.push(grouped.okSummary.join(' ✓ · ') + ' ✓');
    } else if (report.notSetup) {
      lines.push('Noch nicht eingerichtet.');
    } else {
      lines.push('—');
    }
    lines.push('');
    return lines.join('\n');
  }

  /**
   * Maschinenlesbare Zusammenfassung.
   */
  function formatJson(report, isoTime) {
    report = report || {};
    var pageCount = pageCountOf(report);
    var grouped = groupFindings(report.findings || [], { pageCount: pageCount });
    var bundled = grouped.bundled || { ok: 0, warn: 0, err: 0 };
    var status = report.notSetup && bundled.err === 0
      ? 'gelb'
      : overallStatus(bundled);
    if (report.notSetup && status === 'grün') {
      status = 'gelb';
    }
    return {
      time: isoTime || new Date().toISOString(),
      status: status,
      summary: bundled,
      summaryRaw: report.summary || null,
      notSetup: !!report.notSetup,
      errors: grouped.errors.map(function (g) {
        return {
          code: g.code,
          level: 'err',
          message: g.message,
          count: g.count,
          wheres: g.wheres,
          targets: g.targets || [],
          fix: g.fix
        };
      }),
      hints: grouped.hints.map(function (g) {
        return {
          code: g.code,
          level: 'warn',
          message: g.message,
          count: g.count,
          wheres: g.wheres,
          targets: g.targets || [],
          fix: g.fix
        };
      }),
      ok: grouped.okSummary
    };
  }

  /**
   * Kurztext + gruppierte Details für die Statuszeile.
   * @returns {{ headline: string, kind: string, groups: Array<{label:string, open:boolean, lines:string[]}> }}
   */
  function exportUiSummary(result) {
    result = result || {};
    var errN = (result.errors || []).length;
    var warnGroups = groupWarnings(result.warnings || []);
    var hintN = warnGroups.length;
    var pageN = (result.pages || []).length;
    var kind = !result.ok ? 'err' : hintN ? 'warn' : 'ok';
    var headline;
    if (!result.ok) {
      headline =
        'Export abgebrochen – ' +
        errN +
        ' Fehler' +
        (hintN ? ' · ' + hintN + ' Hinweis' + (hintN === 1 ? '' : 'e') : '');
    } else {
      headline =
        'Export fertig – ' +
        pageN +
        ' Seiten · ' +
        errN +
        ' Fehler · ' +
        hintN +
        ' Hinweis' +
        (hintN === 1 ? '' : 'e');
      if (result.skippedDrafts && result.skippedDrafts.length) {
        headline +=
          ' · ' + result.skippedDrafts.length + ' Entwürfe übersprungen';
      }
    }
    var groups = [];
    if (errN) {
      groups.push({
        label: 'Fehler (' + errN + ')',
        open: true,
        lines: (result.errors || []).map(function (e) {
          var head = e.where ? e.where + ' – ' : '';
          return head + (e.message || String(e));
        })
      });
    }
    warnGroups.forEach(function (g) {
      var label = g.title;
      var lines = [];
      var whereLabels = formatWheres(g.wheres, pageN);
      if (whereLabels.length) {
        lines.push('Betrifft: ' + whereLabels.join(', '));
      }
      if (g.count > g.targets.length && g.targets.length) {
        lines.push('Vorkommen: ' + g.count + '×');
      }
      lines.push('Abhilfe: Zielseite veröffentlichen oder Link entfernen.');
      groups.push({
        label: label,
        open: false,
        lines: lines
      });
    });
    return { headline: headline, kind: kind, groups: groups };
  }

  KBS.report = {
    overallStatus: overallStatus,
    defaultFix: defaultFix,
    classifyWarning: classifyWarning,
    groupWarnings: groupWarnings,
    groupFindings: groupFindings,
    formatMarkdown: formatMarkdown,
    formatJson: formatJson,
    exportUiSummary: exportUiSummary
  };
})(typeof window !== 'undefined' ? window.KBS : null);
