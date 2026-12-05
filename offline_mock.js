/**
 * offline_mock.js
 * Complete offline backend mock for ダイナマイト野球
 * 
 * Intercepts XMLHttpRequest and fetch calls to backend servers.
 * Supports THREE.FileLoader (which uses addEventListener).
 * 
 * Strategy:
 *   - For LOCAL file requests (images/*.glb, images/*.png etc): pass through to real XHR
 *   - For REMOTE backend requests (dya.jp, splax.net etc): return mock responses
 */
(function() {
  'use strict';

  console.log('[offline_mock] Initializing...');

  // List of domains/paths that should be mocked (not real requests)
  var MOCK_PATTERNS = [
    'dya.jp',       /* All dya.jp requests */
    'splax.net',    /* All splax.net requests */
    'splaxserver.net',
    'pagead2.googlesyndication.com',
    'googletagmanager.com',
    'google-analytics.com',
    'googlesyndication.com',
    'doubleclick.net',
    'adservice.google.com',
    'fundingchoicesmessages.google.com'
  ];

  function shouldMock(url) {
    if (!url || typeof url !== 'string') return false;
    // Don't mock local/relative URLs or data: URIs
    if (url.indexOf('data:') === 0) return false;
    if (url.indexOf('http') !== 0) return false;
    for (var i = 0; i < MOCK_PATTERNS.length; i++) {
      if (url.indexOf(MOCK_PATTERNS[i]) !== -1) return true;
    }
    return false;
  }

  function getMockResponse(url) {
    if (url && url.indexOf('ip_chk2.php') !== -1) {
      return '0|0';
    }
    if (url && url.indexOf('db.dya.jp') !== -1) {
      return '{}';
    }
    return 'ok';
  }

  // ============================================================
  // XMLHttpRequest Mock
  // Supports both onreadystatechange and addEventListener patterns
  // ============================================================
  var OriginalXHR = window.XMLHttpRequest;

  function MockXHR() {
    this.readyState = 0;
    this.status = 0;
    this.statusText = '';
    this.responseText = '';
    this.response = null;
    this.responseType = '';
    this.onreadystatechange = null;
    this.onload = null;
    this.onerror = null;
    this.onprogress = null;
    this._method = '';
    this._url = '';
    this._async = true;
    this._headers = {};
    this._isMocked = false;
    this._realXHR = null;
    this._eventListeners = {};
  }

  MockXHR.prototype.addEventListener = function(event, fn) {
    if (!this._eventListeners[event]) this._eventListeners[event] = [];
    this._eventListeners[event].push(fn);
    if (!this._isMocked && this._realXHR) {
      this._realXHR.addEventListener(event, fn);
    }
  };

  MockXHR.prototype.removeEventListener = function(event, fn) {
    if (this._eventListeners[event]) {
      var idx = this._eventListeners[event].indexOf(fn);
      if (idx !== -1) this._eventListeners[event].splice(idx, 1);
    }
  };

  MockXHR.prototype._fireEvent = function(event, data) {
    var listeners = this._eventListeners[event] || [];
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i].call(this, data || {}); } catch(e) {}
    }
    // Also call on* handlers
    if (event === 'load' && this.onload) {
      try { this.onload.call(this, data || {}); } catch(e) {}
    }
    if (event === 'error' && this.onerror) {
      try { this.onerror.call(this, data || {}); } catch(e) {}
    }
    if (event === 'progress' && this.onprogress) {
      try { this.onprogress.call(this, data || {}); } catch(e) {}
    }
  };

  MockXHR.prototype.open = function(method, url, async) {
    this._method = method;
    this._url = url;
    this._async = (async !== false);
    this._isMocked = shouldMock(url);

    if (!this._isMocked) {
      // Use real XHR for local file requests
      this._realXHR = new OriginalXHR();
      var self = this;

      // Mirror all event listeners that were added before open()
      for (var evt in this._eventListeners) {
        var listeners = this._eventListeners[evt];
        for (var i = 0; i < listeners.length; i++) {
          this._realXHR.addEventListener(evt, listeners[i]);
        }
      }

      this._realXHR.onreadystatechange = function() {
        self.readyState = self._realXHR.readyState;
        self.status = self._realXHR.status;
        self.statusText = self._realXHR.statusText;
        try { self.responseText = self._realXHR.responseText; } catch(e) {}
        self.response = self._realXHR.response;
        if (self.onreadystatechange) {
          try { self.onreadystatechange.call(self); } catch(e) {}
        }
      };

      this._realXHR.open(method, url, this._async);
    } else {
      this.readyState = 1;
    }
  };

  MockXHR.prototype.setRequestHeader = function(name, value) {
    this._headers[name] = value;
    if (!this._isMocked && this._realXHR) {
      this._realXHR.setRequestHeader(name, value);
    }
  };

  Object.defineProperty(MockXHR.prototype, 'responseType', {
    get: function() { return this._responseType || ''; },
    set: function(v) {
      this._responseType = v;
      if (!this._isMocked && this._realXHR) {
        this._realXHR.responseType = v;
      }
    }
  });

  MockXHR.prototype.send = function(data) {
    if (this._isMocked) {
      var self = this;
      var mockText = getMockResponse(this._url);

      setTimeout(function() {
        self.readyState = 4;
        self.status = 200;
        self.statusText = 'OK';
        self.responseText = mockText;
        self.response = mockText;

        if (self.onreadystatechange) {
          try { self.onreadystatechange.call(self); } catch(e) {}
        }
        self._fireEvent('load', { target: self });
      }, 0);
    } else if (this._realXHR) {
      this._realXHR.send(data);
    }
  };

  MockXHR.prototype.abort = function() {
    if (!this._isMocked && this._realXHR) {
      this._realXHR.abort();
    }
  };

  MockXHR.prototype.getAllResponseHeaders = function() {
    if (!this._isMocked && this._realXHR) {
      return this._realXHR.getAllResponseHeaders();
    }
    return '';
  };

  MockXHR.prototype.getResponseHeader = function(name) {
    if (!this._isMocked && this._realXHR) {
      return this._realXHR.getResponseHeader(name);
    }
    return null;
  };

  MockXHR.UNSENT = 0;
  MockXHR.OPENED = 1;
  MockXHR.HEADERS_RECEIVED = 2;
  MockXHR.LOADING = 3;
  MockXHR.DONE = 4;

  window.XMLHttpRequest = MockXHR;
  console.log('[offline_mock] XMLHttpRequest mocked');

  // ============================================================
  // Fetch Mock
  // ============================================================
  var originalFetch = window.fetch;

  window.fetch = function(url, options) {
    var urlStr = (typeof url === 'string') ? url : String(url);

    if (shouldMock(urlStr)) {
      var mockBody = getMockResponse(urlStr);
      return Promise.resolve(new Response(mockBody, {
        status: 200,
        statusText: 'OK',
        headers: { 'Content-Type': 'text/plain' }
      }));
    }

    if (originalFetch) {
      return originalFetch.apply(this, arguments);
    }
    return Promise.reject(new Error('fetch not available'));
  };
  console.log('[offline_mock] fetch mocked');

  // ============================================================
  // Ad system mock
  // ============================================================
  window.adsbygoogle = window.adsbygoogle || [];
  window.adConfig = function(o) {
    if (o && typeof o.onReady === 'function') {
      setTimeout(function() { o.onReady({}); }, 50);
    }
  };
  window.adBreak = function(o) {
    if (o && typeof o.beforeAd === 'function') o.beforeAd();
    if (o && typeof o.afterAd === 'function') o.afterAd();
  };

  // ============================================================
  // Google Analytics mock
  // ============================================================
  window.dataLayer = window.dataLayer || [];
  window.gtag = function() { window.dataLayer.push(arguments); };

  // document.domain is NOT mocked - dya.js patches handle domain checks directly
  console.log('[offline_mock] document.domain kept as-is:', document.domain);

  // ============================================================
  // top.location.href redirect prevention
  // ============================================================
  try {
    // Prevent navigation to external sites
    var _origAssign = window.location.assign.bind(window.location);
    // We can't easily override location.href setter, but the
    // cmajor9/dminor9 patches in dya.js prevent the redirects
  } catch(e) {}

  console.log('[offline_mock] Ready');

})();
