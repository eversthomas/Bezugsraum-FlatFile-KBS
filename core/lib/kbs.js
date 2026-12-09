/**
 * KBS – globaler Namespace und Register.
 * Muss als erstes Skript geladen werden (keine ES-Module).
 */
(function (global) {
  'use strict';

  if (global.KBS) {
    return;
  }

  var PHASES = ['partial', 'structure', 'condition', 'value'];
  /** @type {Object.<string, { phase: string, apply: Function }>} */
  var directiveMap = Object.create(null);
  /** Reihenfolge der Registrierung pro Phase */
  var directiveOrder = Object.create(null);
  PHASES.forEach(function (p) {
    directiveOrder[p] = [];
  });

  /** @type {Object.<string, { render: Function, read: Function, validate: Function }>} */
  var fieldtypeMap = Object.create(null);

  /**
   * Einheitliche Leer-Prüfung (SPEC 7.2).
   * 0 gilt als vorhanden.
   */
  function isEmpty(value) {
    if (value === undefined || value === null || value === false) {
      return true;
    }
    if (typeof value === 'string' && value.trim() === '') {
      return true;
    }
    if (Array.isArray(value) && value.length === 0) {
      return true;
    }
    if (typeof value === 'object' && !Array.isArray(value)) {
      var keys = Object.keys(value);
      if (keys.length === 0) {
        return true;
      }
      if (keys.length === 1 && keys[0] === 'alt') {
        return true;
      }
      if (Object.prototype.hasOwnProperty.call(value, 'src')) {
        var src = value.src;
        if (src == null || (typeof src === 'string' && src.trim() === '')) {
          return true;
        }
      }
      // link: ohne brauchbares page bzw. url (SPEC 7.2)
      if (
        Object.prototype.hasOwnProperty.call(value, 'page') ||
        Object.prototype.hasOwnProperty.call(value, 'url')
      ) {
        var pageOk =
          typeof value.page === 'string' && value.page.trim() !== '';
        var urlOk = typeof value.url === 'string' && value.url.trim() !== '';
        if (!pageOk && !urlOk) {
          return true;
        }
      }
    }
    return false;
  }

  var KBS = {
    version: '0.2.0',
    specVersion: 1,

    isEmpty: isEmpty,

    phases: PHASES.slice(),

    /**
     * Direktiven-Register mit Phasen (SPEC 2a).
     * register(name, { phase, apply(element, context) })
     */
    directives: {
      register: function (name, impl) {
        if (!name || typeof name !== 'string') {
          throw new Error('KBS.directives.register: Name fehlt');
        }
        if (!impl || typeof impl.apply !== 'function') {
          throw new Error('KBS.directives.register("' + name + '"): apply()-Funktion fehlt');
        }
        var phase = impl.phase;
        if (PHASES.indexOf(phase) === -1) {
          throw new Error(
            'KBS.directives.register("' + name + '"): ungültige Phase „' + phase + '“'
          );
        }
        if (directiveMap[name]) {
          var oldPhase = directiveMap[name].phase;
          var idx = directiveOrder[oldPhase].indexOf(name);
          if (idx !== -1) {
            directiveOrder[oldPhase].splice(idx, 1);
          }
        }
        directiveMap[name] = { phase: phase, apply: impl.apply };
        if (directiveOrder[phase].indexOf(name) === -1) {
          directiveOrder[phase].push(name);
        }
      },

      unregister: function (name) {
        if (!directiveMap[name]) {
          return;
        }
        var phase = directiveMap[name].phase;
        var idx = directiveOrder[phase].indexOf(name);
        if (idx !== -1) {
          directiveOrder[phase].splice(idx, 1);
        }
        delete directiveMap[name];
      },

      get: function (name) {
        return directiveMap[name] || null;
      },

      list: function () {
        return Object.keys(directiveMap);
      },

      /** Namen in Registrierungsreihenfolge einer Phase. */
      listByPhase: function (phase) {
        return (directiveOrder[phase] || []).slice();
      }
    },

    /**
     * Feldtypen-Register (SPEC 2a / 8a).
     * register(name, {
     *   render(field, value, ctx),
     *   read(element),
     *   validate(field, value),
     *   reveal?(element) → Meldungen  // Fehler am Feld sichtbar machen (Blur/Speichern)
     * })
     * Kommunikation Formular ↔ Feldtyp nur über diese Funktionen und ctx – keine Extra-Properties am DOM.
     */
    fieldtypes: {
      register: function (name, impl) {
        if (!name || typeof name !== 'string') {
          throw new Error('KBS.fieldtypes.register: Name fehlt');
        }
        if (!impl || typeof impl.render !== 'function') {
          throw new Error('KBS.fieldtypes.register("' + name + '"): render() fehlt');
        }
        if (typeof impl.read !== 'function') {
          throw new Error('KBS.fieldtypes.register("' + name + '"): read() fehlt');
        }
        if (typeof impl.validate !== 'function') {
          throw new Error('KBS.fieldtypes.register("' + name + '"): validate() fehlt');
        }
        fieldtypeMap[name] = {
          render: impl.render,
          read: impl.read,
          validate: impl.validate
        };
        if (typeof impl.reveal === 'function') {
          fieldtypeMap[name].reveal = impl.reveal;
        }
      },

      unregister: function (name) {
        delete fieldtypeMap[name];
      },

      get: function (name) {
        return fieldtypeMap[name] || null;
      },

      list: function () {
        return Object.keys(fieldtypeMap);
      }
    }
  };

  global.KBS = KBS;
})(typeof window !== 'undefined' ? window : this);
