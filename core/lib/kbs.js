/**
 * KBS – globaler Namespace und Register.
 * Muss als erstes Skript geladen werden (keine ES-Module).
 */
(function (global) {
  'use strict';

  if (global.KBS) {
    return;
  }

  var directiveMap = Object.create(null);

  var KBS = {
    /** Version des Core (unabhängig von project specVersion). */
    version: '0.5',

    /**
     * Direktiven-Register.
     * Jede Datei in directives/ meldet sich selbst an.
     */
    directives: {
      /**
       * @param {string} name – z. B. 'field' für data-field
       * @param {{ apply: function(Element, *, object): void }} impl
       */
      register: function (name, impl) {
        if (!name || typeof name !== 'string') {
          throw new Error('KBS.directives.register: Name fehlt');
        }
        if (!impl || typeof impl.apply !== 'function') {
          throw new Error('KBS.directives.register("' + name + '"): apply()-Funktion fehlt');
        }
        directiveMap[name] = impl;
      },

      /** @param {string} name @returns {{ apply: Function }|null} */
      get: function (name) {
        return directiveMap[name] || null;
      },

      /** @returns {string[]} */
      list: function () {
        return Object.keys(directiveMap);
      }
    }
  };

  global.KBS = KBS;
})(typeof window !== 'undefined' ? window : this);
