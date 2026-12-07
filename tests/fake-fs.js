/**
 * KBS.fs – In-Memory-Ersatz für Unit-Tests (SPEC 8a).
 * Gleiche öffentliche Schnittstelle wie core/lib/fs.js, ohne Browser-API.
 * Nach kbs.js laden; ersetzt bzw. setzt KBS.fs.
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('fake-fs: Bitte kbs.js zuerst laden');
  }

  /** @type {Object.<string, { kind: 'file'|'dir', content?: string|Blob|ArrayBuffer|Uint8Array, children?: Object }>} */
  var root = { kind: 'dir', children: Object.create(null) };
  var hasProject = false;

  function splitPath(path) {
    if (!path || typeof path !== 'string') {
      return [];
    }
    return path.replace(/\\/g, '/').split('/').filter(function (p) {
      return p && p !== '.';
    });
  }

  function requireRoot() {
    if (!hasProject) {
      throw new Error('Kein Projektordner gewählt. Bitte zuerst pickProject() oder restoreProject() aufrufen.');
    }
    return root;
  }

  function getNode(pathParts, createDirs) {
    var dir = requireRoot();
    for (var i = 0; i < pathParts.length; i++) {
      var name = pathParts[i];
      if (!dir.children[name]) {
        if (!createDirs) {
          var err = new Error('NotFoundError');
          err.name = 'NotFoundError';
          throw err;
        }
        dir.children[name] = { kind: 'dir', children: Object.create(null) };
      }
      dir = dir.children[name];
      if (dir.kind !== 'dir') {
        throw new Error('Pfadsegment ist keine Verzeichnis: ' + name);
      }
    }
    return dir;
  }

  function getFileNode(filePath, create) {
    var parts = splitPath(filePath);
    if (!parts.length) {
      throw new Error('Leerer Dateipfad');
    }
    var fileName = parts[parts.length - 1];
    var parent = getNode(parts.slice(0, -1), !!create);
    if (!parent.children[fileName]) {
      if (!create) {
        var err = new Error('NotFoundError');
        err.name = 'NotFoundError';
        throw err;
      }
      parent.children[fileName] = {
        kind: 'file',
        content: '',
        size: 0,
        lastModified: Date.now(),
        type: ''
      };
    }
    var node = parent.children[fileName];
    if (node.kind !== 'file') {
      throw new Error('Ist ein Verzeichnis: ' + filePath);
    }
    return node;
  }

  function touchFile(node, content, type) {
    node.content = content;
    node.lastModified = Date.now();
    node.type = type || node.type || '';
    if (typeof content === 'string') {
      node.size = content.length;
    } else if (content && typeof content.size === 'number') {
      node.size = content.size;
    } else if (content && content.byteLength != null) {
      node.size = content.byteLength;
    } else {
      node.size = 0;
    }
  }

  function blobToText(data) {
    if (typeof data === 'string') {
      return Promise.resolve(data);
    }
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      return data.text();
    }
    if (data instanceof ArrayBuffer) {
      return Promise.resolve(new TextDecoder().decode(data));
    }
    if (data && data.buffer && data.byteLength != null) {
      return Promise.resolve(new TextDecoder().decode(data));
    }
    return Promise.resolve(String(data));
  }

  var fs = {
    /** Testhelfer: Speicher leeren und Projekt aktivieren. */
    reset: function () {
      root = { kind: 'dir', children: Object.create(null) };
      hasProject = true;
    },

    /**
     * Testhelfer: Dateien setzen.
     * @param {Object.<string, string|object>} files  Pfad → Text oder Objekt (JSON)
     */
    seed: function (files) {
      fs.reset();
      Object.keys(files || {}).forEach(function (path) {
        var value = files[path];
        var text = typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n';
        var parts = splitPath(path);
        var parent = getNode(parts.slice(0, -1), true);
        parent.children[parts[parts.length - 1]] = {
          kind: 'file',
          content: text,
          size: text.length,
          lastModified: Date.now(),
          type: ''
        };
      });
    },

    isSupported: function () {
      return true;
    },

    getHandle: function () {
      return hasProject ? { name: 'fake-project' } : null;
    },

    pickProject: async function () {
      hasProject = true;
      return fs.getHandle();
    },

    restoreProject: async function () {
      if (!hasProject) {
        return { handle: null, permission: 'none' };
      }
      return { handle: fs.getHandle(), permission: 'granted' };
    },

    requestPermission: async function () {
      requireRoot();
      return 'granted';
    },

    readText: async function (path) {
      var node = getFileNode(path, false);
      return blobToText(node.content);
    },

    readBlob: async function (path) {
      var node = getFileNode(path, false);
      var data = node.content;
      if (typeof Blob !== 'undefined' && data instanceof Blob) {
        return data;
      }
      if (typeof data === 'string') {
        var type = /\.svg$/i.test(path)
          ? 'image/svg+xml'
          : /\.png$/i.test(path)
            ? 'image/png'
            : /\.jpe?g$/i.test(path)
              ? 'image/jpeg'
              : 'application/octet-stream';
        return new Blob([data], { type: type });
      }
      return new Blob([data]);
    },

    readJSON: async function (path) {
      var text = await fs.readText(path);
      try {
        return JSON.parse(text);
      } catch (err) {
        throw new Error('JSON ungültig in ' + path + ': ' + (err && err.message ? err.message : err));
      }
    },

    writeText: async function (path, contents) {
      var node = getFileNode(path, true);
      touchFile(node, String(contents), 'text/plain');
    },

    writeJSON: async function (path, data) {
      await fs.writeText(path, JSON.stringify(data, null, 2) + '\n');
    },

    writeBlob: async function (path, data) {
      var node = getFileNode(path, true);
      var type = (data && data.type) || '';
      touchFile(node, data, type);
    },

    stat: async function (path) {
      var node = getFileNode(path, false);
      return {
        size: node.size || 0,
        lastModified: node.lastModified || 0,
        type: node.type || ''
      };
    },

    list: async function (dirPath) {
      var dir = dirPath ? getNode(splitPath(dirPath), false) : requireRoot();
      var out = [];
      Object.keys(dir.children).forEach(function (name) {
        var child = dir.children[name];
        out.push({
          name: name,
          kind: child.kind === 'dir' ? 'directory' : 'file'
        });
      });
      out.sort(function (a, b) {
        if (a.kind !== b.kind) {
          return a.kind === 'directory' ? -1 : 1;
        }
        return a.name.localeCompare(b.name, 'de');
      });
      return out;
    },

    exists: async function (path) {
      var parts = splitPath(path);
      if (!parts.length) {
        return hasProject;
      }
      try {
        var parent = getNode(parts.slice(0, -1), false);
        var name = parts[parts.length - 1];
        return !!parent.children[name];
      } catch (err) {
        if (err && err.name === 'NotFoundError') {
          return false;
        }
        throw err;
      }
    },

    ensureDir: async function (dirPath) {
      getNode(splitPath(dirPath), true);
    },

    copyDir: async function (fromPath, toPath) {
      await fs.ensureDir(toPath);
      var entries = await fs.list(fromPath);
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        var src = fromPath ? fromPath + '/' + entry.name : entry.name;
        var dst = toPath ? toPath + '/' + entry.name : entry.name;
        if (entry.kind === 'directory') {
          await fs.copyDir(src, dst);
        } else {
          var text = await fs.readText(src);
          await fs.writeText(dst, text);
        }
      }
    },

    removeDir: async function (dirPath) {
      var parts = splitPath(dirPath);
      if (!parts.length) {
        throw new Error('removeDir: Wurzel kann nicht gelöscht werden');
      }
      var parent = getNode(parts.slice(0, -1), false);
      var name = parts[parts.length - 1];
      if (!parent.children[name]) {
        var err = new Error('NotFoundError');
        err.name = 'NotFoundError';
        throw err;
      }
      delete parent.children[name];
    },

    removeFile: async function (filePath) {
      var parts = splitPath(filePath);
      if (!parts.length) {
        throw new Error('removeFile: leerer Pfad');
      }
      var parent = getNode(parts.slice(0, -1), false);
      var name = parts[parts.length - 1];
      if (!parent.children[name] || parent.children[name].kind !== 'file') {
        var err = new Error('NotFoundError');
        err.name = 'NotFoundError';
        throw err;
      }
      delete parent.children[name];
    }
  };

  KBS.fs = fs;
})(typeof window !== 'undefined' ? window.KBS : null);
