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
    var byParent = Object.create(null);
    (pages || []).forEach(function (p) {
      var key = p.parent == null ? '' : String(p.parent);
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
    function walk(parentKey, depth) {
      var list = byParent[parentKey] || [];
      list.forEach(function (p) {
        out.push({ page: p, depth: depth });
        walk(String(p.id), depth + 1);
      });
    }
    walk('', 0);
    return out;
  }

  /**
   * @param {HTMLElement} root
   * @param {{ pages: object[], selected: string, hintIds: Object, onSelect: Function }} opts
   * selected: 'global' oder Seiten-id
   */
  function render(root, opts) {
    opts = opts || {};
    root.innerHTML = '';
    var ul = document.createElement('ul');
    ul.className = 'kbs-pages';

    function addItem(id, title, meta, depth, isActive) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      if (depth) {
        btn.className = 'depth-' + Math.min(depth, 2);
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
      li.appendChild(btn);
      ul.appendChild(li);
    }

    addItem(
      'global',
      'Globale Inhalte',
      'Footer und gemeinsame Angaben',
      0,
      opts.selected === 'global'
    );

    buildTree(opts.pages).forEach(function (row) {
      var p = row.page;
      var meta = p.status === 'draft' ? 'Entwurf' : 'Veröffentlicht';
      addItem(p.id, p.title || p.id, meta, row.depth, opts.selected === p.id);
    });

    root.appendChild(ul);
  }

  KBS.admin.pages = {
    buildTree: buildTree,
    render: render
  };
})(window.KBS);
