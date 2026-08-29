// Critical polyfills for React Native environment
// This file must be required (not imported) before any ES6 imports in index.js

// FormData polyfill - ensures FormData is available during module evaluation
// Some libraries (like axios or web-targeted code) probe for FormData at module load time
if (typeof global.FormData === 'undefined') {
  global.FormData = class FormData {
    constructor() {
      this._entries = new Map();
    }
    append(key, value) {
      const existing = this._entries.get(key) || [];
      existing.push(value);
      this._entries.set(key, existing);
    }
    delete(key) {
      this._entries.delete(key);
    }
    get(key) {
      const values = this._entries.get(key);
      return values ? values[0] : null;
    }
    getAll(key) {
      return this._entries.get(key) || [];
    }
    has(key) {
      return this._entries.has(key);
    }
    set(key, value) {
      this._entries.set(key, [value]);
    }
    forEach(callback) {
      this._entries.forEach((values, key) => {
        values.forEach(value => callback(value, key, this));
      });
    }
    entries() {
      const result = [];
      this._entries.forEach((values, key) => {
        values.forEach(value => result.push([key, value]));
      });
      return result[Symbol.iterator]();
    }
    keys() {
      return this._entries.keys();
    }
    values() {
      const result = [];
      this._entries.forEach(values => result.push(...values));
      return result[Symbol.iterator]();
    }
  };
}

// Blob polyfill - sometimes also probed by web-targeted code
if (typeof global.Blob === 'undefined') {
  global.Blob = class Blob {
    constructor(parts = [], options = {}) {
      this._parts = parts;
      this._type = options.type || '';
    }
    get size() {
      return this._parts.reduce((acc, part) => acc + (part.length || 0), 0);
    }
    get type() {
      return this._type;
    }
  };
}

// WebSocket polyfill - probed by some libraries (e.g. firebase, socket.io, or RSC)
if (typeof global.WebSocket === 'undefined') {
  global.WebSocket = class WebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0; // CONNECTING
    }
    close() {}
    send() {}
  };
}

// URL and URLSearchParams - often used by networking libraries
if (typeof global.URL === 'undefined') {
  global.URL = class URL {
    constructor(url, base) {
      this.href = url;
    }
    toString() { return this.href; }
  };
}

// FileReader - sometimes probed by upload libraries
if (typeof global.FileReader === 'undefined') {
  global.FileReader = class FileReader {
    constructor() {}
    readAsArrayBuffer() {}
    readAsDataURL() {}
    readAsText() {}
  };
}

// setImmediate - often used in asynchronous logic or Node.js compatible libraries
if (typeof global.setImmediate === 'undefined') {
  global.setImmediate = (fn, ...args) => setTimeout(fn, 0, ...args);
}
if (typeof global.clearImmediate === 'undefined') {
  global.clearImmediate = (id) => clearTimeout(id);
}

// self - sometimes used as a global alias even in mobile-friendly libs
if (typeof global.self === 'undefined') {
  global.self = global;
}
