/**
 * KBS.admin.pages – Seitenliste mit Global-Eintrag und Hinweis-Markierung.
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  /**
   * Flache Liste nach parent/order in Baumreihenfolge.
   * @param {object[]} pages
   * @returns {Array<{ page: object, depth: number }>}
   */
  function buildTree(pages) {
    var list = pages || [];
    var ids = Object.create(null);
    list.forEach(function (p) {
      if (p && p.id != null) {
        ids[String(p.id)] = true;
      }
    });

    // Unbekannter parent → wie Wurzel (S6). Zyklen: Kante zum bereits besuchten Ahnen kappen.
    var byParent = Object.create(null);
    list.forEach(function (p) {
      var key = '';
      if (p.parent != null && p.parent !== '') {
        var parentId = String(p.parent);
        if (ids[parentId] && parentId !== String(p.id)) {
          key = parentId;
        }
      }
      if (!byParent[key]) {
        byParent[key] = [];
      }
      byParent[key].push(p);
    });
    Object.keys(byParent).forEach(function (k) {
      byParent[k].sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
    });

    var out = [];
    var placed = Object.create(null);
    var visiting = Object.create(null);
    function walk(parentKey, depth) {
      var children = byParent[parentKey] || [];
      children.forEach(function (p) {
        var id = String(p.id);
        if (placed[id]) {
          return;
        }
        if (visiting[id]) {
          // Zyklus-Kante: nicht erneut einhängen
          return;
        }
        visiting[id] = true;
        placed[id] = true;
        out.push({ page: p, depth: depth });
        walk(id, depth + 1);
        visiting[id] = false;
      });
    }
    walk('', 0);
    // S6: Seiten in Zyklen ohne Wurzel trotzdem sichtbar machen
    list.forEach(function (p) {
      if (!p || p.id == null) {
        return;
      }
      var id = String(p.id);
      if (placed[id]) {
        return;
      }
      placed[id] = true;
      out.push({ page: p, depth: 0 });
      walk(id, 1);
    });
    return out;
  }

  /**
   * @param {HTMLElement} root
   * @param {{ pages: object[], selected: string, hintIds: Object, onSelect: Function, trash?: Array, onRestore?: Function, readOnly?: boolean, onMove?: Function }} opts
   * selected: 'global' oder Seiten-id
   */
  function render(root, opts) {
    opts = opts || {};
    root.innerHTML = '';
    var ul = document.createElement('ul');
    ul.className = 'kbs-pages';

    function siblingBounds(page) {
      var siblings = (opts.pages || [])
        .filter(function (p) {
          var ap =
            page.parent != null && page.parent !== ''
              ? String(page.parent)
              : '';
          var bp =
            p.parent != null && p.parent !== '' ? String(p.parent) : '';
          return ap === bp && !p._damaged;
        })
        .slice()
        .sort(function (a, b) {
          return (a.order || 0) - (b.order || 0);
        });
      var idx = -1;
      var id = page._sourceId || page.id;
      for (var i = 0; i < siblings.length; i++) {
        if ((siblings[i]._sourceId || siblings[i].id) === id) {
          idx = i;
          break;
        }
      }
      return { idx: idx, len: siblings.length };
    }

    function addItem(id, title, meta, depth, isActive, page) {
      var li = document.createElement('li');
      var row = document.createElement('div');
      row.className = 'kbs-page-row';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kbs-page-select';
      if (depth) {
        btn.classList.add('depth-' + Math.min(depth, 2));
      }
      if (isActive) {
        btn.classList.add('is-active');
      }
      var label = document.createElement('span');
      label.textContent = title;
      if (opts.hintIds && opts.hintIds[id]) {
        var badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'Hinweise';
        label.appendChild(document.createTextNode(' '));
        label.appendChild(badge);
      }
      btn.appendChild(label);
      if (meta) {
        var m = document.createElement('span');
        m.className = 'meta';
        m.textContent = meta;
        btn.appendChild(m);
      }
      btn.addEventListener('click', function () {
        if (opts.onSelect) {
          opts.onSelect(id);
        }
      });
      row.appendChild(btn);
      if (page && !opts.readOnly && typeof opts.onMove === 'function') {
        var bounds = siblingBounds(page);
        var moves = document.createElement('div');
        moves.className = 'kbs-page-move';
        var up = document.createElement('button');
        up.type = 'button';
        up.className = 'kbs-btn kbs-page-up';
        up.textContent = '↑';
        up.setAttribute('aria-label', 'Nach oben');
        up.disabled = bounds.idx <= 0;
        up.addEventListener('click', function (ev) {
          ev.stopPropagation();
          opts.onMove(id, 'up');
        });
        var down = document.createElement('button');
        down.type = 'button';
        down.className = 'kbs-btn kbs-page-down';
        down.textContent = '↓';
        down.setAttribute('aria-label', 'Nach unten');
        down.disabled = bounds.idx < 0 || bounds.idx >= bounds.len - 1;
        down.addEventListener('click', function (ev) {
          ev.stopPropagation();
          opts.onMove(id, 'down');
        });
        moves.appendChild(up);
        moves.appendChild(down);
        row.appendChild(moves);
      }
      li.appendChild(row);
      ul.appendChild(li);
    }

    addItem(
      'global',
      'Globale Inhalte',
      'Footer und gemeinsame Angaben',
      0,
      opts.selected === 'global',
      null
    );

    var pageIds = Object.create(null);
    (opts.pages || []).forEach(function (pg) {
      if (pg && pg.id != null) {
        pageIds[String(pg.id)] = true;
      }
    });

    buildTree(opts.pages).forEach(function (row) {
      var p = row.page;
      var sid = p._sourceId || p.id;
      var meta = p.status === 'published' ? 'Veröffentlicht' : 'Entwurf';
      if (p._damaged) {
        meta = 'Beschädigt · ' + (sid ? sid + '.json' : 'Datei');
      } else if (p._schemaMissing) {
        meta = 'Schema fehlt' + (p.type ? ' („' + p.type + '“)' : '');
      }
      if (p._idMismatch) {
        meta += ' · ID≠Datei';
      }
      if (p.parent != null && p.parent !== '' && !pageIds[String(p.parent)]) {
        meta += ' · Elternseite fehlt';
      }
      addItem(
        sid,
        p.title || sid || (p._sourceId ? p._sourceId + '.json' : 'Seite'),
        meta,
        row.depth,
        opts.selected === sid,
        p
      );
    });

    root.appendChild(ul);

    // Papierkorb (SPEC 8a 3c)
    var trash = opts.trash || [];
    var trashBox = document.createElement('div');
    trashBox.className = 'kbs-trash';
    var trashHead = document.createElement('div');
    trashHead.className = 'kbs-trash-head';
    trashHead.textContent = 'Papierkorb';
    trashBox.appendChild(trashHead);
    if (!trash.length) {
      var empty = document.createElement('p');
      empty.className = 'kbs-trash-empty';
      empty.textContent = 'Leer';
      trashBox.appendChild(empty);
    } else {
      var tUl = document.createElement('ul');
      tUl.className = 'kbs-trash-list';
      trash.forEach(function (entry) {
        var li = document.createElement('li');
        var title = document.createElement('span');
        title.className = 'kbs-trash-title';
        title.textContent =
          (entry.page && (entry.page.title || entry.page.id)) ||
          entry.fileName ||
          'Seite';
        li.appendChild(title);
        if (!opts.readOnly && typeof opts.onRestore === 'function') {
          var rb = document.createElement('button');
          rb.type = 'button';
          rb.className = 'kbs-btn kbs-trash-restore';
          rb.textContent = 'Wiederherstellen';
          rb.addEventListener('click', function () {
            opts.onRestore(entry.fileName);
          });
          li.appendChild(rb);
        }
        tUl.appendChild(li);
      });
      trashBox.appendChild(tUl);
    }
    root.appendChild(trashBox);
  }

  KBS.admin.pages = {
    buildTree: buildTree,
    render: render
  };
})(window.KBS);
