(function () {
  'use strict';
  var doc = document;
  function qa(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  var COLOR = /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s,.%]+\)|hsla?\([\d\s,.%a-z]+\))$/i;

  /* Kategorie-Farben aus den Inhalten */
  qa('[data-farbe]').forEach(function (el) {
    var c = (el.getAttribute('data-farbe') || '').trim();
    if (!el.classList.contains('kbs-chip') && COLOR.test(c)) { el.style.background = c; }
  });
  qa('[data-textfarbe]').forEach(function (el) {
    var c = (el.getAttribute('data-textfarbe') || '').trim();
    if (COLOR.test(c)) { el.style.color = c; }
  });
  var square = doc.querySelector('[data-kbs-katsquare]');
  if (square) {
    var sc = (square.getAttribute('data-farbe') || '').trim();
    if (COLOR.test(sc)) { qa('.kbs-katbox').forEach(function (el) { el.style.background = sc; }); }
  }

  /* Kategorien-Dropdown und Mobilmenü */
  var catMenu = doc.querySelector('.kbs-catmenu');
  var overlay = doc.querySelector('.kbs-overlay');
  qa('.kbs-catmenu-toggle').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (catMenu) { a.setAttribute('aria-expanded', String(catMenu.classList.toggle('is-open'))); }
    });
  });
  qa('.kbs-menu-toggle').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (overlay) {
        var open = overlay.classList.toggle('is-open');
        qa('.kbs-menu-toggle').forEach(function (t) { t.setAttribute('aria-expanded', String(open)); });
      }
    });
  });
  doc.addEventListener('click', function (e) {
    if (catMenu && !e.target.closest('.kbs-catmenu') && !e.target.closest('.kbs-catmenu-toggle')) {
      catMenu.classList.remove('is-open');
    }
  });
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (catMenu) { catMenu.classList.remove('is-open'); }
      if (overlay) { overlay.classList.remove('is-open'); }
    }
  });

  /* Aktive Kategorie-Chip hervorheben */
  function norm(p) { return p.replace(/index\.html$/, '').replace(/\/+$/, ''); }
  qa('.kbs-chip').forEach(function (a) {
    try {
      if (norm(new URL(a.href, location.href).pathname) === norm(location.pathname)) {
        var c = a.getAttribute('data-farbe');
        if (c && COLOR.test(c)) {
          a.style.background = c; a.style.borderColor = c; a.style.color = '#fff';
        }
      }
    } catch (err) { /* ignorieren */ }
  });

  /* „Mehr laden“ */
  qa('[data-kbs-more]').forEach(function (box) {
    var n = parseInt(box.getAttribute('data-kbs-more'), 10) || 4;
    var items = Array.prototype.slice.call(box.children);
    var wrap = doc.querySelector('[data-kbs-more-wrap]');
    if (items.length <= n) { if (wrap) { wrap.style.display = 'none'; } return; }
    items.slice(n).forEach(function (el) { el.style.display = 'none'; });
    var btn = wrap && wrap.querySelector('[data-kbs-more-btn]');
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        items.forEach(function (el) { el.style.display = ''; });
        wrap.style.display = 'none';
      });
    }
  });

  /* Anzahl der Beiträge in einer Kategorie */
  qa('[data-kbs-count]').forEach(function (el) {
    var list = doc.querySelector('[data-kbs-list]');
    if (list) { el.textContent = list.children.length + ' Beiträge'; }
  });

  /* Teilen: Adresse der aktuellen Seite */
  var url = location.href.split('#')[0];
  var title = doc.title;
  var copied = doc.querySelector('.kbs-copied');
  var timer;
  qa('[data-kbs-share]').forEach(function (a) {
    var kind = a.getAttribute('data-kbs-share');
    if (kind === 'x') {
      a.href = 'https://x.com/intent/post?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(title);
      a.target = '_blank'; a.rel = 'noopener';
    } else if (kind === 'mail') {
      a.href = 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(url);
    } else if (kind === 'copy') {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (navigator.clipboard) { navigator.clipboard.writeText(url).catch(function () {}); }
        if (copied) {
          copied.style.opacity = '1';
          clearTimeout(timer);
          timer = setTimeout(function () { copied.style.opacity = '0'; }, 1800);
        }
      });
    }
  });
})();
