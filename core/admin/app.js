/**
 * KBS.admin.app – Start, Orchestrierung (SPEC 8a).
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  var state = {
    site: null,
    pages: [],
    trash: [],
    global: null,
    schemas: Object.create(null),
    globalSchema: null,
    selected: null,
    dirty: false,
    readOnly: false,
    pruefstand: false,
    formApi: null,
    hintIds: Object.create(null),
    previewTimer: null,
    previewGen: 0,
    ui: null,
    diskSnapshots: Object.create(null),
    diskMtimes: Object.create(null),
    reservedExtra: [],
    uploading: 0,
    exporting: false,
    autoExport: false,
    autoExportTimer: null,
    lastExportAt: null,
    layoutApi: null,
    bootRoot: null,
    listenersBound: false,
    pageActionBusy: false,
    restoreChain: Promise.resolve()
  };

  var AUTO_EXPORT_MS = 1500;

  function prefsKey(suffix) {
    try {
      if (KBS.fs && typeof KBS.fs.idbKeyForPage === 'function') {
        return String(KBS.fs.idbKeyForPage()).replace(/^projectDir/, 'kbs-' + suffix);
      }
      return 'kbs-' + suffix + ':' + String(location.href).replace(/[^/]*$/, '');
    } catch (err) {
      return 'kbs-' + suffix;
    }
  }

  function loadAutoExportPref() {
    try {
      return localStorage.getItem(prefsKey('auto-export')) === '1';
    } catch (err) {
      return false;
    }
  }

  function saveAutoExportPref(on) {
    try {
      localStorage.setItem(prefsKey('auto-export'), on ? '1' : '0');
    } catch (err) {
      /* ignore */
    }
  }

  function loadLastExportAt() {
    try {
      var raw = localStorage.getItem(prefsKey('last-export'));
      return raw ? new Date(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function saveLastExportAt(date) {
    try {
      localStorage.setItem(prefsKey('last-export'), date.toISOString());
    } catch (err) {
      /* ignore */
    }
  }

  function updateLastExportLabel() {
    if (!state.ui || !state.ui.lastExportEl) {
      return;
    }
    if (!state.lastExportAt) {
      state.ui.lastExportEl.hidden = true;
      state.ui.lastExportEl.textContent = '';
      return;
    }
    var t;
    try {
      t = state.lastExportAt.toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (err) {
      t = state.lastExportAt.toISOString().slice(11, 16);
    }
    state.ui.lastExportEl.textContent = 'zuletzt exportiert: ' + t;
    state.ui.lastExportEl.hidden = false;
  }

  function pageKey(page) {
    return (page && (page._sourceId || page.id)) || null;
  }

  function findPage(selection) {
    return state.pages.filter(function (p) {
      return pageKey(p) === selection || p.id === selection;
    })[0] || null;
  }

  function snapshotOf(obj) {
    return JSON.stringify(obj);
  }

  async function recomputeHintIds() {
    state.hintIds = Object.create(null);
    if (state.globalSchema) {
      var g = KBS.content.validateGlobal(state.global, state.globalSchema);
      if (g.errors && g.errors.length) {
        state.hintIds.global = true;
      }
    }
    for (var i = 0; i < state.pages.length; i++) {
      var p = state.pages[i];
      var schema = state.schemas[p.type];
      if (!schema) {
        continue;
      }
      var r = KBS.content.validatePage(p, schema, {
        pages: state.pages,
        reservedExtra: state.reservedExtra
      });
      if (
        (r.errors && r.errors.length) ||
        p._idMismatch ||
        p._damaged ||
        p._schemaMissing
      ) {
        state.hintIds[pageKey(p)] = true;
      }
    }
  }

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
      trash: state.trash || [],
      readOnly: state.readOnly,
      onSelect: function (id) {
        selectItem(id);
      },
      onRestore: function (fileName) {
        restoreTrashEntry(fileName);
      },
      onMove: function (id, direction) {
        movePageInList(id, direction);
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
    var myGen = ++state.previewGen;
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
      // S14: Meldungen veralteter Läufe verwerfen
      if (myGen !== state.previewGen) {
        return;
      }
      KBS.admin.shell.setStatus(
        state.ui,
        'Vorschau fehlgeschlagen: ' + (err && err.message ? err.message : err),
        'err'
      );
    }
  }

  async function openForm(selection) {
    // S11: Rückgängig der vorherigen Seite entwerten
    if (KBS.admin.shell.clearStatusAction) {
      KBS.admin.shell.clearStatusAction(state.ui);
    }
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
    var itemPage = selection === 'global' ? null : findPage(selection);
    var itemDamaged =
      selection === 'global'
        ? !!(state.global && state.global._damaged)
        : !!(itemPage && (itemPage._damaged || itemPage._schemaMissing));

    var formOptsBase = {
      readOnly: state.readOnly || itemDamaged,
      pages: state.pages,
      reservedExtra: state.reservedExtra,
      uploadImage: uploadImage,
      resolveMediaUrl: resolveMediaUrl,
      onUploadStart: function () {
        state.uploading += 1;
      },
      onUploadEnd: function () {
        state.uploading = Math.max(0, state.uploading - 1);
      },
      announce: function (text, kind, action) {
        KBS.admin.shell.setStatus(state.ui, text || '', kind, action);
      },
      clearStatusAction: function () {
        if (KBS.admin.shell.clearStatusAction) {
          KBS.admin.shell.clearStatusAction(state.ui);
        }
      },
      onChange: function (detail) {
        setDirty(true);
        schedulePreview(detail && detail.immediatePreview);
        if (
          selection !== 'global' &&
          KBS.admin.shell.setContext &&
          state.formApi &&
          typeof state.formApi.getValues === 'function'
        ) {
          try {
            var live = state.formApi.getValues();
            KBS.admin.shell.setContext(state.ui, {
              title: (live && live.title) || selection,
              status: (live && live.status) || 'draft'
            });
          } catch (errCtx) {
            /* Kontext optional */
          }
        }
      },
      onDuplicate: selection === 'global' || state.readOnly || itemDamaged
        ? null
        : function () {
            duplicateCurrentPage();
          },
      onDelete: selection === 'global' || state.readOnly || itemDamaged
        ? null
        : function () {
            deleteCurrentPage();
          },
      deleteDisabled: false,
      deleteDisabledReason: '',
      duplicateDisabled: false,
      duplicateDisabledReason: '',
      allowedParents:
        selection === 'global' || !itemPage
          ? []
          : KBS.pages && KBS.pages.allowedParents
            ? KBS.pages.allowedParents(pageKey(itemPage), state.pages)
            : []
    };
    if (selection !== 'global' && itemPage && KBS.pages && KBS.pages.canDelete) {
      var delCheck = KBS.pages.canDelete(itemPage, state.pages);
      if (!delCheck.ok) {
        formOptsBase.deleteDisabled = true;
        formOptsBase.deleteDisabledReason = delCheck.reason;
      }
    }

    if (selection === 'global') {
      state.ui.formTitle.textContent = 'Inhalt';
      if (KBS.admin.shell.setContext) {
        KBS.admin.shell.setContext(state.ui, {
          title: 'Globale Inhalte',
          isGlobal: true
        });
      }
      state.formApi = KBS.admin.form.render(
        root,
        Object.assign({ mode: 'global', schema: state.globalSchema, data: state.global }, formOptsBase)
      );
    } else {
      var page = findPage(selection);
      if (!page) {
        throw new Error('Seite nicht gefunden: ' + selection);
      }
      // Frisch von der Platte, wenn keine ungespeicherten Änderungen (SPEC 8a)
      if (!state.dirty && !page._damaged) {
        try {
          var freshOpen = await KBS.content.loadPage(pageKey(page) || selection);
          var idxOpen = -1;
          for (var oi = 0; oi < state.pages.length; oi++) {
            if (pageKey(state.pages[oi]) === pageKey(page)) {
              idxOpen = oi;
              break;
            }
          }
          if (idxOpen >= 0) {
            var keepFlags = {
              _schemaMissing: page._schemaMissing,
              _damageReason: page._damageReason
            };
            Object.keys(freshOpen).forEach(function (k) {
              page[k] = freshOpen[k];
            });
            Object.keys(page).forEach(function (k) {
              if (
                k.charAt(0) !== '_' &&
                !Object.prototype.hasOwnProperty.call(freshOpen, k)
              ) {
                delete page[k];
              }
            });
            if (keepFlags._schemaMissing) {
              page._schemaMissing = true;
              page._damageReason = keepFlags._damageReason;
            }
            state.pages[idxOpen] = page;
            state.diskMtimes[pageKey(page)] = freshOpen._loadedMtime;
          }
        } catch (freshErr) {
          /* Liste behalten */
        }
      }
      var schema = state.schemas[page.type];
      if (!schema && page.type && !page._schemaMissing) {
        try {
          schema = await KBS.schema.load(page.type);
          state.schemas[page.type] = schema;
        } catch (errLoad) {
          page._schemaMissing = true;
          page._damageReason =
            'Schema „' + page.type + '“ fehlt. Die Seite ist nur lesend.';
          formOptsBase.readOnly = true;
          itemDamaged = true;
        }
      }
      if (schema && schema.creatable === false) {
        formOptsBase.duplicateDisabled = true;
        formOptsBase.duplicateDisabledReason =
          'Seiten vom Typ „' +
          (schema.label || page.type) +
          '“ können nicht dupliziert werden.';
      }
      if (!schema) {
        schema = { type: page.type || 'unknown', template: '', groups: [] };
      }
      state.ui.formTitle.textContent = 'Inhalt';
      if (KBS.admin.shell.setContext) {
        KBS.admin.shell.setContext(state.ui, {
          title: page.title || page.id || page._sourceId,
          status: page.status || 'draft'
        });
      }
      state.formApi = KBS.admin.form.render(
        root,
        Object.assign({ mode: 'page', schema: schema, data: page }, formOptsBase)
      );
    }
    setDirty(false);
    if (itemDamaged) {
      var reason =
        (selection === 'global'
          ? state.global && state.global._damageReason
          : findPage(selection) && findPage(selection)._damageReason) ||
        'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.';
      KBS.admin.shell.setStatus(state.ui, reason, 'warn');
      if (state.formApi && state.formApi.showSummary) {
        state.formApi.showSummary([{ message: reason }]);
      }
      // SPEC 6.1b: Speichern gesperrt, keine Erfolgsmeldung möglich
      if (state.ui && state.ui.saveBtn) {
        state.ui.saveBtn.disabled = true;
      }
    } else if (state.formApi && state.formApi.revealAll) {
      var openedErrors = state.formApi.revealAll();
      if (openedErrors && openedErrors.length) {
        state.hintIds[selection] = true;
        state.formApi.showSummary(openedErrors);
      }
    }
    schedulePreview(true);
  }

  /**
   * Dirty-Dialog vor Anlegen/Duplizieren/Löschen/Wiederherstellen (SPEC 8a 3c).
   * @returns {Promise<boolean>} false = Abbruch
   */
  async function resolveDirtyBeforeAction() {
    if (state.exporting) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Während des Exports ist diese Aktion gesperrt.',
        'warn'
      );
      return false;
    }
    if (state.uploading > 0) {
      window.alert(
        'Ein Bild-Upload läuft noch. Bitte warten Sie, bis er fertig ist.'
      );
      return false;
    }
    if (!state.dirty) {
      return true;
    }
    var choice = await KBS.admin.shell.confirmChoices(
      'Es gibt ungespeicherte Änderungen.',
      [
        { id: 'save', label: 'Speichern', primary: true },
        { id: 'discard', label: 'Verwerfen' },
        { id: 'cancel', label: 'Abbrechen' }
      ]
    );
    if (choice === 'cancel') {
      return false;
    }
    if (choice === 'discard') {
      setDirty(false);
      // S1: Formular auf den gespeicherten Stand zurücksetzen
      if (state.selected) {
        await openForm(state.selected);
      }
      return true;
    }
    return await saveCurrent();
  }

  async function selectItem(id) {
    if (id === state.selected && state.formApi) {
      return;
    }
    if (!(await resolveDirtyBeforeAction())) {
      refreshPagesList();
      return;
    }
    state.selected = id;
    refreshPagesList();
    await openForm(id);
  }

  async function createNewPage() {
    if (state.readOnly) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Nur Lesen: Seiten können nicht angelegt werden.',
        'warn'
      );
      return;
    }
    if (!(await resolveDirtyBeforeAction())) {
      return;
    }
    var types = await KBS.pages.listCreatableTypes();
    if (!types.length) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Kein anlegbarer Seitentyp vorhanden.',
        'warn'
      );
      return;
    }
    var typeOpts = types.map(function (t) {
      return { value: t.type, label: t.label || t.type };
    });
    var parentOpts = [{ value: '', label: '— keine —' }].concat(
      state.pages
        .filter(function (p) {
          return p && !p._damaged;
        })
        .map(function (p) {
          return {
            value: pageKey(p),
            label: p.title || pageKey(p)
          };
        })
    );
    var defaultType = typeOpts[0].value;
    var draftSlug = '';
    var result = await KBS.admin.shell.promptFields(
      'Neue Seite',
      [
        {
          id: 'title',
          label: 'Titel',
          type: 'text',
          value: ''
        },
        {
          id: 'type',
          label: 'Seitentyp',
          type: 'select',
          value: defaultType,
          options: typeOpts
        },
        {
          id: 'parent',
          label: 'Übergeordnete Seite',
          type: 'select',
          value: '',
          options: parentOpts
        },
        {
          id: 'slug',
          label: 'Adresse (Slug)',
          type: 'text',
          value: draftSlug,
          help: 'Wird aus dem Titel vorgeschlagen, wenn leer.'
        }
      ],
      [
        { id: 'create', label: 'Anlegen', primary: true },
        { id: 'cancel', label: 'Abbrechen' }
      ]
    );
    if (result.action !== 'create') {
      return;
    }
    var title = String(result.values.title || '').trim();
    var type = String(result.values.type || '').trim();
    var parent = String(result.values.parent || '').trim() || null;
    var slug = String(result.values.slug || '').trim();
    if (!slug && KBS.slugs) {
      slug = KBS.slugs.slugifyTitle(title);
    }
    try {
      var schema =
        state.schemas[type] ||
        (await KBS.schema.load(type).then(function (s) {
          state.schemas[type] = s;
          return s;
        }));
      var page = await KBS.pages.create({
        title: title,
        type: type,
        parent: parent,
        slug: slug,
        pages: state.pages,
        schema: schema,
        reservedExtra: state.reservedExtra
      });
      await loadProjectData();
      setDirty(false);
      state.selected = pageKey(page);
      refreshPagesList();
      await openForm(state.selected);
      KBS.admin.shell.setStatus(
        state.ui,
        'Seite „' + (page.title || page.id) + '“ angelegt.',
        'ok'
      );
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Anlegen fehlgeschlagen: ' + (err && err.message ? err.message : err),
        'err'
      );
    }
  }

  async function duplicateCurrentPage() {
    if (state.readOnly || state.selected === 'global' || state.pageActionBusy) {
      return;
    }
    if (!(await resolveDirtyBeforeAction())) {
      return;
    }
    var source = findPage(state.selected);
    if (!source) {
      KBS.admin.shell.setStatus(state.ui, 'Seite nicht gefunden.', 'err');
      return;
    }
    var schemaForDup = state.schemas[source.type];
    if (schemaForDup && schemaForDup.creatable === false) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Seiten vom Typ „' +
          (schemaForDup.label || source.type) +
          '“ können nicht dupliziert werden.',
        'warn'
      );
      return;
    }
    state.pageActionBusy = true;
    try {
      var page = await KBS.pages.duplicate(source, {
        pages: state.pages,
        reservedExtra: state.reservedExtra
      });
      await loadProjectData();
      setDirty(false);
      state.selected = pageKey(page);
      refreshPagesList();
      await openForm(state.selected);
      KBS.admin.shell.setStatus(
        state.ui,
        'Kopie „' + (page.title || page.id) + '“ angelegt.',
        'ok'
      );
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Duplizieren fehlgeschlagen: ' +
          (err && err.message ? err.message : err),
        'err'
      );
    } finally {
      state.pageActionBusy = false;
    }
  }

  async function deleteCurrentPage() {
    if (state.readOnly || state.selected === 'global') {
      return;
    }
    if (!(await resolveDirtyBeforeAction())) {
      return;
    }
    var source = findPage(state.selected);
    if (!source) {
      KBS.admin.shell.setStatus(state.ui, 'Seite nicht gefunden.', 'err');
      return;
    }
    var check = KBS.pages.canDelete(source, state.pages);
    if (!check.ok) {
      KBS.admin.shell.setStatus(state.ui, check.reason, 'warn');
      return;
    }
    var title = source.title || pageKey(source);
    var referrers =
      KBS.pages.findReferrers &&
      KBS.pages.findReferrers(pageKey(source), state.pages, state.schemas);
    var msg =
      'Seite „' + title + '“ wirklich löschen? Sie landet im Papierkorb.';
    if (referrers && referrers.length) {
      var names = referrers
        .map(function (p) {
          return p.title || pageKey(p);
        })
        .join(', ');
      msg +=
        '\n\nAchtung: ' +
        referrers.length +
        ' Seite(n) verweisen darauf: ' +
        names +
        '.';
    }
    var choice = await KBS.admin.shell.confirmChoices(msg, [
      { id: 'delete', label: 'Löschen', primary: true },
      { id: 'cancel', label: 'Abbrechen' }
    ]);
    if (choice !== 'delete') {
      return;
    }
    try {
      await KBS.pages.moveToTrash(source, { pages: state.pages });
      await loadProjectData();
      setDirty(false);
      var next = state.pages[0] ? pageKey(state.pages[0]) : 'global';
      state.selected = next;
      refreshPagesList();
      await openForm(next);
      KBS.admin.shell.setStatus(
        state.ui,
        'Seite „' + title + '“ in den Papierkorb verschoben.',
        'ok'
      );
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Löschen fehlgeschlagen: ' + (err && err.message ? err.message : err),
        'err'
      );
    }
  }

  async function movePageInList(id, direction) {
    if (state.readOnly || state.pageActionBusy) {
      return;
    }
    if (state.exporting) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Während des Exports ist Sortieren gesperrt.',
        'warn'
      );
      return;
    }
    if (state.uploading > 0) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Bitte warten Sie, bis der Bild-Upload fertig ist.',
        'warn'
      );
      return;
    }
    state.pageActionBusy = true;
    try {
      // K11: vor dem Schreiben prüfen, welche Dateien noch dem Merker entsprechen
      var pageForLevel = findPage(id);
      var levelIds = state.pages
        .filter(function (p) {
          if (!pageForLevel) {
            return false;
          }
          var ap =
            p.parent != null && p.parent !== '' ? String(p.parent) : '';
          var bp =
            pageForLevel.parent != null && pageForLevel.parent !== ''
              ? String(pageForLevel.parent)
              : '';
          return ap === bp && !p._damaged;
        })
        .map(function (p) {
          return pageKey(p);
        });
      var renewMtime = Object.create(null);
      for (var li = 0; li < levelIds.length; li++) {
        var lid = levelIds[li];
        try {
          var beforeStat = await KBS.fs.stat('content/pages/' + lid + '.json');
          var prevMerker = state.diskMtimes && state.diskMtimes[lid];
          renewMtime[lid] =
            prevMerker == null || beforeStat.lastModified === prevMerker;
        } catch (statErr) {
          renewMtime[lid] = false;
        }
      }

      var result = await KBS.pages.moveSibling(id, direction, {
        pages: state.pages
      });
      if (!result.moved) {
        return;
      }
      (result.updates || []).forEach(function (u) {
        var p = findPage(u.id);
        if (p) {
          p.order = u.order;
        }
      });
      refreshPagesList();
      for (var i = 0; i < (result.updates || []).length; i++) {
        var u2 = result.updates[i];
        if (!renewMtime[u2.id]) {
          continue;
        }
        try {
          state.diskMtimes[u2.id] = (
            await KBS.fs.stat('content/pages/' + u2.id + '.json')
          ).lastModified;
        } catch (e) {
          /* ignore */
        }
      }
      KBS.admin.shell.setStatus(state.ui, 'Reihenfolge gespeichert.', 'ok');
      schedulePreview(true);
    } catch (err) {
      try {
        await loadProjectData();
        refreshPagesList();
        if (state.selected) {
          var keepDirty = state.dirty;
          if (!keepDirty) {
            await openForm(state.selected);
          }
        }
      } catch (reloadErr) {
        /* Melde Fehler unten */
      }
      KBS.admin.shell.setStatus(
        state.ui,
        'Sortieren fehlgeschlagen: ' +
          (err && err.message ? err.message : err),
        'err'
      );
    } finally {
      state.pageActionBusy = false;
    }
  }

  async function restoreTrashEntry(fileName) {
    if (state.readOnly) {
      return;
    }
    if (!(await resolveDirtyBeforeAction())) {
      return;
    }
    // S14: Wiederherstellen serialisieren (Slug-Kollisionen)
    var job = state.restoreChain.then(async function () {
      var page = await KBS.pages.restoreFromTrash(fileName, {
        pages: state.pages,
        reservedExtra: state.reservedExtra
      });
      await loadProjectData();
      setDirty(false);
      state.selected = pageKey(page);
      refreshPagesList();
      await openForm(state.selected);
      var msg =
        'Seite „' + (page.title || page.id) + '“ wiederhergestellt.';
      if (page._parentMissing) {
        msg += ' Elternseite fehlt – auf oberster Ebene eingeordnet.';
      }
      KBS.admin.shell.setStatus(state.ui, msg, 'ok');
    });
    state.restoreChain = job.catch(function () {
      /* Kette fortsetzen */
    });
    try {
      await job;
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Wiederherstellen fehlgeschlagen: ' +
          (err && err.message ? err.message : err),
        'err'
      );
    }
  }

  function currentItemLocked() {
    if (state.readOnly) {
      return true;
    }
    if (state.selected === 'global') {
      return !!(state.global && state.global._damaged);
    }
    var p = findPage(state.selected);
    return !!(p && (p._damaged || p._schemaMissing));
  }

  async function saveCurrent() {
    if (!state.formApi) {
      return false;
    }
    if (currentItemLocked()) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Nur Lesen: Speichern ist für diese Datei deaktiviert.',
        'warn'
      );
      return false;
    }

    state.formApi.revealAll();
    var data = state.formApi.read();
    // Elternwechsel → order ans Ende; Liste erst nach Konfliktprüfung anfassen (S2)
    var parentReorder = null;
    if (state.selected !== 'global' && KBS.pages && KBS.pages._nextOrder) {
      var prevPage = findPage(state.selected);
      var oldParent =
        prevPage && prevPage.parent != null && prevPage.parent !== ''
          ? String(prevPage.parent)
          : '';
      var newParent =
        data.parent != null && data.parent !== '' ? String(data.parent) : '';
      if (oldParent !== newParent) {
        var others = state.pages.filter(function (p) {
          return pageKey(p) !== state.selected;
        });
        data.order = KBS.pages._nextOrder(others, data.parent);
        parentReorder = { page: prevPage, order: data.order, parent: data.parent };
      }
    }
    var snapBefore = snapshotOf(data);

    try {
      // SPEC 8a: Änderungszeitpunkt vergleichen
      if (state.selected === 'global') {
        var gStat = await KBS.fs.stat('content/global.json');
        var prevG = state.diskMtimes && state.diskMtimes.global;
        if (prevG != null && gStat.lastModified !== prevG) {
          var choiceG = await KBS.admin.shell.confirmChoices(
            'Die Datei content/global.json wurde außerhalb geändert.',
            [
              { id: 'overwrite', label: 'Überschreiben', primary: true },
              { id: 'reload', label: 'Neu laden' },
              { id: 'cancel', label: 'Abbrechen' }
            ]
          );
          if (choiceG === 'cancel') {
            return false;
          }
          if (choiceG === 'reload') {
            state.global = await KBS.content.loadGlobal();
            state.diskMtimes.global = gStat.lastModified;
            state.diskSnapshots.global = snapshotOf(state.global);
            await openForm('global');
            return false;
          }
        }
      } else {
        var key = pageKey(data) || state.selected;
        var pagePath = 'content/pages/' + (data._sourceId || key) + '.json';
        var pStat = await KBS.fs.stat(pagePath);
        var prevM = state.diskMtimes && state.diskMtimes[key];
        if (prevM != null && pStat.lastModified !== prevM) {
          var choiceP = await KBS.admin.shell.confirmChoices(
            'Die Seitendatei wurde außerhalb geändert.',
            [
              { id: 'overwrite', label: 'Überschreiben', primary: true },
              { id: 'reload', label: 'Neu laden' },
              { id: 'cancel', label: 'Abbrechen' }
            ]
          );
          if (choiceP === 'cancel') {
            return false;
          }
          if (choiceP === 'reload') {
            var reloaded = await KBS.content.loadPage(data._sourceId || key);
            var existingRel = findPage(key);
            if (existingRel) {
              Object.keys(reloaded).forEach(function (rk) {
                existingRel[rk] = reloaded[rk];
              });
            } else {
              state.pages = state.pages.map(function (p) {
                return pageKey(p) === key ? reloaded : p;
              });
            }
            state.diskMtimes[key] = reloaded._loadedMtime;
            await openForm(key);
            return false;
          }
        }
      }

      if (parentReorder && parentReorder.page) {
        parentReorder.page.order = parentReorder.order;
        parentReorder.page.parent = parentReorder.parent;
      }

      var result;
      if (state.selected === 'global') {
        result = await KBS.content.saveGlobal(data, state.globalSchema);
        // K12: gleiches Objekt behalten
        if (state.global && data !== state.global) {
          Object.keys(data).forEach(function (gk) {
            state.global[gk] = data[gk];
          });
        } else {
          state.global = data;
        }
        state.diskSnapshots.global = snapshotOf(state.global);
        try {
          state.diskMtimes.global = (await KBS.fs.stat('content/global.json')).lastModified;
        } catch (e) { /* ignore */ }
      } else {
        var schema = state.schemas[data.type];
        result = await KBS.content.savePage(data, schema, {
          pages: state.pages,
          reservedExtra: state.reservedExtra
        });
        var pk = pageKey(data) || state.selected;
        // K12: Seite in place aktualisieren (Formular hält dieselbe Referenz)
        var existingPage = findPage(pk);
        if (existingPage) {
          Object.keys(data).forEach(function (dk) {
            existingPage[dk] = data[dk];
          });
          Object.keys(existingPage).forEach(function (ek) {
            if (
              ek.charAt(0) !== '_' &&
              !Object.prototype.hasOwnProperty.call(data, ek)
            ) {
              delete existingPage[ek];
            }
          });
          if (data._sourceId) {
            existingPage._sourceId = data._sourceId;
          }
        } else {
          state.pages = state.pages.concat([data]);
        }
        state.diskSnapshots[pk] = snapshotOf(
          Object.assign({}, existingPage || data, {
            _sourceId: undefined,
            _idMismatch: undefined
          })
        );
        try {
          state.diskMtimes[pk] = (
            await KBS.fs.stat(
              'content/pages/' +
                ((existingPage && existingPage._sourceId) ||
                  data._sourceId ||
                  pk) +
                '.json'
            )
          ).lastModified;
        } catch (e2) { /* ignore */ }
      }

      state.formApi.showSummary(result.errors);
      await recomputeHintIds();
      // S16: „Gespeichert.“ nur ohne Fehler; seitenübergreifende Hinweise zählen
      if (
        (result.errors && result.errors.length) ||
        state.hintIds[state.selected]
      ) {
        var n =
          (result.errors && result.errors.length) ||
          Object.keys(state.hintIds).length;
        KBS.admin.shell.setStatus(
          state.ui,
          'Gespeichert mit Hinweisen (' + n + ').',
          'warn'
        );
      } else {
        KBS.admin.shell.setStatus(state.ui, 'Gespeichert.', 'ok');
      }

      // S2: Während des Speicherns getippte Änderungen nicht als „gespeichert“ wegwischen
      var after = snapshotOf(state.formApi.read());
      setDirty(after !== snapBefore);
      refreshPagesList();
      schedulePreview(true);
      if (state.autoExport && !state.readOnly && !state.pruefstand) {
        scheduleAutoExport();
      }
      return true;
    } catch (err) {
      // N15: außen gelöschte Datei verständlich melden
      var missing =
        err &&
        (err.name === 'NotFoundError' ||
          /NotFound/i.test(String(err.message || err)));
      if (missing && state.selected !== 'global') {
        var recreate = await KBS.admin.shell.confirmChoices(
          'Die Datei wurde außerhalb gelöscht. Mit dem aktuellen Formularstand neu anlegen?',
          [
            { id: 'create', label: 'Neu anlegen', primary: true },
            { id: 'cancel', label: 'Abbrechen' }
          ]
        );
        if (recreate === 'create') {
          try {
            var schema2 = state.schemas[data.type];
            var result2 = await KBS.content.savePage(data, schema2, {
              pages: state.pages,
              reservedExtra: state.reservedExtra
            });
            state.pages = state.pages.map(function (p) {
              return pageKey(p) === (pageKey(data) || state.selected) ? data : p;
            });
            state.formApi.showSummary(result2.errors);
            await recomputeHintIds();
            KBS.admin.shell.setStatus(
              state.ui,
              result2.errors && result2.errors.length
                ? 'Neu angelegt mit Hinweisen.'
                : 'Datei neu angelegt.',
              result2.errors && result2.errors.length ? 'warn' : 'ok'
            );
            setDirty(false);
            refreshPagesList();
            return true;
          } catch (err2) {
            KBS.admin.shell.setStatus(
              state.ui,
              'Neu anlegen fehlgeschlagen: ' +
                (err2 && err2.message ? err2.message : err2),
              'err'
            );
            return false;
          }
        }
        return false;
      }
      KBS.admin.shell.setStatus(
        state.ui,
        missing
          ? 'Die Datei wurde außerhalb gelöscht.'
          : 'Speichern fehlgeschlagen: ' + (err && err.message ? err.message : err),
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
    state.trash = KBS.pages && KBS.pages.listTrash
      ? await KBS.pages.listTrash()
      : [];
    state.schemas = Object.create(null);
    state.diskSnapshots = Object.create(null);
    state.diskMtimes = Object.create(null);
    state.reservedExtra = KBS.slugs
      ? await KBS.slugs.listStaticReserved()
      : [];
    state.diskSnapshots.global = snapshotOf(state.global);
    try {
      state.diskMtimes.global = (await KBS.fs.stat('content/global.json')).lastModified;
    } catch (e) {
      state.diskMtimes.global = null;
    }
    for (var i = 0; i < state.pages.length; i++) {
      var page = state.pages[i];
      var t = page.type;
      // K9: fehlendes Schema / fehlender type sperren nie das ganze Backend
      if (t && !Object.prototype.hasOwnProperty.call(state.schemas, t)) {
        try {
          state.schemas[t] = await KBS.schema.load(t);
        } catch (schemaErr) {
          page._schemaMissing = true;
          page._damageReason =
            'Schema „' + t + '“ fehlt. Die Seite ist nur lesend.';
          state.hintIds = state.hintIds || Object.create(null);
          state.hintIds[pageKey(page)] = true;
        }
      } else if (!t && !page._damaged) {
        page._schemaMissing = true;
        page._damageReason =
          'Seitentyp fehlt. Die Seite ist nur lesend.';
      }
      var pk = pageKey(page);
      var clean = Object.assign({}, page);
      delete clean._sourceId;
      delete clean._idMismatch;
      delete clean._loadedMtime;
      delete clean._schemaMissing;
      delete clean._damageReason;
      delete clean._damaged;
      state.diskSnapshots[pk] = snapshotOf(clean);
      state.diskMtimes[pk] = page._loadedMtime;
    }
    await recomputeHintIds();
  }

  function setExporting(on) {
    state.exporting = !!on;
    if (!state.ui) {
      return;
    }
    if (on) {
      state.ui.app.classList.add('is-exporting');
    } else {
      state.ui.app.classList.remove('is-exporting');
    }
    state.ui.exportBtn.disabled = on;
    state.ui.saveBtn.disabled = on;
    if (state.ui.switchFolderBtn) {
      state.ui.switchFolderBtn.disabled = on;
    }
  }

  function scheduleAutoExport() {
    if (state.autoExportTimer) {
      clearTimeout(state.autoExportTimer);
    }
    state.autoExportTimer = setTimeout(function () {
      state.autoExportTimer = null;
      runAutoExport();
    }, AUTO_EXPORT_MS);
  }

  async function runAutoExport() {
    if (state.exporting || state.readOnly || state.pruefstand || !state.autoExport) {
      return;
    }
    if (state.dirty || state.uploading > 0) {
      scheduleAutoExport();
      return;
    }
    setExporting(true);
    KBS.admin.shell.setStatus(state.ui, 'Auto-Export prüft …', 'warn');
    try {
      var probe = await KBS.export.run({ dryRun: true });
      if (!probe.ok) {
        KBS.admin.shell.setStatus(
          state.ui,
          'Auto-Export übersprungen – Export hätte Fehler. dist/ unverändert.',
          'warn'
        );
        return;
      }
      var result = await KBS.export.run({
        onProgress: function (info) {
          var msg = info.message || 'Auto-Export …';
          if (info.ratio != null) {
            msg += ' (' + Math.round(info.ratio * 100) + ' %)';
          }
          KBS.admin.shell.setStatus(state.ui, msg, 'warn');
        }
      });
      if (!result.ok) {
        KBS.admin.shell.setStatus(
          state.ui,
          'Auto-Export abgebrochen – dist/ unverändert.',
          'err'
        );
        return;
      }
      state.lastExportAt = new Date();
      saveLastExportAt(state.lastExportAt);
      updateLastExportLabel();
      if (KBS.report && KBS.report.exportUiSummary) {
        var uiSum = KBS.report.exportUiSummary(result);
        KBS.admin.shell.setStatus(
          state.ui,
          'Auto-Export: ' + uiSum.headline,
          uiSum.kind,
          { groups: uiSum.groups }
        );
      } else {
        KBS.admin.shell.setStatus(state.ui, 'Auto-Export fertig.', 'ok');
      }
    } catch (err) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Auto-Export fehlgeschlagen: ' + (err && err.message ? err.message : err),
        'err'
      );
    } finally {
      setExporting(false);
    }
  }

  async function runExport() {
    if (state.readOnly) {
      KBS.admin.shell.setStatus(state.ui, 'Nur Lesen: Export ist deaktiviert.', 'warn');
      return;
    }
    if (state.exporting) {
      return;
    }
    if (state.uploading > 0) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Bitte warten Sie, bis der Bild-Upload fertig ist, bevor Sie exportieren.',
        'warn'
      );
      return;
    }
    if (state.dirty) {
      // N8: drei Knöpfe wie überall
      var leave = await KBS.admin.shell.confirmChoices(
        'Es gibt ungespeicherte Änderungen. Vor dem Export speichern?',
        [
          { id: 'save', label: 'Speichern', primary: true },
          { id: 'discard', label: 'Verwerfen' },
          { id: 'cancel', label: 'Abbrechen' }
        ]
      );
      if (leave === 'cancel') {
        return;
      }
      if (leave === 'save') {
        var saved = await saveCurrent();
        if (!saved) {
          return;
        }
      } else if (leave === 'discard') {
        // Formular auf gespeicherten Stand zurücksetzen
        setDirty(false);
        if (state.selected) {
          await openForm(state.selected);
        }
      } else {
        return;
      }
    }

    setExporting(true);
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

      if (!result.ok && result.notSetup) {
        var setupMsg =
          (result.errors && result.errors[0] && result.errors[0].message) ||
          'Dieses Projekt ist noch nicht eingerichtet.';
        KBS.admin.shell.setStatus(state.ui, setupMsg, 'warn');
        return;
      }

      state.lastExportAt = new Date();
      saveLastExportAt(state.lastExportAt);
      updateLastExportLabel();

      if (KBS.report && KBS.report.exportUiSummary) {
        var uiSum = KBS.report.exportUiSummary(result);
        KBS.admin.shell.setStatus(state.ui, uiSum.headline, uiSum.kind, {
          groups: uiSum.groups
        });
        return;
      }

      var summary =
        'Export fertig: ' +
        (result.pages || []).length + ' Seiten, ' +
        (result.files || []).length + ' Einträge in dist/.';
      if (result.skippedDrafts && result.skippedDrafts.length) {
        summary += ' Entwürfe übersprungen: ' + result.skippedDrafts.join(', ') + '.';
      }
      if (!result.ok) {
        var lines = (result.errors || []).map(function (e) {
          var head = e.where ? e.where + ' – ' : '';
          return '• ' + head + (e.message || String(e));
        });
        KBS.admin.shell.setStatus(
          state.ui,
          'Export abgebrochen – ' + lines.length + ' Fehler:\n' + lines.join('\n'),
          'err'
        );
      } else if (result.warnings && result.warnings.length) {
        summary +=
          '\nWarnungen:\n' +
          result.warnings.map(function (w) {
            return '• ' + w;
          }).join('\n');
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
      setExporting(false);
    }
  }

  function resetSessionState() {
    // S24: vollständiger Reset beim Ordnerwechsel
    state.readOnly = false;
    state.pruefstand = false;
    state.dirty = false;
    state.formApi = null;
    state.selected = null;
    state.hintIds = Object.create(null);
    state.pages = [];
    state.trash = [];
    state.global = null;
    state.site = null;
    state.schemas = Object.create(null);
    state.globalSchema = null;
    state.diskSnapshots = Object.create(null);
    state.diskMtimes = Object.create(null);
    state.reservedExtra = [];
    state.uploading = 0;
    state.exporting = false;
    state.previewGen += 1;
    if (state.previewTimer) {
      clearTimeout(state.previewTimer);
      state.previewTimer = null;
    }
    if (KBS.admin.preview && typeof KBS.admin.preview._clearCache === 'function') {
      KBS.admin.preview._clearCache();
    }
    if (KBS.admin.media && typeof KBS.admin.media._clearCache === 'function') {
      KBS.admin.media._clearCache();
    }
  }

  async function enterApp(root) {
    document.body.classList.remove('kbs-boot');
    state.bootRoot = root;
    state.ui = KBS.admin.shell.mount(root);
    var handle = KBS.fs.getHandle && KBS.fs.getHandle();
    var folderName = handle && handle.name ? handle.name : '';
    state.ui.projectEl.textContent = folderName
      ? folderName + (state.site.name ? ' · ' + state.site.name : '')
      : state.site.name || 'Projekt';
    state.ui.app.classList.add('is-ready');
    if (KBS.admin.theme && KBS.admin.theme.apply) {
      KBS.admin.theme.apply(state.site);
    }
    state.layoutApi =
      KBS.admin.layout && KBS.admin.layout.init
        ? KBS.admin.layout.init(state.ui)
        : null;
    state.autoExport = loadAutoExportPref();
    state.lastExportAt = loadLastExportAt();
    if (state.ui.autoExportEl) {
      state.ui.autoExportEl.checked = !!state.autoExport;
      state.ui.autoExportEl.disabled = !!(state.readOnly || state.pruefstand);
      state.ui.autoExportEl.addEventListener('change', function () {
        state.autoExport = !!state.ui.autoExportEl.checked;
        saveAutoExportPref(state.autoExport);
      });
    }
    updateLastExportLabel();

    // S24: UI-Listener nur einmal; globale Tastatur/Fenster-Listener ebenfalls
    if (!state.listenersBound) {
      state.listenersBound = true;
      document.addEventListener('keydown', function (ev) {
        if ((ev.metaKey || ev.ctrlKey) && String(ev.key).toLowerCase() === 's') {
          ev.preventDefault();
          if (state.exporting || !state.ui) {
            return;
          }
          saveCurrent();
        }
      });
      window.addEventListener('beforeunload', function (ev) {
        if (state.dirty) {
          ev.preventDefault();
          ev.returnValue = '';
        }
      });
    }

    state.ui.saveBtn.addEventListener('click', function () {
      if (!state.exporting) {
        saveCurrent();
      }
    });

    state.ui.exportBtn.addEventListener('click', function () {
      runExport();
    });

    if (state.ui.newPageBtn) {
      state.ui.newPageBtn.disabled = !!state.readOnly;
      state.ui.newPageBtn.addEventListener('click', function () {
        createNewPage();
      });
    }

    if (state.ui.switchFolderBtn) {
      state.ui.switchFolderBtn.addEventListener('click', async function () {
        if (state.exporting) {
          return;
        }
        if (state.uploading > 0) {
          KBS.admin.shell.setStatus(
            state.ui,
            'Bitte warten Sie, bis der Bild-Upload fertig ist, bevor Sie den Ordner wechseln.',
            'warn'
          );
          return;
        }
        if (state.dirty) {
          var leave = await KBS.admin.shell.confirmChoices(
            'Es gibt ungespeicherte Änderungen. Ordner wechseln?',
            [
              { id: 'save', label: 'Speichern', primary: true },
              { id: 'discard', label: 'Verwerfen' },
              { id: 'cancel', label: 'Abbrechen' }
            ]
          );
          if (leave === 'cancel') {
            return;
          }
          if (leave === 'save') {
            var ok = await saveCurrent();
            if (!ok) {
              return;
            }
          }
        }
        setDirty(false);
        startPick(root);
      });
    }

    state.ui.togglePreviewBtn.addEventListener('click', function () {
      var hidden = state.ui.mainEl.classList.toggle('preview-hidden');
      state.ui.togglePreviewBtn.textContent = hidden ? 'Vorschau ein' : 'Vorschau aus';
      if (state.layoutApi && state.layoutApi.refresh) {
        state.layoutApi.refresh();
      }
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

    if (state.pruefstand) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Das ist der Prüfstand. Für Handtests bitte spielwiese/ öffnen.',
        'warn'
      );
    } else if (state.readOnly) {
      KBS.admin.shell.setStatus(
        state.ui,
        'Projekt nur lesend geöffnet (specVersion weicht ab).',
        'warn'
      );
    } else {
      KBS.admin.shell.setStatus(state.ui, 'Projekt geladen.', 'ok');
    }

    var first = state.pages[0] ? pageKey(state.pages[0]) : 'global';
    state.selected = first;
    refreshPagesList();
    await openForm(first);
  }

  function errorDetail(err) {
    if (!err) {
      return '';
    }
    if (err.detail && err.detail !== err.message) {
      return err.detail;
    }
    if (err.cause && err.cause.message && err.cause.message !== err.message) {
      return err.cause.message;
    }
    return '';
  }

  async function afterFolderReady(root) {
    try {
      await loadProjectData();
    } catch (err) {
      KBS.admin.shell.showGate(
        root,
        'Projekt konnte nicht gelesen werden',
        err && err.message ? err.message : String(err),
        [{ label: 'Erneut Ordner wählen', primary: true, onClick: function () { startPick(root); } }],
        errorDetail(err)
      );
      return;
    }

    // SPEC 8a: Prüfstand-Schutz
    state.pruefstand = await KBS.fs.exists('erwartet');
    if (state.pruefstand) {
      state.readOnly = true;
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

    if (state.pruefstand) {
      KBS.admin.shell.showGate(
        root,
        'Prüfstand',
        'Das ist der Prüfstand. Für Handtests bitte spielwiese/ öffnen.',
        [{
          label: 'Nur lesen öffnen',
          primary: true,
          onClick: function () { enterApp(root); }
        }]
      );
      return;
    }

    // Keine Seitenarten oder keine Seiten → ruhiger Hinweis statt Backend
    if (KBS.content.assessSetup) {
      var setup = await KBS.content.assessSetup();
      if (setup.notSetup) {
        KBS.admin.shell.showGate(
          root,
          'Noch nicht eingerichtet',
          setup.message,
          [
            {
              label: 'start.html öffnen',
              primary: true,
              onClick: function () { window.location.href = 'start.html'; }
            },
            {
              label: 'Ordner wechseln',
              onClick: function () { startPick(root); }
            }
          ]
        );
        return;
      }
    }

    await enterApp(root);
  }

  async function startPick(root) {
    resetSessionState();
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

    if (restored.mismatch) {
      var want = restored.mismatch.expectedName || 'dieser Seite';
      var got = restored.mismatch.handleName || 'unbekannt';
      KBS.admin.shell.showGate(
        root,
        'Anderer Ordner gemerkt',
        'Dein Browser hat den Ordner „' +
          got +
          '“ gemerkt, diese Seite liegt aber in „' +
          want +
          '“. Welchen Ordner soll das Backend verwenden?',
        [
          {
            label: 'Ordner „' + want + '“ wählen',
            primary: true,
            onClick: function () { startPick(root); }
          },
          {
            label: 'Trotzdem „' + got + '“ verwenden',
            onClick: async function () {
              if (restored.permission !== 'granted') {
                try {
                  var perm = await KBS.fs.requestPermission();
                  if (perm !== 'granted') {
                    throw new Error('Zugriff wurde nicht gewährt.');
                  }
                } catch (errPerm) {
                  KBS.admin.shell.showGate(
                    root,
                    'Kein Zugriff',
                    errPerm && errPerm.message ? errPerm.message : String(errPerm),
                    [{ label: 'Ordner wählen', primary: true, onClick: function () { startPick(root); } }]
                  );
                  return;
                }
              }
              await afterFolderReady(root);
            }
          }
        ]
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
