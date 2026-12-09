/**
 * KBS.admin.shell – Layout: Kopfzeile, Status, drei Bereiche.
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('shell.js: kbs.js zuerst laden');
  }

  KBS.admin = KBS.admin || {};

  function mount(root) {
    root.innerHTML = '';
    root.className = '';

    var app = document.createElement('div');
    app.id = 'kbs-app';

    var chrome = document.createElement('div');
    chrome.className = 'kbs-chrome';

    var header = document.createElement('header');
    header.className = 'kbs-header';
    header.innerHTML =
      '<div class="kbs-brand">Bezugsraum</div>' +
      '<div class="kbs-project" id="kbs-project-label"></div>' +
      '<div class="kbs-context" id="kbs-context">' +
      '<span class="kbs-context-title" id="kbs-context-title"></span>' +
      '<span class="kbs-context-status" id="kbs-context-status" hidden></span>' +
      '</div>' +
      '<div class="kbs-header-actions">' +
      '<span class="kbs-dirty" id="kbs-dirty" hidden>● Ungespeichert</span>' +
      '<label class="kbs-auto-export" title="Nach dem Speichern automatisch exportieren">' +
      '<input type="checkbox" id="kbs-auto-export">' +
      '<span>Auto-Export</span></label>' +
      '<span class="kbs-last-export" id="kbs-last-export" hidden></span>' +
      '<button type="button" id="kbs-switch-folder" class="kbs-btn">Ordner wechseln</button>' +
      '<button type="button" id="kbs-toggle-preview" class="kbs-btn">Vorschau aus</button>' +
      '<button type="button" id="kbs-export" class="kbs-btn">Exportieren</button>' +
      '<button type="button" id="kbs-save" class="primary">Speichern</button>' +
      '</div>';

    var status = document.createElement('div');
    status.className = 'kbs-status';
    status.id = 'kbs-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    chrome.appendChild(header);
    chrome.appendChild(status);

    var main = document.createElement('div');
    main.className = 'kbs-main';
    main.id = 'kbs-main';

    var pagesPane = document.createElement('aside');
    pagesPane.className = 'kbs-pane kbs-pages-pane';
    pagesPane.innerHTML =
      '<div class="kbs-pane-head">' +
      '<span>Seiten</span>' +
      '<button type="button" id="kbs-new-page" class="kbs-btn kbs-new-page">+ Neue Seite</button>' +
      '</div>' +
      '<div id="kbs-pages-root"></div>';

    var formPane = document.createElement('section');
    formPane.className = 'kbs-pane kbs-form-pane';
    formPane.innerHTML =
      '<div class="kbs-pane-head" id="kbs-form-title">Formular</div>' +
      '<div class="kbs-form-body" id="kbs-form-root"></div>';

    var previewPane = document.createElement('section');
    previewPane.className = 'kbs-pane kbs-preview-pane';
    previewPane.innerHTML =
      '<div class="kbs-pane-head">' +
      '<span>Vorschau</span>' +
      '<div class="kbs-preview-tools">' +
      '<button type="button" id="kbs-preview-desktop" class="is-active">Desktop</button>' +
      '<button type="button" id="kbs-preview-phone">Handy</button>' +
      '</div></div>' +
      '<div class="kbs-preview-frame-wrap" id="kbs-preview-wrap">' +
      '<div class="kbs-preview-empty" id="kbs-preview-empty">Vorschau wird vorbereitet …</div>' +
      '<iframe id="kbs-preview-frame" title="Seitenvorschau" sandbox="allow-scripts" hidden></iframe>' +
      '</div>' +
      '<div class="kbs-preview-warnings" id="kbs-preview-warnings"></div>';

    main.appendChild(pagesPane);
    main.appendChild(formPane);
    main.appendChild(previewPane);

    app.appendChild(chrome);
    app.appendChild(main);
    root.appendChild(app);

    return {
      app: app,
      chromeEl: chrome,
      statusEl: status,
      dirtyEl: document.getElementById('kbs-dirty'),
      projectEl: document.getElementById('kbs-project-label'),
      contextEl: document.getElementById('kbs-context'),
      contextTitleEl: document.getElementById('kbs-context-title'),
      contextStatusEl: document.getElementById('kbs-context-status'),
      saveBtn: document.getElementById('kbs-save'),
      exportBtn: document.getElementById('kbs-export'),
      autoExportEl: document.getElementById('kbs-auto-export'),
      lastExportEl: document.getElementById('kbs-last-export'),
      switchFolderBtn: document.getElementById('kbs-switch-folder'),
      togglePreviewBtn: document.getElementById('kbs-toggle-preview'),
      pagesRoot: document.getElementById('kbs-pages-root'),
      newPageBtn: document.getElementById('kbs-new-page'),
      formRoot: document.getElementById('kbs-form-root'),
      formTitle: document.getElementById('kbs-form-title'),
      previewWrap: document.getElementById('kbs-preview-wrap'),
      previewFrame: document.getElementById('kbs-preview-frame'),
      previewEmpty: document.getElementById('kbs-preview-empty'),
      previewWarnings: document.getElementById('kbs-preview-warnings'),
      previewDesktopBtn: document.getElementById('kbs-preview-desktop'),
      previewPhoneBtn: document.getElementById('kbs-preview-phone'),
      mainEl: main
    };
  }

  /**
   * Kontext der geöffneten Seite in der festen Kopfzeile.
   * @param {*} ui
   * @param {{ title?: string, status?: string|null, isGlobal?: boolean }} info
   */
  function setContext(ui, info) {
    info = info || {};
    if (!ui || !ui.contextTitleEl) {
      return;
    }
    var title = info.title ? String(info.title) : '';
    ui.contextTitleEl.textContent = title;
    if (!ui.contextStatusEl) {
      return;
    }
    if (info.isGlobal || !info.status) {
      ui.contextStatusEl.hidden = true;
      ui.contextStatusEl.textContent = '';
      ui.contextStatusEl.classList.remove('is-published', 'is-draft');
      return;
    }
    var published = String(info.status) === 'published';
    ui.contextStatusEl.hidden = false;
    ui.contextStatusEl.textContent = published ? 'Veröffentlicht' : 'Entwurf';
    ui.contextStatusEl.classList.toggle('is-published', published);
    ui.contextStatusEl.classList.toggle('is-draft', !published);
  }

  function showGate(root, title, message, actions, detail) {
    root.innerHTML = '';
    document.body.classList.add('kbs-boot');
    var gate = document.createElement('div');
    gate.className = 'kbs-gate';
    var h = document.createElement('h1');
    h.textContent = title;
    var p = document.createElement('p');
    p.textContent = message;
    gate.appendChild(h);
    gate.appendChild(p);
    if (detail) {
      var det = document.createElement('p');
      det.className = 'kbs-gate-detail';
      det.textContent = detail;
      gate.appendChild(det);
    }
    var acts = document.createElement('div');
    acts.className = 'actions';
    (actions || []).forEach(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      if (a.primary) {
        btn.className = 'primary';
      }
      btn.textContent = a.label;
      btn.addEventListener('click', a.onClick);
      acts.appendChild(btn);
    });
    gate.appendChild(acts);
    root.appendChild(gate);
  }

  /**
   * Meldezeile setzen.
   * @param {*} ui
   * @param {string} text
   * @param {string} [kind] ok|warn|err
   * @param {{ label?: string, onClick?: function, groups?: Array<{label:string,open?:boolean,lines?:string[]}> }} [action] Knopf und/oder Detailgruppen
   */
  function setStatus(ui, text, kind, action) {
    ui.statusEl.classList.remove('is-ok', 'is-warn', 'is-err');
    if (kind) {
      ui.statusEl.classList.add('is-' + kind);
    }
    ui.statusEl.textContent = '';
    if (text) {
      var span = document.createElement('span');
      span.className = 'kbs-status-text';
      span.textContent = text;
      ui.statusEl.appendChild(span);
    }
    var opts = action && typeof action === 'object' ? action : null;
    if (opts && opts.groups && opts.groups.length) {
      var wrap = document.createElement('div');
      wrap.className = 'kbs-status-groups';
      opts.groups.forEach(function (g) {
        var det = document.createElement('details');
        if (g.open) {
          det.open = true;
        }
        var sum = document.createElement('summary');
        sum.textContent = g.label || 'Details';
        det.appendChild(sum);
        (g.lines || []).forEach(function (line) {
          var p = document.createElement('div');
          p.className = 'kbs-status-line';
          p.textContent = line;
          det.appendChild(p);
        });
        wrap.appendChild(det);
      });
      ui.statusEl.appendChild(wrap);
    }
    if (opts && opts.label && typeof opts.onClick === 'function') {
      ui.statusEl.appendChild(document.createTextNode(' '));
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kbs-status-action';
      btn.textContent = opts.label;
      btn.addEventListener('click', function () {
        opts.onClick();
      });
      ui.statusEl.appendChild(btn);
    }
  }

  /** Nur den Aktionsknopf in der Meldezeile entfernen (S10: Text behalten). */
  function clearStatusAction(ui) {
    if (!ui || !ui.statusEl) {
      return;
    }
    var btn = ui.statusEl.querySelector('.kbs-status-action');
    if (btn && btn.parentNode) {
      btn.parentNode.removeChild(btn);
    }
  }

  function setDirty(ui, dirty) {
    ui.dirtyEl.hidden = !dirty;
    // N9: während Export Speichern nicht wieder aktivieren
    if (ui.app && ui.app.classList.contains('is-exporting')) {
      return;
    }
    ui.saveBtn.disabled = false;
  }

  var dialogOpen = false;

  /**
   * Dialog mit benannten Knöpfen (SPEC 8a).
   * Es ist immer höchstens ein Dialog offen (N14).
   * @param {string} message
   * @param {Array<{ id: string, label: string, primary?: boolean }>} actions
   * @returns {Promise<string>} id des gewählten Knopfs
   */
  function confirmChoices(message, actions) {
    if (dialogOpen) {
      return Promise.resolve('cancel');
    }
    dialogOpen = true;
    return new Promise(function (resolve) {
      var overlay = document.createElement('div');
      overlay.className = 'kbs-dialog-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      var box = document.createElement('div');
      box.className = 'kbs-dialog';
      var p = document.createElement('p');
      p.textContent = message;
      box.appendChild(p);
      var row = document.createElement('div');
      row.className = 'kbs-dialog-actions';
      (actions || []).forEach(function (a) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = a.label;
        if (a.primary) {
          btn.className = 'primary';
        }
        btn.addEventListener('click', function () {
          if (overlay.parentNode) {
            document.body.removeChild(overlay);
          }
          dialogOpen = false;
          resolve(a.id);
        });
        row.appendChild(btn);
      });
      box.appendChild(row);
      overlay.appendChild(box);
      document.body.appendChild(overlay);
    });
  }

  /**
   * Dialog mit Eingabefeldern (Schritt 3c Anlegen).
   * @param {string} title
   * @param {Array<{ id: string, label: string, type?: 'text'|'select', value?: string, options?: Array<{value,label}>, help?: string }>} fields
   * @param {Array<{ id: string, label: string, primary?: boolean }>} actions
   * @returns {Promise<{ action: string, values: Object.<string,string> }>}
   */
  function promptFields(title, fields, actions) {
    if (dialogOpen) {
      return Promise.resolve({ action: 'cancel', values: {} });
    }
    dialogOpen = true;
    return new Promise(function (resolve) {
      var overlay = document.createElement('div');
      overlay.className = 'kbs-dialog-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      var box = document.createElement('div');
      box.className = 'kbs-dialog kbs-dialog-form';
      var h = document.createElement('h2');
      h.textContent = title || 'Eingabe';
      box.appendChild(h);
      var form = document.createElement('div');
      form.className = 'kbs-dialog-fields';
      var controls = Object.create(null);
      (fields || []).forEach(function (f) {
        var wrap = document.createElement('div');
        wrap.className = 'kbs-dialog-field';
        var lab = document.createElement('label');
        lab.textContent = f.label || f.id;
        var control;
        if (f.type === 'select') {
          control = document.createElement('select');
          (f.options || []).forEach(function (o) {
            var opt = document.createElement('option');
            opt.value = o.value;
            opt.textContent = o.label;
            control.appendChild(opt);
          });
          if (f.value != null) {
            control.value = f.value;
          }
        } else {
          control = document.createElement('input');
          control.type = 'text';
          control.value = f.value != null ? f.value : '';
        }
        control.id = 'kbs-dlg-' + f.id;
        lab.setAttribute('for', control.id);
        wrap.appendChild(lab);
        if (f.help) {
          var help = document.createElement('p');
          help.className = 'help';
          help.textContent = f.help;
          wrap.appendChild(help);
        }
        wrap.appendChild(control);
        form.appendChild(wrap);
        controls[f.id] = control;
      });
      box.appendChild(form);
      // Titel → Slug vorschlagen, solange Slug nicht von Hand geändert wurde
      if (controls.title && controls.slug && KBS.slugs) {
        var slugTouched = false;
        controls.slug.addEventListener('input', function () {
          slugTouched = true;
        });
        controls.title.addEventListener('input', function () {
          if (slugTouched) {
            return;
          }
          controls.slug.value = KBS.slugs.slugifyTitle(controls.title.value || '');
        });
      }
      var err = document.createElement('p');
      err.className = 'kbs-dialog-error';
      err.hidden = true;
      box.appendChild(err);
      var row = document.createElement('div');
      row.className = 'kbs-dialog-actions';
      function finish(actionId) {
        var values = {};
        Object.keys(controls).forEach(function (k) {
          values[k] = controls[k].value;
        });
        if (overlay.parentNode) {
          document.body.removeChild(overlay);
        }
        dialogOpen = false;
        resolve({ action: actionId, values: values });
      }
      (actions || []).forEach(function (a) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = a.label;
        if (a.primary) {
          btn.className = 'primary';
        }
        btn.addEventListener('click', function () {
          if (a.id === 'cancel') {
            finish('cancel');
            return;
          }
          err.hidden = true;
          err.textContent = '';
          if (controls.title && !String(controls.title.value || '').trim()) {
            err.hidden = false;
            err.textContent = 'Titel fehlt noch.';
            controls.title.focus();
            return;
          }
          if (controls.slug && KBS.slugs && typeof KBS.slugs.checkFormat === 'function') {
            var slugVal = String(controls.slug.value || '').trim();
            if (slugVal) {
              var slugMsgs = KBS.slugs.checkFormat(slugVal);
              if (slugMsgs && slugMsgs.length) {
                err.hidden = false;
                err.textContent = slugMsgs[0];
                controls.slug.focus();
                return;
              }
            }
          }
          finish(a.id);
        });
        row.appendChild(btn);
      });
      box.appendChild(row);
      overlay.appendChild(box);
      document.body.appendChild(overlay);
      var first = form.querySelector('input, select');
      if (first && typeof first.focus === 'function') {
        setTimeout(function () {
          first.focus();
        }, 0);
      }
    });
  }

  KBS.admin.shell = {
    mount: mount,
    showGate: showGate,
    setStatus: setStatus,
    setContext: setContext,
    clearStatusAction: clearStatusAction,
    setDirty: setDirty,
    confirmChoices: confirmChoices,
    promptFields: promptFields
  };
})(window.KBS);
