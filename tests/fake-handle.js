/**
 * Nachbildung von FileSystemDirectoryHandle / FileSystemFileHandle im Speicher.
 * Damit läuft das echte core/lib/fs.js in Tests (Chrome-Fehlerarten inkl.
 * NotFoundError und TypeMismatchError).
 *
 * Nutzung:
 *   var root = KBS.testFs.createRoot({ 'assets/a.css': '…', 'content/pages/x.json': {…} });
 *   KBS.fs.attachRoot(root);
 */
(function (global) {
  'use strict';

  function makeError(name, message) {
    var err = new Error(message || name);
    err.name = name;
    return err;
  }

  function isPlainObject(v) {
    return v && typeof v === 'object' && !Array.isArray(v) &&
      typeof Blob !== 'undefined' ? !(v instanceof Blob) : true;
  }

  /**
   * @param {string} name
   * @param {{ kind:'file', content:*, lastModified?:number, type?:string }|{ kind:'dir', children:Object }} node
   */
  function createFileHandle(name, node) {
    return {
      kind: 'file',
      name: name,
      getFile: async function () {
        var content = node.content;
        var type = node.type || '';
        var file;
        if (typeof Blob !== 'undefined' && content instanceof Blob) {
          file = new File([content], name, {
            type: content.type || type || 'application/octet-stream',
            lastModified: node.lastModified || Date.now()
          });
        } else if (typeof content === 'string') {
          file = new File([content], name, {
            type: type || 'text/plain',
            lastModified: node.lastModified || Date.now()
          });
        } else if (content && content.buffer) {
          file = new File([content], name, {
            type: type || 'application/octet-stream',
            lastModified: node.lastModified || Date.now()
          });
        } else {
          file = new File([String(content == null ? '' : content)], name, {
            type: type || 'text/plain',
            lastModified: node.lastModified || Date.now()
          });
        }
        return file;
      },
      createWritable: async function () {
        var chunks = [];
        return {
          write: async function (data) {
            chunks.push(data);
          },
          close: async function () {
            var blob = new Blob(chunks);
            node.content = blob;
            node.lastModified = Date.now();
            node.type = blob.type || node.type || '';
            chunks = [];
          },
          abort: async function () {
            chunks = [];
          }
        };
      }
    };
  }

  function createDirectoryHandle(name, node) {
    if (!node.children) {
      node.children = Object.create(null);
    }

    var handle = {
      kind: 'directory',
      name: name,

      getFileHandle: async function (entryName, opts) {
        opts = opts || {};
        // Chrome: ungültige Namen → TypeError (kein Pfad mit „/“ als ein Name)
        if (
          typeof entryName !== 'string' ||
          entryName === '' ||
          entryName === '.' ||
          entryName === '..' ||
          entryName.indexOf('/') !== -1 ||
          entryName.indexOf('\\') !== -1 ||
          entryName.indexOf('\0') !== -1
        ) {
          throw new TypeError('Failed to execute \'getFileHandle\': Name is not allowed.');
        }
        var child = node.children[entryName];
        if (!child) {
          if (opts.create) {
            child = {
              kind: 'file',
              content: '',
              lastModified: Date.now(),
              type: ''
            };
            node.children[entryName] = child;
          } else {
            throw makeError('NotFoundError', 'File not found: ' + entryName);
          }
        }
        if (child.kind === 'dir') {
          throw makeError(
            'TypeMismatchError',
            'Entry is a directory, not a file: ' + entryName
          );
        }
        return createFileHandle(entryName, child);
      },

      getDirectoryHandle: async function (entryName, opts) {
        opts = opts || {};
        if (
          typeof entryName !== 'string' ||
          entryName === '' ||
          entryName === '.' ||
          entryName === '..' ||
          entryName.indexOf('/') !== -1 ||
          entryName.indexOf('\\') !== -1 ||
          entryName.indexOf('\0') !== -1
        ) {
          throw new TypeError(
            'Failed to execute \'getDirectoryHandle\': Name is not allowed.'
          );
        }
        var child = node.children[entryName];
        if (!child) {
          if (opts.create) {
            child = { kind: 'dir', children: Object.create(null) };
            node.children[entryName] = child;
          } else {
            throw makeError('NotFoundError', 'Directory not found: ' + entryName);
          }
        }
        if (child.kind === 'file') {
          throw makeError(
            'TypeMismatchError',
            'Entry is a file, not a directory: ' + entryName
          );
        }
        return createDirectoryHandle(entryName, child);
      },

      values: async function* () {
        var names = Object.keys(node.children).sort();
        for (var i = 0; i < names.length; i++) {
          var n = names[i];
          var child = node.children[n];
          if (child.kind === 'dir') {
            yield createDirectoryHandle(n, child);
          } else {
            yield createFileHandle(n, child);
          }
        }
      },

      removeEntry: async function (entryName, opts) {
        opts = opts || {};
        var child = node.children[entryName];
        if (!child) {
          throw makeError('NotFoundError', 'Not found: ' + entryName);
        }
        if (child.kind === 'dir' && !opts.recursive) {
          if (Object.keys(child.children || {}).length) {
            throw makeError('InvalidModificationError', 'Directory not empty');
          }
        }
        delete node.children[entryName];
      },

      queryPermission: async function () {
        return 'granted';
      },
      requestPermission: async function () {
        return 'granted';
      }
    };

    return handle;
  }

  function ensurePath(rootNode, pathParts, asFile) {
    var dir = rootNode;
    for (var i = 0; i < pathParts.length; i++) {
      var part = pathParts[i];
      var isLast = i === pathParts.length - 1;
      if (isLast && asFile) {
        if (!dir.children[part] || dir.children[part].kind !== 'file') {
          dir.children[part] = {
            kind: 'file',
            content: '',
            lastModified: Date.now(),
            type: ''
          };
        }
        return dir.children[part];
      }
      if (!dir.children[part] || dir.children[part].kind !== 'dir') {
        dir.children[part] = { kind: 'dir', children: Object.create(null) };
      }
      dir = dir.children[part];
    }
    return dir;
  }

  /**
   * @param {Object.<string, string|object|Blob|ArrayBuffer>} files  Pfad → Inhalt
   * @returns {FileSystemDirectoryHandle}
   */
  function createRoot(files) {
    var rootNode = { kind: 'dir', children: Object.create(null) };
    Object.keys(files || {}).forEach(function (path) {
      var parts = String(path).replace(/\\/g, '/').split('/').filter(Boolean);
      if (!parts.length) {
        return;
      }
      var value = files[path];
      var fileNode = ensurePath(rootNode, parts, true);
      if (typeof value === 'string') {
        fileNode.content = value;
        fileNode.type = /\.json$/i.test(path)
          ? 'application/json'
          : /\.html?/i.test(path)
            ? 'text/html'
            : /\.css$/i.test(path)
              ? 'text/css'
              : /\.svg$/i.test(path)
                ? 'image/svg+xml'
                : 'text/plain';
      } else if (isPlainObject(value) && !(typeof Blob !== 'undefined' && value instanceof Blob)) {
        fileNode.content = JSON.stringify(value, null, 2) + '\n';
        fileNode.type = 'application/json';
      } else {
        fileNode.content = value;
        fileNode.type = (value && value.type) || '';
      }
      fileNode.lastModified = Date.now();
    });
    return createDirectoryHandle('', rootNode);
  }

  /**
   * Tiefkopie eines echten Projektbaums (über echtes fs) in Speicher-Handles.
   * Liest mit dem aktuell angebundenen KBS.fs.
   */
  async function snapshotFromFs(KBS) {
    var files = Object.create(null);

    async function walk(dirPath) {
      var entries = await KBS.fs.list(dirPath);
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        var p = dirPath ? dirPath + '/' + e.name : e.name;
        if (e.name === '.DS_Store') {
          continue;
        }
        if (e.kind === 'directory') {
          await walk(p);
        } else {
          var blob = await KBS.fs.readBlob(p);
          files[p] = blob;
        }
      }
    }

    await walk('');
    return createRoot(files);
  }

  global.KBS = global.KBS || {};
  global.KBS.testFs = {
    createRoot: createRoot,
    snapshotFromFs: snapshotFromFs,
    makeError: makeError
  };
})(typeof window !== 'undefined' ? window : this);
