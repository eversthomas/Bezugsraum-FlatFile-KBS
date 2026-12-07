/**
 * KBS.admin.form – Formular aus Schema, Dirty-State, Speichern.
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  var PLACEHOLDER_TEXT =
    'Dieses Feld kann ab einer späteren Version hier bearbeitet werden.';

  function metaField(id, label, help, control) {
    var wrap = KBS.fieldtypeUi.wrapField(
      { id: id, label: label, help: help },
      {}
    );
    wrap.control.appendChild(control);
    control.id = wrap.controlId;
    wrap.root._kbsReveal = function () {
      return [];
    };
    return wrap.root;
  }

  /**
   * @param {HTMLElement} root
   * @param {object} opts
   */
  function render(root, opts) {
    opts = opts || {};
    root.innerHTML = '';
    var readOnly = !!opts.readOnly;
    var mode = opts.mode; // 'page' | 'global'
    var schema = opts.schema;
    var data = opts.data;
    var fieldNodes = [];
    var meta = {};

    function onChange(detail) {
      if (opts.onChange) {
        opts.onChange(detail || {});
      }
    }

    var ctxBase = {
      readOnly: readOnly,
      onChange: onChange,
      uploadImage: opts.uploadImage,
      resolveMediaUrl: opts.resolveMediaUrl
    };

    if (mode === 'page') {
      var secMeta = document.createElement('div');
      secMeta.className = 'kbs-form-section';
      var h = document.createElement('h2');
      h.textContent = 'Seiteneigenschaften';
      secMeta.appendChild(h);
      var sh = document.createElement('p');
      sh.className = 'kbs-section-help';
      sh.textContent = 'Titel, Adresse und Sichtbarkeit dieser Seite.';
      secMeta.appendChild(sh);

      var titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.value = data.title || '';
      titleInput.disabled = readOnly;
      titleInput.addEventListener('input', onChange);
      secMeta.appendChild(
        metaField('title', 'Titel *', 'Erscheint in Navigation und Browser-Tab.', titleInput)
      );
      meta.title = titleInput;

      var slugInput = document.createElement('input');
      slugInput.type = 'text';
      slugInput.value = data.slug || '';
      slugInput.disabled = readOnly;
      var slugWrap = metaField(
        'slug',
        'Adresse (Slug) *',
        'Teil der URL. Die Startseite verwendet „index“.',
        slugInput
      );
      var slugNote = document.createElement('p');
      slugNote.className = 'kbs-slug-note';
      slugNote.hidden = true;
      slugNote.textContent =
        'Wenn Sie die Adresse ändern, ändert sich die öffentliche URL dieser Seite.';
      slugWrap.appendChild(slugNote);
      var initialSlug = data.slug || '';
      slugInput.addEventListener('input', function () {
        slugNote.hidden = slugInput.value === initialSlug;
        onChange();
      });
      secMeta.appendChild(slugWrap);
      meta.slug = slugInput;

      var descInput = document.createElement('textarea');
      descInput.rows = 3;
      descInput.value = data.description || '';
      descInput.disabled = readOnly;
      descInput.addEventListener('input', onChange);
      secMeta.appendChild(
        metaField(
          'description',
          'Kurztext für Suchmaschinen',
          'Wird als Meta-Description ausgegeben. Kurz und verständlich halten.',
          descInput
        )
      );
      meta.description = descInput;

      var statusSelect = document.createElement('select');
      ;[
        { v: 'published', t: 'Veröffentlicht' },
        { v: 'draft', t: 'Entwurf' }
      ].forEach(function (o) {
        var opt = document.createElement('option');
        opt.value = o.v;
        opt.textContent = o.t;
        if ((data.status || 'published') === o.v) {
          opt.selected = true;
        }
        statusSelect.appendChild(opt);
      });
      statusSelect.disabled = readOnly;
      statusSelect.addEventListener('change', onChange);
      secMeta.appendChild(
        metaField('status', 'Status', 'Entwürfe erscheinen nicht im Export.', statusSelect)
      );
      meta.status = statusSelect;

      var inMenu = document.createElement('input');
      inMenu.type = 'checkbox';
      inMenu.checked = !!data.inMenu;
      inMenu.disabled = readOnly;
      inMenu.addEventListener('change', onChange);
      var checkLabel = document.createElement('label');
      checkLabel.className = 'kbs-check';
      checkLabel.appendChild(inMenu);
      checkLabel.appendChild(document.createTextNode(' Im Menü anzeigen'));
      var inMenuWrap = metaField(
        'inMenu',
        'Navigation',
        'Wenn gesetzt, erscheint die Seite in der Hauptnavigation.',
        checkLabel
      );
      // label[for] greift nicht auf nested checkbox – ok
      secMeta.appendChild(inMenuWrap);
      meta.inMenu = inMenu;

      root.appendChild(secMeta);
    }

    var fields = (data && data.fields) || {};
    var map = KBS.schema.fieldMap(schema);

    (schema.groups || []).forEach(function (group) {
      var sec = document.createElement('div');
      sec.className = 'kbs-form-section';
      var gh = document.createElement('h2');
      gh.textContent = group.label || 'Gruppe';
      sec.appendChild(gh);
      if (group.help) {
        var ghelp = document.createElement('p');
        ghelp.className = 'kbs-section-help';
        ghelp.textContent = group.help;
        sec.appendChild(ghelp);
      }

      (group.fields || []).forEach(function (field) {
        var impl = KBS.fieldtypes.get(field.type);
        var value = Object.prototype.hasOwnProperty.call(fields, field.id)
          ? fields[field.id]
          : undefined;

        if (!impl) {
          var ph = document.createElement('div');
          ph.className = 'kbs-field';
          ph.dataset.fieldId = field.id;
          var lab = document.createElement('label');
          lab.textContent = field.label || field.id;
          ph.appendChild(lab);
          if (field.help) {
            var hp = document.createElement('p');
            hp.className = 'help';
            hp.textContent = field.help;
            ph.appendChild(hp);
          }
          var box = document.createElement('div');
          box.className = 'kbs-placeholder-type';
          var msg = PLACEHOLDER_TEXT;
          if (field.type !== 'repeater') {
            msg += ' Unbekannter Feldtyp „' + field.type + '“.';
          }
          box.textContent = msg;
          ph.appendChild(box);
          ph._kbsPassthrough = value;
          ph._kbsReveal = function () { return []; };
          sec.appendChild(ph);
          fieldNodes.push({ field: field, el: ph, passthrough: true });
          return;
        }

        var node = impl.render(field, value, ctxBase);
        sec.appendChild(node);
        fieldNodes.push({ field: field, el: node, passthrough: false });
      });

      root.appendChild(sec);
    });

    // Verwaiste Felder
    var known = Object.keys(map);
    var orphans = Object.keys(fields).filter(function (id) {
      return known.indexOf(id) === -1;
    });
    if (orphans.length) {
      var osec = document.createElement('div');
      osec.className = 'kbs-form-section';
      var oh = document.createElement('h2');
      oh.textContent = 'Verwaiste Inhalte';
      osec.appendChild(oh);
      var ohelp = document.createElement('p');
      ohelp.className = 'kbs-section-help';
      ohelp.textContent =
        'Diese Werte stehen in der Datei, gehören aber zu keinem Feld mehr im Schema. Sie bleiben beim Speichern erhalten.';
      osec.appendChild(ohelp);
      orphans.forEach(function (id) {
        var box = document.createElement('div');
        box.className = 'kbs-orphan';
        box.dataset.orphanId = id;
        var t = document.createElement('strong');
        t.textContent = id;
        box.appendChild(t);
        var pre = document.createElement('pre');
        pre.textContent = JSON.stringify(fields[id], null, 2);
        box.appendChild(pre);
        osec.appendChild(box);
      });
      root.appendChild(osec);
    }

    var summary = document.createElement('div');
    summary.className = 'kbs-error-summary';
    summary.hidden = true;
    summary.innerHTML = '<h3>Hinweise vor dem Speichern</h3><ul></ul>';
    root.appendChild(summary);

    function read() {
      if (mode === 'global') {
        var gFields = {};
        fieldNodes.forEach(function (item) {
          if (item.passthrough) {
            if (item.el._kbsPassthrough !== undefined) {
              gFields[item.field.id] = item.el._kbsPassthrough;
            }
            return;
          }
          var ft = KBS.fieldtypes.get(item.field.type);
          gFields[item.field.id] = ft.read(item.el);
        });
        orphans.forEach(function (id) {
          gFields[id] = fields[id];
        });
        return { fields: gFields };
      }

      var page = {
        id: data.id,
        type: data.type,
        title: meta.title.value,
        slug: meta.slug.value,
        description: meta.description.value,
        parent: data.parent == null ? null : data.parent,
        order: data.order || 0,
        inMenu: !!meta.inMenu.checked,
        status: meta.status.value,
        fields: {}
      };
      fieldNodes.forEach(function (item) {
        if (item.passthrough) {
          if (item.el._kbsPassthrough !== undefined) {
            page.fields[item.field.id] = item.el._kbsPassthrough;
          }
          return;
        }
        var ft = KBS.fieldtypes.get(item.field.type);
        page.fields[item.field.id] = ft.read(item.el);
      });
      orphans.forEach(function (id) {
        page.fields[id] = fields[id];
      });
      return page;
    }

    function revealAll() {
      var all = [];
      fieldNodes.forEach(function (item) {
        if (item.el._kbsReveal) {
          var msgs = item.el._kbsReveal() || [];
          msgs.forEach(function (m) {
            all.push({ path: 'fields.' + item.field.id, message: m });
          });
        }
      });
      return all;
    }

    function showSummary(errors) {
      var ul = summary.querySelector('ul');
      ul.innerHTML = '';
      if (!errors || !errors.length) {
        summary.hidden = true;
        return;
      }
      errors.forEach(function (e) {
        var li = document.createElement('li');
        li.textContent = e.message || String(e);
        ul.appendChild(li);
      });
      summary.hidden = false;
    }

    return {
      read: read,
      revealAll: revealAll,
      showSummary: showSummary,
      fieldNodes: fieldNodes
    };
  }

  KBS.admin.form = {
    render: render,
    PLACEHOLDER_TEXT: PLACEHOLDER_TEXT
  };
})(window.KBS);
