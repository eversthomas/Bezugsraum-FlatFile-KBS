/**
 * KBS.admin.layout – verschiebbare Spaltenbreiten (Seitenliste | Formular | Vorschau).
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('layout.js: kbs.js zuerst laden');
  }

  KBS.admin = KBS.admin || {};

  var DEFAULTS = { sidebar: 240, preview: 380 };
  var MIN = { sidebar: 160, form: 360, preview: 280 };
  var STEP = 16;

  function storageKey() {
    try {
      if (KBS.fs && typeof KBS.fs.idbKeyForPage === 'function') {
        return String(KBS.fs.idbKeyForPage()).replace(/^projectDir/, 'kbs-layout');
      }
      var base = String(location.href).replace(/[^/]*$/, '');
      return 'kbs-layout:' + base;
    } catch (err) {
      return 'kbs-layout';
    }
  }

  function loadWidths() {
    try {
      var raw = localStorage.getItem(storageKey());
      if (!raw) {
        return { sidebar: DEFAULTS.sidebar, preview: DEFAULTS.preview };
      }
      var parsed = JSON.parse(raw);
      return {
        sidebar: clamp(Number(parsed.sidebar) || DEFAULTS.sidebar, MIN.sidebar, 480),
        preview: clamp(Number(parsed.preview) || DEFAULTS.preview, MIN.preview, 900)
      };
    } catch (err) {
      return { sidebar: DEFAULTS.sidebar, preview: DEFAULTS.preview };
    }
  }

  function saveWidths(widths) {
    try {
      localStorage.setItem(
        storageKey(),
        JSON.stringify({
          sidebar: widths.sidebar,
          preview: widths.preview
        })
      );
    } catch (err) {
      /* ignore quota / private mode */
    }
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function apply(ui, widths) {
    if (!ui || !ui.mainEl) {
      return;
    }
    var previewHidden = ui.mainEl.classList.contains('preview-hidden');
    ui.mainEl.style.setProperty('--sidebar', widths.sidebar + 'px');
    ui.mainEl.style.setProperty('--preview', widths.preview + 'px');
    if (previewHidden) {
      ui.mainEl.style.gridTemplateColumns =
        widths.sidebar + 'px 6px minmax(' + MIN.form + 'px, 1fr)';
    } else {
      ui.mainEl.style.gridTemplateColumns =
        widths.sidebar +
        'px 6px minmax(' +
        MIN.form +
        'px, 1fr) 6px ' +
        widths.preview +
        'px';
    }
  }

  function makeSeparator(which, widths, ui) {
    var sep = document.createElement('div');
    sep.className = 'kbs-col-sep';
    sep.setAttribute('role', 'separator');
    sep.setAttribute('aria-orientation', 'vertical');
    sep.setAttribute('tabindex', '0');
    sep.setAttribute(
      'aria-label',
      which === 'sidebar'
        ? 'Breite der Seitenliste anpassen'
        : 'Breite der Vorschau anpassen'
    );
    sep.dataset.sep = which;

    function nudge(delta) {
      if (which === 'sidebar') {
        widths.sidebar = clamp(widths.sidebar + delta, MIN.sidebar, 480);
      } else {
        widths.preview = clamp(widths.preview - delta, MIN.preview, 900);
      }
      apply(ui, widths);
      saveWidths(widths);
    }

    sep.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        nudge(which === 'sidebar' ? -STEP : STEP);
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        nudge(which === 'sidebar' ? STEP : -STEP);
      } else if (ev.key === 'Home') {
        ev.preventDefault();
        if (which === 'sidebar') {
          widths.sidebar = DEFAULTS.sidebar;
        } else {
          widths.preview = DEFAULTS.preview;
        }
        apply(ui, widths);
        saveWidths(widths);
      }
    });

    sep.addEventListener('dblclick', function () {
      if (which === 'sidebar') {
        widths.sidebar = DEFAULTS.sidebar;
      } else {
        widths.preview = DEFAULTS.preview;
      }
      apply(ui, widths);
      saveWidths(widths);
    });

    var dragging = false;
    var startX = 0;
    var startVal = 0;

    function onMove(ev) {
      if (!dragging) {
        return;
      }
      var dx = ev.clientX - startX;
      if (which === 'sidebar') {
        widths.sidebar = clamp(startVal + dx, MIN.sidebar, 480);
      } else {
        widths.preview = clamp(startVal - dx, MIN.preview, 900);
      }
      apply(ui, widths);
    }

    function onUp() {
      if (!dragging) {
        return;
      }
      dragging = false;
      document.body.classList.remove('kbs-col-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      saveWidths(widths);
    }

    sep.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) {
        return;
      }
      dragging = true;
      startX = ev.clientX;
      startVal = which === 'sidebar' ? widths.sidebar : widths.preview;
      document.body.classList.add('kbs-col-resizing');
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      ev.preventDefault();
    });

    return sep;
  }

  /**
   * @param {*} ui Shell-UI
   * @returns {{ refresh: function, reset: function }}
   */
  function init(ui) {
    if (!ui || !ui.mainEl) {
      return { refresh: function () {}, reset: function () {} };
    }
    var widths = loadWidths();
    var pagesPane = ui.mainEl.querySelector('.kbs-pages-pane');
    var formPane = ui.mainEl.querySelector('.kbs-form-pane');
    var previewPane = ui.mainEl.querySelector('.kbs-preview-pane');
    if (!pagesPane || !formPane || !previewPane) {
      return { refresh: function () {}, reset: function () {} };
    }

    ui.mainEl.classList.add('kbs-main-resizable');
    var sepSidebar = makeSeparator('sidebar', widths, ui);
    var sepPreview = makeSeparator('preview', widths, ui);
    ui.mainEl.insertBefore(sepSidebar, formPane);
    ui.mainEl.insertBefore(sepPreview, previewPane);

    function refresh() {
      apply(ui, widths);
      sepPreview.hidden = ui.mainEl.classList.contains('preview-hidden');
    }

    function reset() {
      widths.sidebar = DEFAULTS.sidebar;
      widths.preview = DEFAULTS.preview;
      apply(ui, widths);
      saveWidths(widths);
    }

    refresh();
    return { refresh: refresh, reset: reset };
  }

  KBS.admin.layout = {
    init: init,
    defaults: DEFAULTS,
    min: MIN
  };
})(window.KBS);
