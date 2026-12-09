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

  /**
   * @param {string[]} warnings
   * @returns {Array<{ key: string, title: string, detail: string, count: number, wheres: string[] }>}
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
          wheres: []
        };
        order.push(c.key);
      }
      map[c.key].count += 1;
      if (c.where && map[c.key].wheres.indexOf(c.where) === -1) {
        map[c.key].wheres.push(c.where);
      }
    });
    return order.map(function (k) {
      return map[k];
    });
  }

  /**
   * Gruppiert Prüffindings nach code + Kernbotschaft.
   * @param {object[]} findings
   * @returns {{ errors: object[], hints: object[], okSummary: string[] }}
   */
  function groupFindings(findings) {
    var errors = [];
    var hints = [];
    var okCodes = Object.create(null);
    var errMap = Object.create(null);
    var hintMap = Object.create(null);

    function groupKey(f) {
      var msg = String(f.message || '');
      // Link-Warnungen aus Export zusammenziehen
      var c = classifyWarning(msg);
      if (c.key.indexOf('link-') === 0) {
        return f.code + '\0' + c.key;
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
      if (!bucket[gk]) {
        var entry = {
          code: f.code || '',
          level: f.level,
          message: f.message || '',
          where: f.where || '',
          fix: defaultFix(f),
          count: 0,
          wheres: []
        };
        bucket[gk] = entry;
        list.push(entry);
      }
      bucket[gk].count += 1;
      if (f.where && bucket[gk].wheres.indexOf(f.where) === -1) {
        bucket[gk].wheres.push(f.where);
      }
    });

    return {
      errors: errors,
      hints: hints,
      okSummary: Object.keys(okCodes)
    };
  }

  /**
   * Markdown im gebündelten Format (B6).
   */
  function formatMarkdown(report, isoTime) {
    report = report || {};
    var summary = report.summary || { ok: 0, warn: 0, err: 0 };
    var status = report.notSetup && summary.err === 0 && summary.warn === 0
      ? 'gelb'
      : overallStatus(summary);
    if (report.notSetup && status === 'grün') {
      status = 'gelb';
    }
    var exportHint =
      summary.err === 0 ? ' (Export möglich)' : ' (Export blockiert)';
    var grouped = groupFindings(report.findings || []);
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
        (summary.err || 0) +
        ' rot, ' +
        (summary.warn || 0) +
        ' gelb, ' +
        (summary.ok || 0) +
        ' grün'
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
    var summary = report.summary || { ok: 0, warn: 0, err: 0 };
    var status = report.notSetup && summary.err === 0
      ? 'gelb'
      : overallStatus(summary);
    if (report.notSetup && status === 'grün') {
      status = 'gelb';
    }
    var grouped = groupFindings(report.findings || []);
    return {
      time: isoTime || new Date().toISOString(),
      status: status,
      summary: summary,
      notSetup: !!report.notSetup,
      errors: grouped.errors.map(function (g) {
        return {
          code: g.code,
          level: 'err',
          message: g.message,
          count: g.count,
          wheres: g.wheres,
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
    var warnN = warnGroups.reduce(function (n, g) {
      return n + g.count;
    }, 0);
    var pageN = (result.pages || []).length;
    var kind = !result.ok ? 'err' : warnN ? 'warn' : 'ok';
    var headline;
    if (!result.ok) {
      headline =
        'Export abgebrochen – ' +
        errN +
        ' Fehler' +
        (warnN ? ' · ' + warnN + ' Hinweise' : '');
    } else {
      headline =
        'Export fertig – ' +
        pageN +
        ' Seiten · ' +
        errN +
        ' Fehler · ' +
        warnGroups.length +
        ' Hinweis' +
        (warnGroups.length === 1 ? '' : 'e');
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
      var label =
        g.title +
        (g.count > 1 ? ' (' + g.count + '×)' : '') +
        (g.detail && g.detail !== g.title ? ' – ' + g.detail : '');
      var lines = [];
      if (g.wheres.length) {
        lines.push('Betrifft: ' + g.wheres.join(', '));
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
