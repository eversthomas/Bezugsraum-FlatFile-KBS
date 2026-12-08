/**
 * Gemeinsame Helfer für Testseiten (SPEC 9a).
 */
(function (global) {
  'use strict';

  function normalizeText(value) {
    return String(value).replace(/[ \t\r\n\f\v]+/g, ' ').replace(/^ +| +$/g, '');
  }

  function normalizeTree(node) {
    if (node.nodeType === Node.DOCUMENT_NODE) {
      normalizeTree(node.documentElement);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }
    var children = Array.prototype.slice.call(node.childNodes);
    var i, child;
    for (i = 0; i < children.length; i++) {
      child = children[i];
      if (child.nodeType === Node.COMMENT_NODE) {
        node.removeChild(child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        normalizeTree(child);
      }
    }
    node.normalize();
    children = Array.prototype.slice.call(node.childNodes);
    for (i = 0; i < children.length; i++) {
      child = children[i];
      if (child.nodeType === Node.TEXT_NODE) {
        var t = normalizeText(child.nodeValue);
        if (!t) {
          node.removeChild(child);
        } else {
          child.nodeValue = t;
        }
      }
    }
  }

  function attrMap(el) {
    var map = Object.create(null);
    for (var i = 0; i < el.attributes.length; i++) {
      map[el.attributes[i].name] = el.attributes[i].value;
    }
    return map;
  }

  function diffNodes(a, b, path) {
    if (a.nodeType !== b.nodeType) {
      return { path: path, message: 'type' };
    }
    if (a.nodeType === Node.TEXT_NODE) {
      return a.nodeValue === b.nodeValue
        ? null
        : {
            path: path,
            message: JSON.stringify(a.nodeValue) + '!=' + JSON.stringify(b.nodeValue)
          };
    }
    if (a.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    if (a.tagName !== b.tagName) {
      return { path: path, message: a.tagName };
    }
    var am = attrMap(a);
    var bm = attrMap(b);
    var keys = Array.from(new Set(Object.keys(am).concat(Object.keys(bm)))).sort();
    for (var i = 0; i < keys.length; i++) {
      if (am[keys[i]] !== bm[keys[i]]) {
        return {
          path: path + '/@' + keys[i],
          message: String(am[keys[i]]) + '!=' + String(bm[keys[i]])
        };
      }
    }
    var ac = Array.prototype.filter.call(a.childNodes, function (n) {
      return n.nodeType === 1 || n.nodeType === 3;
    });
    var bc = Array.prototype.filter.call(b.childNodes, function (n) {
      return n.nodeType === 1 || n.nodeType === 3;
    });
    if (ac.length !== bc.length) {
      return { path: path, message: 'children ' + ac.length + '!=' + bc.length };
    }
    for (var c = 0; c < ac.length; c++) {
      var d = diffNodes(ac[c], bc[c], path + '/' + c);
      if (d) {
        return d;
      }
    }
    return null;
  }

  function compareHtml(actual, expected) {
    var a = new DOMParser().parseFromString(actual, 'text/html');
    var e = new DOMParser().parseFromString(expected, 'text/html');
    normalizeTree(a);
    normalizeTree(e);
    return diffNodes(a.documentElement, e.documentElement, '/html');
  }

  function createReporter(resultsEl, summaryEl) {
    var passed = 0;
    var failed = 0;
    function addResult(text, kind) {
      if (!resultsEl) {
        return;
      }
      var div = document.createElement('div');
      div.className = 'result ' + (kind || 'info');
      div.textContent = text;
      resultsEl.appendChild(div);
      if (kind === 'ok') {
        passed += 1;
      }
      if (kind === 'err') {
        failed += 1;
      }
    }
    function assert(id, ok, detail) {
      addResult(
        (ok ? '✓ ' : '✗ ') + id + (detail ? ' — ' + detail : ''),
        ok ? 'ok' : 'err'
      );
    }
    function summary() {
      var text =
        failed === 0
          ? 'Alle ' + passed + ' Tests grün.'
          : failed + ' rot, ' + passed + ' grün.';
      if (summaryEl) {
        summaryEl.textContent = text;
      }
      addResult(text, failed ? 'err' : 'ok');
      return { passed: passed, failed: failed };
    }
    function reset() {
      passed = 0;
      failed = 0;
      if (resultsEl) {
        resultsEl.innerHTML = '';
      }
    }
    return {
      assert: assert,
      addResult: addResult,
      summary: summary,
      reset: reset,
      get passed() {
        return passed;
      },
      get failed() {
        return failed;
      }
    };
  }

  global.KBS = global.KBS || {};
  global.KBS.testHelpers = {
    normalizeText: normalizeText,
    normalizeTree: normalizeTree,
    compareHtml: compareHtml,
    createReporter: createReporter
  };
})(typeof window !== 'undefined' ? window : this);
