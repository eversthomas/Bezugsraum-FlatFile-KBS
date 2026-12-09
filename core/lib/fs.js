/**
 * KBS.fs – einziger Dateizugriff über die File System Access API.
 * Alle Pfade sind relativ zum gewählten Projektordner, mit '/' getrennt.
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('KBS.fs: Bitte kbs.js zuerst laden');
  }

  var IDB_NAME = 'bezugsraum-kbs';
  var IDB_STORE = 'handles';

  /** @type {FileSystemDirectoryHandle|null} */
  var rootHandle = null;

  /**
   * IndexedDB-Schlüssel abhängig vom Ordner der aufrufenden Seite (admin.html / pruefen.html).
   * So teilen sich verschiedene Projektkopien unter file:// keinen Handle.
   */
  function idbKeyForPage() {
    try {
      if (typeof location === 'undefined' || !location.href) {
        return 'projectDir';
      }
      var base = String(location.href).replace(/[^/]*$/, '');
      return 'projectDir:' + base;
    } catch (err) {
      return 'projectDir';
    }
  }

  /** Ordnername aus location.pathname (Ordner der HTML-Datei). */
  function pageFolderName() {
    try {
      var path = decodeURIComponent(String(location.pathname || ''));
      path = path.replace(/[/\\][^/\\]*$/, '').replace(/\/$/, '');
      var parts = path.split(/[/\\]/).filter(Boolean);
      return parts.length ? parts[parts.length - 1] : '';
    } catch (err) {
      return '';
    }
  }

  // ---- IndexedDB ----------------------------------------------------------

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB konnte nicht geöffnet werden'));
      };
    });
  }

  function idbGet() {
    var key = idbKeyForPage();
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () {
          reject(req.error || new Error('Handle lesen fehlgeschlagen'));
        };
      });
    });
  }

  function idbSet(handle) {
    var key = idbKeyForPage();
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(handle, key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () {
          reject(tx.error || new Error('Handle speichern fehlgeschlagen'));
        };
      });
    });
  }

  /**
   * Prüft, ob der gemerkte Ordner zur geöffneten Seite passt.
   * @returns {Promise<{ ok: boolean, expectedName: string, handleName: string, hasAdmin: boolean }>}
   */
  async function checkHandlePlausible(handle) {
    var expectedName = pageFolderName();
    var handleName = handle && handle.name ? String(handle.name) : '';
    var hasAdmin = false;
    try {
      await handle.getFileHandle('admin.html');
      hasAdmin = true;
    } catch (err) {
      hasAdmin = false;
    }
    var nameOk = !expectedName || !handleName ||
      expectedName.toLowerCase() === handleName.toLowerCase();
    return {
      ok: !!(nameOk && hasAdmin),
      expectedName: expectedName,
      handleName: handleName,
      hasAdmin: hasAdmin
    };
  }

  // ---- Pfad-Helfer --------------------------------------------------------

  function splitPath(path) {
    if (!path || typeof path !== 'string') {
      return [];
    }
    return path.replace(/\\/g, '/').split('/').filter(function (p) {
      return p && p !== '.';
    });
  }

  function requireRoot() {
    if (!rootHandle) {
      throw new Error('Kein Projektordner gewählt. Bitte zuerst pickProject() oder restoreProject() aufrufen.');
    }
    return rootHandle;
  }

  /**
   * NotFoundError → deutsche Meldung mit Pfad; Rohtext als detail.
   * @param {string} path
   * @param {*} err
   * @returns {*}
   */
  function wrapNotFound(path, err) {
    if (err && err.name === 'NotFoundError') {
      if (err.path) {
        return err;
      }
      var friendly = new Error('Datei fehlt: „' + path + '“.');
      friendly.name = 'NotFoundError';
      friendly.path = path;
      friendly.detail = err.message || String(err);
      friendly.cause = err;
      return friendly;
    }
    return err;
  }

  /**
   * Liefert Directory-Handle für einen Ordnerpfad.
   * @param {string} dirPath
   * @param {boolean} create
   */
  async function getDirectory(dirPath, create) {
    var dir = requireRoot();
    var parts = splitPath(dirPath);
    try {
      for (var i = 0; i < parts.length; i++) {
        dir = await dir.getDirectoryHandle(parts[i], { create: !!create });
      }
      return dir;
    } catch (err) {
      throw wrapNotFound(dirPath, err);
    }
  }

  /**
   * Liefert File-Handle für eine Datei (Elternordner ggf. anlegen).
   */
  async function getFile(filePath, create) {
    var parts = splitPath(filePath);
    if (!parts.length) {
      throw new Error('Leerer Dateipfad');
    }
    var fileName = parts[parts.length - 1];
    var dirParts = parts.slice(0, -1);
    try {
      var dir = dirParts.length
        ? await getDirectory(dirParts.join('/'), !!create)
        : requireRoot();
      return await dir.getFileHandle(fileName, { create: !!create });
    } catch (err) {
      throw wrapNotFound(filePath, err);
    }
  }

  // ---- Öffentliche API ----------------------------------------------------

  var fs = {
    /** @returns {boolean} */
    isSupported: function () {
      return typeof window !== 'undefined' &&
        typeof window.showDirectoryPicker === 'function';
    },

    /** @returns {FileSystemDirectoryHandle|null} */
    getHandle: function () {
      return rootHandle;
    },

    /**
     * Root-Handle setzen (Tests mit fake-handle.js / Speicher-Kopie).
     * @param {FileSystemDirectoryHandle|null} handle
     */
    attachRoot: function (handle) {
      rootHandle = handle || null;
    },

    /**
     * Projektordner wählen (readwrite) und in IndexedDB merken.
     * @returns {Promise<FileSystemDirectoryHandle>}
     */
    pickProject: async function () {
      if (!fs.isSupported()) {
        throw new Error(
          'File System Access API fehlt. Bitte Chrome oder Edge verwenden und die Seite per Doppelklick (file://) öffnen.'
        );
      }
      var handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      rootHandle = handle;
      try {
        await idbSet(handle);
      } catch (err) {
        console.warn('KBS.fs: Handle konnte nicht in IndexedDB gespeichert werden', err);
      }
      return handle;
    },

    idbKeyForPage: idbKeyForPage,
    pageFolderName: pageFolderName,
    checkHandlePlausible: checkHandlePlausible,

    /**
     * Gespeicherten Handle laden und Permission prüfen.
     * @returns {Promise<{
     *   handle: FileSystemDirectoryHandle|null,
     *   permission: string,
     *   mismatch?: { expectedName: string, handleName: string, hasAdmin: boolean }
     * }>}
     */
    restoreProject: async function () {
      var handle = await idbGet();
      if (!handle) {
        rootHandle = null;
        return { handle: null, permission: 'none' };
      }
      var permission = 'unknown';
      if (handle.queryPermission) {
        permission = await handle.queryPermission({ mode: 'readwrite' });
      }
      rootHandle = handle;
      var plaus = await checkHandlePlausible(handle);
      var result = { handle: handle, permission: permission };
      if (!plaus.ok) {
        result.mismatch = {
          expectedName: plaus.expectedName,
          handleName: plaus.handleName,
          hasAdmin: plaus.hasAdmin
        };
      }
      return result;
    },

    /**
     * Permission für den aktuellen Handle anfordern (User-Gesture nötig).
     * @returns {Promise<PermissionState>}
     */
    requestPermission: async function () {
      var handle = requireRoot();
      if (!handle.requestPermission) {
        return 'granted';
      }
      var result = await handle.requestPermission({ mode: 'readwrite' });
      return result;
    },

    /** @param {string} path @returns {Promise<string>} */
    readText: async function (path) {
      var fileHandle = await getFile(path, false);
      var file = await fileHandle.getFile();
      return file.text();
    },

    /** @param {string} path @returns {Promise<Blob>} */
    readBlob: async function (path) {
      var fileHandle = await getFile(path, false);
      return fileHandle.getFile();
    },

    /**
     * Metadaten einer Datei (für Vorschau-Cache).
     * @param {string} path
     * @returns {Promise<{ size: number, lastModified: number, type: string }>}
     */
    stat: async function (path) {
      var file = await fs.readBlob(path);
      return {
        size: file.size,
        lastModified: file.lastModified || 0,
        type: file.type || ''
      };
    },

    /** @param {string} path @returns {Promise<*>} */
    readJSON: async function (path) {
      var text = await fs.readText(path);
      try {
        return JSON.parse(text);
      } catch (err) {
        throw new Error('JSON ungültig in ' + path + ': ' + (err && err.message ? err.message : err));
      }
    },

    /** @param {string} path @param {string} contents */
    writeText: async function (path, contents) {
      var fileHandle = await getFile(path, true);
      var writable = await fileHandle.createWritable();
      await writable.write(contents);
      await writable.close();
    },

    /** @param {string} path @param {*} data */
    writeJSON: async function (path, data) {
      var text = JSON.stringify(data, null, 2) + '\n';
      await fs.writeText(path, text);
    },

    /** @param {string} path @param {Blob|ArrayBuffer|Uint8Array} data */
    writeBlob: async function (path, data) {
      var fileHandle = await getFile(path, true);
      var writable = await fileHandle.createWritable();
      await writable.write(data);
      await writable.close();
    },

    /**
     * Listet Einträge in einem Ordner.
     * @param {string} [dirPath='']
     * @returns {Promise<Array<{ name: string, kind: 'file'|'directory' }>>}
     */
    list: async function (dirPath) {
      var dir = dirPath ? await getDirectory(dirPath, false) : requireRoot();
      var out = [];
      for await (var entry of dir.values()) {
        out.push({ name: entry.name, kind: entry.kind });
      }
      out.sort(function (a, b) {
        if (a.kind !== b.kind) {
          return a.kind === 'directory' ? -1 : 1;
        }
        return a.name.localeCompare(b.name, 'de');
      });
      return out;
    },

    /**
     * @param {string} path
     * @returns {Promise<boolean>}
     * NotFound → false; andere Fehler (z. B. Berechtigung) werden weitergereicht.
     */
    exists: async function (path) {
      var parts = splitPath(path);
      if (!parts.length) {
        return !!rootHandle;
      }
      var dir = requireRoot();
      for (var i = 0; i < parts.length; i++) {
        var name = parts[i];
        var isLast = i === parts.length - 1;
        if (isLast) {
          try {
            await dir.getFileHandle(name);
            return true;
          } catch (e1) {
            // Chrome: Ordner → TypeMismatchError bei getFileHandle
            if (e1 && e1.name === 'TypeMismatchError') {
              try {
                await dir.getDirectoryHandle(name);
                return true;
              } catch (eDir) {
                if (eDir && eDir.name === 'NotFoundError') {
                  return false;
                }
                throw eDir;
              }
            }
            if (e1 && e1.name && e1.name !== 'NotFoundError') {
              throw e1;
            }
            try {
              await dir.getDirectoryHandle(name);
              return true;
            } catch (e2) {
              if (e2 && e2.name && e2.name !== 'NotFoundError') {
                throw e2;
              }
              return false;
            }
          }
        } else {
          try {
            dir = await dir.getDirectoryHandle(name);
          } catch (err) {
            if (err && err.name === 'NotFoundError') {
              return false;
            }
            throw err;
          }
        }
      }
      return true;
    },

    /** @param {string} dirPath */
    ensureDir: async function (dirPath) {
      await getDirectory(dirPath, true);
    },

    /**
     * Kopiert einen Ordner rekursiv (Dateien überschreiben).
     * @param {string} fromPath
     * @param {string} toPath
     * @param {{ skipHidden?: boolean, skipNames?: string[] }} [opts]
     *   skipHidden: Namen mit führendem „.“ überspringen (assets/media)
     *   skipNames: z. B. ['.DS_Store'] – auch wenn skipHidden false (static/)
     */
    copyDir: async function (fromPath, toPath, opts) {
      opts = opts || {};
      var skipHidden = !!opts.skipHidden;
      var skipNames = opts.skipNames || [];
      await fs.ensureDir(toPath);
      var entries = await fs.list(fromPath);
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (skipNames.indexOf(entry.name) !== -1) {
          continue;
        }
        if (skipHidden && entry.name.charAt(0) === '.') {
          continue;
        }
        var src = fromPath ? fromPath + '/' + entry.name : entry.name;
        var dst = toPath ? toPath + '/' + entry.name : entry.name;
        if (entry.kind === 'directory') {
          await fs.copyDir(src, dst, opts);
        } else {
          var fileHandle = await getFile(src, false);
          var file = await fileHandle.getFile();
          await fs.writeBlob(dst, file);
        }
      }
    },

    /**
     * Löscht einen Ordner rekursiv.
     * @param {string} dirPath
     */
    removeDir: async function (dirPath) {
      var parts = splitPath(dirPath);
      if (!parts.length) {
        throw new Error('removeDir: Wurzel kann nicht gelöscht werden');
      }
      var name = parts[parts.length - 1];
      var parentPath = parts.slice(0, -1).join('/');
      var parent = parentPath ? await getDirectory(parentPath, false) : requireRoot();
      await parent.removeEntry(name, { recursive: true });
    },

    /** @param {string} filePath */
    removeFile: async function (filePath) {
      var parts = splitPath(filePath);
      if (!parts.length) {
        throw new Error('removeFile: leerer Pfad');
      }
      var name = parts[parts.length - 1];
      var parentPath = parts.slice(0, -1).join('/');
      var parent = parentPath ? await getDirectory(parentPath, false) : requireRoot();
      await parent.removeEntry(name);
    },

    /**
     * Datei verschieben (lesen → schreiben → Quelle löschen).
     * Nur in fs.js (SPEC 2 / Schritt 3c).
     * @param {string} fromPath
     * @param {string} toPath
     */
    moveFile: async function (fromPath, toPath) {
      if (!fromPath || !toPath) {
        throw new Error('moveFile: Pfad fehlt');
      }
      if (fromPath === toPath) {
        return;
      }
      var blob = await fs.readBlob(fromPath);
      try {
        await fs.writeBlob(toPath, blob);
      } catch (err) {
        try {
          if (await fs.exists(toPath)) {
            await fs.removeFile(toPath);
          }
        } catch (cleanupErr) {
          /* Ziel-Rest nach Schreibfehler entfernen */
        }
        throw err;
      }
      await fs.removeFile(fromPath);
    }
  };

  KBS.fs = fs;
})(typeof window !== 'undefined' ? window.KBS : null);
