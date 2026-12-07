/**
 * KBS.admin.app – Start, Orchestrierung (SPEC 8a).
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  var state = {
    site: null,
    pages: [],
    global: null,
    schemas: Object.create(null),
    globalSchema: null,
    selected: null,
    dirty: false,
    readOnly: false,
    formApi: null,
    hintIds: Object.create(null),
    previewTimer: null,
    ui: null
  };

  function isChromeOrEdge() {
    var ua = navigator.userAgent || '';
    var isChromium = !!window.chrome;
    var isEdge = /Edg\//.test(ua);
    var isChrome = /Chrome\//.test(ua) && !/OPR\//.test(ua) && !/Edg\//.test(ua);
    return isChromium && (isChrome || isEdge);
  }

  function setDirty(flag) {
    state.dirty = !!flag;
    KBS.admin.shell.setDirty(state.ui, state.dirty);
  }

  function refreshPagesList() {
    KBS.admin.pages.render(state.ui.pagesRoot, {
      pages: state.pages,
      selected: state.selected,
      hintIds: state.hintIds,
      onSelect: function (id) {
        selectItem(id);
      }
    });
  }

  function schedulePreview(immediate) {
    if (!KBS.admin.preview || typeof KBS.admin.preview.update !== 'function') {
      if (state.ui.previewEmpty) {
        state.ui.previewEmpty.hidden = false;
        state.ui.previewEmpty.textContent =
          'Vorschau folgt, sobald preview.js geladen ist.';
      }
      return;
    }
    if (state.previewTimer) {
      clearTimeout(state.previewTimer);
      state.previewTimer = null;
    }
    var delay = immediate ? 0 : 300;
    state.previewTimer = setTimeout(function () {
      state.previewTimer = null;
      updatePreview();
    }, delay);
  }

  async function updatePreview() {
    if (!state.formApi || !KBS.admin.preview) {
      return;
    }
    try {
      var data = state.formApi.read();
      await KBS.admin.preview.update({
        mode: state.selected === 'global' ? 'global' : 'page',
        data: data,
        pages: state.pages,
        global: state.selected === 'global' ? data : state.global,
        site: state.site,
        schemas: state.schemas,
        ui: state.ui
      });
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Vorschau fehlgeschlagen: ' + (err && err.message ? err.message : err),
        'err'
      );
    }
  }

  async function openForm(selection) {
    var root = state.ui.formRoot;
    var uploadImage = KBS.admin.media && KBS.admin.media.upload
      ? function (file, field) {
          return KBS.admin.media.upload(file, field);
        }
      : null;
    var resolveMediaUrl = KBS.admin.media && KBS.admin.media.resolveUrl
      ? function (src) {
          return KBS.admin.media.resolveUrl(src);
        }
      : null;

    if (selection === 'global') {
      state.ui.formTitle.textContent = 'Globale Inhalte';
      state.formApi = KBS.admin.form.render(root, {
        mode: 'global',
        schema: state.globalSchema,
        data: state.global,
        readOnly: state.readOnly,
        uploadImage: uploadImage,
        resolveMediaUrl: resolveMediaUrl,
        onChange: function (detail) {
          setDirty(true);
          schedulePreview(detail && detail.immediatePreview);
        }
      });
    } else {
      var page = state.pages.filter(function (p) { return p.id === selection; })[0];
      if (!page) {
        throw new Error('Seite nicht gefunden: ' + selection);
      }
      var schema = state.schemas[page.type];
      if (!schema) {
        schema = await KBS.schema.load(page.type);
        state.schemas[page.type] = schema;
      }
      state.ui.formTitle.textContent = page.title || page.id;
      state.formApi = KBS.admin.form.render(root, {
        mode: 'page',
        schema: schema,
        data: page,
        readOnly: state.readOnly,
        uploadImage: uploadImage,
        resolveMediaUrl: resolveMediaUrl,
        onChange: function (detail) {
          setDirty(true);
          schedulePreview(detail && detail.immediatePreview);
        }
      });
    }
    setDirty(false);
    schedulePreview(true);
  }

  async function selectItem(id) {
    if (id === state.selected && state.formApi) {
      return;
    }
    if (state.dirty) {
      var choice = window.confirm(
        'Es gibt ungespeicherte Änderungen.\n\nOK = Speichern und wechseln\nAbbrechen = auf der Seite bleiben\n\n(Zum Verwerfen: zuerst Abbrechen, dann Speichern rückgängig machen – oder Seite neu laden.)'
      );
      // confirm nur OK/Abbrechen – für Verwerfen separater Dialog
      if (!choice) {
        // Zweite Nachfrage: verwerfen?
        var discard = window.confirm('Änderungen verwerfen und wechseln?');
        if (!discard) {
          refreshPagesList();
          return;
        }
        setDirty(false);
      } else {
        var saved = await saveCurrent();
        if (!saved) {
          refreshPagesList();
          return;
        }
      }
    }
    state.selected = id;
    refreshPagesList();
    await openForm(id);
  }

  async function saveCurrent() {
    if (!state.formApi) {
      return false;
    }
    if (state.readOnly) {
      KBS.admin.shell.setStatus(state.ui, 'Nur Lesen: Speichern ist deaktiviert.', 'warn');
      return false;
    }

    state.formApi.revealAll();
    var data = state.formApi.read();

    try {
      var result;
      if (state.selected === 'global') {
        result = await KBS.content.saveGlobal(data, state.globalSchema);
        state.global = data;
      } else {
        var schema = state.schemas[data.type];
        result = await KBS.content.savePage(data, schema);
        state.pages = state.pages.map(function (p) {
          return p.id === data.id ? data : p;
        });
      }

      state.formApi.showSummary(result.errors);
      if (result.errors && result.errors.length) {
        state.hintIds[state.selected] = true;
        KBS.admin.shell.setStatus(
          state.ui,
          'Gespeichert mit Hinweisen (' + result.errors.length + ').',
          'warn'
        );
      } else {
        delete state.hintIds[state.selected];
        KBS.admin.shell.setStatus(state.ui, 'Gespeichert.', 'ok');
      }
      setDirty(false);
      refreshPagesList();
      schedulePreview(true);
      return true;
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Speichern fehlgeschlagen: ' + (err && err.message ? err.message : err),
        'err'
      );
      return false;
    }
  }

  async function loadProjectData() {
    state.site = await KBS.content.loadSite();
    state.globalSchema = await KBS.schema.loadGlobal();
    state.global = await KBS.content.loadGlobal();
    state.pages = await KBS.content.listPages();
    state.schemas = Object.create(null);
    for (var i = 0; i < state.pages.length; i++) {
      var t = state.pages[i].type;
      if (!state.schemas[t]) {
        state.schemas[t] = await KBS.schema.load(t);
      }
    }
  }

  async function runExport() {
    if (state.readOnly) {
      KBS.admin.shell.setStatus(state.ui, 'Nur Lesen: Export ist deaktiviert.', 'warn');
      return;
    }
    if (state.dirty) {
      var saveFirst = window.confirm(
        'Es gibt ungespeicherte Änderungen.\n\nOK = zuerst speichern und dann exportieren\nAbbrechen = Export abbrechen'
      );
      if (!saveFirst) {
        return;
      }
      var saved = await saveCurrent();
      if (!saved) {
        return;
      }
    }

    state.ui.exportBtn.disabled = true;
    state.ui.saveBtn.disabled = true;
    KBS.admin.shell.setStatus(state.ui, 'Export läuft …', 'warn');

    try {
      var result = await KBS.export.run({
        onProgress: function (info) {
          var msg = info.message || 'Export läuft …';
          if (info.ratio != null) {
            msg += ' (' + Math.round(info.ratio * 100) + ' %)';
          }
          KBS.admin.shell.setStatus(state.ui, msg, 'warn');
        }
      });

      if (!result.ok) {
        var lines = (result.errors || []).map(function (e) {
          var field = e.path ? ' · ' + e.path : '';
          return e.where + field + ': ' + e.message;
        });
        KBS.admin.shell.setStatus(
          state.ui,
          'Export abgebrochen – ' + lines.length + ' Fehler. ' + lines.slice(0, 3).join(' | '),
          'err'
        );
        return;
      }

      var summary =
        'Export fertig: ' +
        (result.pages || []).length + ' Seiten, ' +
        (result.files || []).length + ' Einträge in dist/.';
      if (result.skippedDrafts && result.skippedDrafts.length) {
        summary += ' Entwürfe übersprungen: ' + result.skippedDrafts.join(', ') + '.';
      }
      if (result.warnings && result.warnings.length) {
        summary += ' ' + result.warnings.length + ' Warnung(en).';
        KBS.admin.shell.setStatus(state.ui, summary, 'warn');
      } else {
        KBS.admin.shell.setStatus(state.ui, summary, 'ok');
      }
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Export fehlgeschlagen: ' + (err && err.message ? err.message : err),
        'err'
      );
    } finally {
      state.ui.exportBtn.disabled = false;
      state.ui.saveBtn.disabled = false;
    }
  }

  async function enterApp(root) {
    document.body.classList.remove('kbs-boot');
    state.ui = KBS.admin.shell.mount(root);
    state.ui.projectEl.textContent = state.site.name || 'Projekt';
    state.ui.app.classList.add('is-ready');

    state.ui.saveBtn.addEventListener('click', function () {
      saveCurrent();
    });

    state.ui.exportBtn.addEventListener('click', function () {
      runExport();
    });

    document.addEventListener('keydown', function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && String(ev.key).toLowerCase() === 's') {
        ev.preventDefault();
        saveCurrent();
      }
    });

    window.addEventListener('beforeunload', function (ev) {
      if (state.dirty) {
        ev.preventDefault();
        ev.returnValue = '';
      }
    });

    state.ui.togglePreviewBtn.addEventListener('click', function () {
      var hidden = state.ui.mainEl.classList.toggle('preview-hidden');
      state.ui.togglePreviewBtn.textContent = hidden ? 'Vorschau ein' : 'Vorschau aus';
    });

    state.ui.previewDesktopBtn.addEventListener('click', function () {
      state.ui.previewWrap.classList.remove('is-phone');
      state.ui.previewDesktopBtn.classList.add('is-active');
      state.ui.previewPhoneBtn.classList.remove('is-active');
    });
    state.ui.previewPhoneBtn.addEventListener('click', function () {
      state.ui.previewWrap.classList.add('is-phone');
      state.ui.previewPhoneBtn.classList.add('is-active');
      state.ui.previewDesktopBtn.classList.remove('is-active');
    });

    if (state.readOnly) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Projekt nur lesend geöffnet (specVersion weicht ab).',
        'warn'
      );
    } else {
      KBS.admin.shell.setStatus(state.ui, 'Projekt geladen.', 'ok');
    }

    var first = state.pages[0] ? state.pages[0].id : 'global';
    state.selected = first;
    refreshPagesList();
    await openForm(first);
  }

  async function afterFolderReady(root) {
    try {
      await loadProjectData();
    } catch (err) {
      KBS.admin.shell.showGate(
        root,
        'Projekt konnte nicht gelesen werden',
        err && err.message ? err.message : String(err),
        [{ label: 'Erneut Ordner wählen', primary: true, onClick: function () { startPick(root); } }]
      );
      return;
    }

    var projectSpec = state.site.specVersion;
    if (projectSpec !== KBS.specVersion) {
      state.readOnly = true;
      KBS.admin.shell.showGate(
        root,
        'Andere Datenformat-Version',
        'Dieses Projekt hat specVersion ' + projectSpec +
          ', der Core erwartet ' + KBS.specVersion +
          '. Migrationen folgen später. Sie können das Projekt vorerst nur lesen.',
        [{
          label: 'Nur lesen öffnen',
          primary: true,
          onClick: function () { enterApp(root); }
        }]
      );
      return;
    }

    await enterApp(root);
  }

  async function startPick(root) {
    try {
      await KBS.fs.pickProject();
      await afterFolderReady(root);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        KBS.admin.shell.showGate(
          root,
          'Projektordner wählen',
          'Ohne Projektordner kann das Backend nicht starten.',
          [{ label: 'Ordner wählen', primary: true, onClick: function () { startPick(root); } }]
        );
        return;
      }
      KBS.admin.shell.showGate(
        root,
        'Ordnerwahl fehlgeschlagen',
        err && err.message ? err.message : String(err),
        [{ label: 'Erneut versuchen', primary: true, onClick: function () { startPick(root); } }]
      );
    }
  }

  async function boot() {
    var root = document.getElementById('kbs-root');
    if (!root) {
      throw new Error('#kbs-root fehlt in admin.html');
    }

    if (!isChromeOrEdge() || !KBS.fs.isSupported()) {
      KBS.admin.shell.showGate(
        root,
        'Browser nicht unterstützt',
        'Bitte öffnen Sie das Backend in Chrome oder Edge per Doppelklick (file://). Die File System Access API wird benötigt.',
        []
      );
      return;
    }

    var restored;
    try {
      restored = await KBS.fs.restoreProject();
    } catch (err) {
      restored = { handle: null, permission: 'none' };
    }

    if (!restored.handle) {
      KBS.admin.shell.showGate(
        root,
        'Projektordner wählen',
        'Wählen Sie den Ordner mit config/, content/, schemas/ und templates/ (z. B. „beispiel“).',
        [{ label: 'Ordner wählen', primary: true, onClick: function () { startPick(root); } }]
      );
      return;
    }

    if (restored.permission !== 'granted') {
      KBS.admin.shell.showGate(
        root,
        'Zugriff erlauben',
        'Bitte erlauben Sie den Zugriff auf den gespeicherten Projektordner.',
        [{
          label: 'Zugriff erlauben',
          primary: true,
          onClick: async function () {
            try {
              var perm = await KBS.fs.requestPermission();
              if (perm !== 'granted') {
                throw new Error('Zugriff wurde nicht gewährt.');
              }
              await afterFolderReady(root);
            } catch (err) {
              KBS.admin.shell.showGate(
                root,
                'Kein Zugriff',
                err && err.message ? err.message : String(err),
                [
                  { label: 'Erneut versuchen', primary: true, onClick: function () { boot(); } },
                  { label: 'Anderen Ordner wählen', onClick: function () { startPick(root); } }
                ]
              );
            }
          }
        }]
      );
      return;
    }

    await afterFolderReady(root);
  }

  KBS.admin.app = {
    boot: boot,
    _state: state
  };
})(window.KBS);
