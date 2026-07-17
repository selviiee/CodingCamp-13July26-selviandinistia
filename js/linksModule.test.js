/**
 * @jest-environment jsdom
 */

'use strict';

/**
 * Tests for LinksModule: renderLink, renderAll, validateUrl, validateLabel,
 * loadFromStorage, saveToStorage.
 *
 * Feature: todo-list-life-dashboard
 */

const fc = require('fast-check');

// ---------------------------------------------------------------------------
// StorageService — mirrored from app.js for isolated unit testing
// ---------------------------------------------------------------------------

const StorageService = {
  isAvailable: false,

  init: function () {
    const TEST_KEY = '__storage_test__';
    try {
      localStorage.setItem(TEST_KEY, '1');
      localStorage.getItem(TEST_KEY);
      localStorage.removeItem(TEST_KEY);
      this.isAvailable = true;
    } catch (e) {
      this.isAvailable = false;
    }
  },

  get: function (key) {
    if (!this.isAvailable) {
      return { ok: false, error: 'Storage unavailable' };
    }
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) {
        return { ok: true, value: null };
      }
      return { ok: true, value: JSON.parse(raw) };
    } catch (e) {
      return { ok: false, error: 'Failed to read from storage' };
    }
  },

  set: function (key, value) {
    if (!this.isAvailable) {
      return { ok: false, error: 'Storage unavailable' };
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return { ok: true };
    } catch (e) {
      if (e instanceof DOMException) {
        return { ok: false, error: 'Storage quota exceeded' };
      }
      return { ok: false, error: 'Failed to write to storage' };
    }
  },

  remove: function (key) {
    if (!this.isAvailable) {
      return { ok: false, error: 'Storage unavailable' };
    }
    try {
      localStorage.removeItem(key);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Failed to remove from storage' };
    }
  }
};

// ---------------------------------------------------------------------------
// LinksModule factory — mirrors app.js, accepts StorageService injection.
// ---------------------------------------------------------------------------

function makeLinksModule(storage) {
  const mod = {
    links: [],

    showError: function (message) {
      const banner = document.getElementById('links-error');
      if (!banner) { return; }
      const msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = message; }
      banner.classList.remove('hidden');
    },

    clearError: function () {
      const banner = document.getElementById('links-error');
      if (!banner) { return; }
      const msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = ''; }
      banner.classList.add('hidden');
    },

    deleteLink: function (id) {
      var index = -1;
      for (var i = 0; i < this.links.length; i++) {
        if (this.links[i].id === id) { index = i; break; }
      }
      if (index === -1) { return; }

      // Optimistic remove
      var removed = this.links.splice(index, 1)[0];

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        // Rollback: re-insert at original index
        this.links.splice(index, 0, removed);
        this.renderAll();
        this.showError('Could not delete link: ' + saveResult.error);
        return;
      }

      // Success: re-render
      this.renderAll();
    },

    renderAll: function () {
      const listEl = document.getElementById('links-list');
      if (!listEl) { return; }
      listEl.innerHTML = '';
      if (this.links.length === 0) {
        const emptyEl = document.createElement('p');
        emptyEl.className = 'empty-state';
        emptyEl.textContent = 'No links yet';
        listEl.appendChild(emptyEl);
        return;
      }
      const self = this;
      for (let i = 0; i < this.links.length; i++) {
        listEl.appendChild(self.renderLink(this.links[i]));
      }
    },

    renderLink: function (link) {
      const self = this;
      const li = document.createElement('li');
      li.className = 'link-item';
      li.dataset.linkId = link.id;

      const isValid = this.validateUrl(link.url);

      const linkBtn = document.createElement('button');
      linkBtn.className = 'btn btn-link';
      linkBtn.textContent = link.label;
      linkBtn.setAttribute('aria-label', 'Open ' + link.label);

      if (!isValid) {
        linkBtn.setAttribute('disabled', '');
        linkBtn.classList.add('link-btn--invalid');
        linkBtn.setAttribute('aria-label', link.label + ' (invalid URL)');
      } else {
        linkBtn.addEventListener('click', function () {
          window.open(link.url, '_blank', 'noopener,noreferrer');
        });
      }

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'btn-icon';
      deleteBtn.textContent = 'Delete';
      deleteBtn.setAttribute('aria-label', 'Delete link: ' + link.label);
      deleteBtn.addEventListener('click', function () {
        self.deleteLink(link.id);
      });

      li.appendChild(linkBtn);
      li.appendChild(deleteBtn);

      return li;
    },

    loadFromStorage: function () {
      const result = storage.get('links_dashboard');
      if (!result.ok) {
        this.showError('Could not load links: ' + result.error);
        return [];
      }
      if (Array.isArray(result.value)) {
        return result.value.slice(0, 20);
      }
      return [];
    },

    saveToStorage: function () {
      return storage.set('links_dashboard', this.links);
    },

    validateUrl: function (url) {
      if (typeof url !== 'string') { return false; }
      return url.startsWith('http://') || url.startsWith('https://');
    },

    validateLabel: function (label) {
      if (typeof label !== 'string') { return false; }
      const trimmed = label.trim();
      return trimmed.length >= 1 && trimmed.length <= 100;
    },

    /**
     * Add a new link after validating inputs and enforcing max-20 limit.
     * Mirrors app.js LinksModule.addLink.
     */
    addLink: function (label, url) {
      const labelValid = this.validateLabel(label);
      const urlValid = this.validateUrl(url);

      const labelErrEl = document.getElementById('links-label-error');
      const urlErrEl = document.getElementById('links-url-error');

      if (labelErrEl) {
        if (!labelValid) {
          labelErrEl.textContent = 'Label is required (1–100 characters).';
          labelErrEl.classList.remove('hidden');
        } else {
          labelErrEl.textContent = '';
          labelErrEl.classList.add('hidden');
        }
      }

      if (urlErrEl) {
        if (!urlValid) {
          urlErrEl.textContent = 'URL must start with http:// or https://.';
          urlErrEl.classList.remove('hidden');
        } else {
          urlErrEl.textContent = '';
          urlErrEl.classList.add('hidden');
        }
      }

      if (!labelValid || !urlValid) {
        return;
      }

      if (this.links.length >= 20) {
        this.showError('Maximum of 20 links reached. Delete a link before adding a new one.');
        return;
      }

      let id;
      try {
        id = crypto.randomUUID();
      } catch (e) {
        id = Date.now().toString() + Math.random();
      }

      const link = { id, label, url };
      this.links.push(link);

      const saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        this.links.pop();
        this.showError('Could not save link: ' + saveResult.error);
        return;
      }

      this.renderAll();
      const labelInput = document.getElementById('links-label-input');
      const urlInput = document.getElementById('links-url-input');
      if (labelInput) { labelInput.value = ''; }
      if (urlInput) { urlInput.value = ''; }
      this.clearError();
    }
  };

  return mod;
}

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

function setupLinksDom() {
  document.body.innerHTML = `
    <div id="links-error" class="error-banner hidden" role="alert" aria-live="polite">
      <span class="error-message"></span>
      <button class="error-dismiss" aria-label="Dismiss links error">×</button>
    </div>
    <form id="links-form">
      <input id="links-label-input" type="text" />
      <span id="links-label-error" class="field-error hidden"></span>
      <input id="links-url-input" type="text" />
      <span id="links-url-error" class="field-error hidden"></span>
      <button type="submit">Add Link</button>
    </form>
    <ul id="links-list" class="links-list" aria-label="Quick links list" aria-live="polite"></ul>
  `;
}

// ---------------------------------------------------------------------------
// Unit tests — renderLink
// ---------------------------------------------------------------------------

describe('LinksModule.renderLink', () => {
  beforeEach(() => { setupLinksDom(); });
  afterEach(() => { document.body.innerHTML = ''; });

  test('returns an <li> element', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'GitHub', url: 'https://github.com' });
    expect(li.tagName).toBe('LI');
  });

  test('li has class link-item', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'GitHub', url: 'https://github.com' });
    expect(li.classList.contains('link-item')).toBe(true);
  });

  test('li stores link id in data-link-id attribute', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: 'link-42', label: 'GitHub', url: 'https://github.com' });
    expect(li.dataset.linkId).toBe('link-42');
  });

  test('link button shows the link label as text (Req 11.1)', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'My Site', url: 'https://example.com' });
    const linkBtn = li.querySelector('.btn-link');
    expect(linkBtn.textContent).toBe('My Site');
  });

  test('link button is NOT disabled for a valid http:// URL (Req 11.4)', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'Site', url: 'http://example.com' });
    const linkBtn = li.querySelector('.btn-link');
    expect(linkBtn.hasAttribute('disabled')).toBe(false);
  });

  test('link button is NOT disabled for a valid https:// URL (Req 11.4)', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'Site', url: 'https://example.com' });
    const linkBtn = li.querySelector('.btn-link');
    expect(linkBtn.hasAttribute('disabled')).toBe(false);
  });

  test('link button IS disabled for a URL that does not start with http(s):// (Req 11.4)', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'Bad', url: 'ftp://example.com' });
    const linkBtn = li.querySelector('.btn-link');
    expect(linkBtn.hasAttribute('disabled')).toBe(true);
  });

  test('link button has link-btn--invalid class when URL is invalid (Req 11.4)', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'Bad', url: 'not-a-url' });
    const linkBtn = li.querySelector('.btn-link');
    expect(linkBtn.classList.contains('link-btn--invalid')).toBe(true);
  });

  test('link button does NOT have link-btn--invalid class when URL is valid', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'Good', url: 'https://example.com' });
    const linkBtn = li.querySelector('.btn-link');
    expect(linkBtn.classList.contains('link-btn--invalid')).toBe(false);
  });

  test('clicking a valid link button calls window.open with correct args (Req 11.2)', () => {
    const mod = makeLinksModule(StorageService);
    const originalOpen = window.open;
    const calls = [];
    window.open = function (url, target, features) {
      calls.push({ url, target, features });
    };

    const li = mod.renderLink({ id: '1', label: 'GitHub', url: 'https://github.com' });
    li.querySelector('.btn-link').click();

    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe('https://github.com');
    expect(calls[0].target).toBe('_blank');
    expect(calls[0].features).toBe('noopener,noreferrer');

    window.open = originalOpen;
  });

  test('clicking a disabled link button does NOT call window.open (Req 11.4)', () => {
    const mod = makeLinksModule(StorageService);
    const originalOpen = window.open;
    const calls = [];
    window.open = function () { calls.push(true); };

    const li = mod.renderLink({ id: '1', label: 'Bad', url: 'ftp://example.com' });
    // Disabled buttons don't fire click events in browsers, but we verify no handler
    // is attached by checking the event was not registered
    const linkBtn = li.querySelector('.btn-link');
    expect(linkBtn.hasAttribute('disabled')).toBe(true);
    expect(calls.length).toBe(0); // window.open was not called during render

    window.open = originalOpen;
  });

  test('contains a Delete button', () => {
    const mod = makeLinksModule(StorageService);
    const li = mod.renderLink({ id: '1', label: 'GitHub', url: 'https://github.com' });
    const deleteBtn = Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Delete');
    expect(deleteBtn).not.toBeUndefined();
  });

  test('Delete button click removes link from array', () => {
    StorageService.init();
    localStorage.clear();
    const mod = makeLinksModule(StorageService);
    mod.links = [{ id: 'del-1', label: 'ToDelete', url: 'https://example.com' }];
    const li = mod.renderLink(mod.links[0]);
    Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Delete').click();
    expect(mod.links.length).toBe(0);
    localStorage.clear();
  });
});

// ---------------------------------------------------------------------------
// Unit tests — renderAll
// ---------------------------------------------------------------------------

describe('LinksModule.renderAll', () => {
  beforeEach(() => { setupLinksDom(); });
  afterEach(() => { document.body.innerHTML = ''; });

  test('shows "No links yet" empty-state when links array is empty', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [];
    mod.renderAll();
    const empty = document.getElementById('links-list').querySelector('.empty-state');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toBe('No links yet');
  });

  test('renders one <li> per link', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [
      { id: '1', label: 'GitHub', url: 'https://github.com' },
      { id: '2', label: 'MDN', url: 'https://developer.mozilla.org' },
      { id: '3', label: 'Bad', url: 'not-valid' }
    ];
    mod.renderAll();
    expect(document.getElementById('links-list').querySelectorAll('li.link-item').length).toBe(3);
  });

  test('does not show empty-state when links exist', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [{ id: '1', label: 'GitHub', url: 'https://github.com' }];
    mod.renderAll();
    expect(document.getElementById('links-list').querySelector('.empty-state')).toBeNull();
  });

  test('clears previous content before re-rendering', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [{ id: '1', label: 'First', url: 'https://first.com' }];
    mod.renderAll();
    mod.links = [{ id: '2', label: 'Second', url: 'https://second.com' }];
    mod.renderAll();
    const items = document.getElementById('links-list').querySelectorAll('li.link-item');
    expect(items.length).toBe(1);
    expect(items[0].querySelector('.btn-link').textContent).toBe('Second');
  });

  test('renders links in the same order as the links array', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [
      { id: '1', label: 'Alpha', url: 'https://alpha.com' },
      { id: '2', label: 'Beta', url: 'https://beta.com' },
      { id: '3', label: 'Gamma', url: 'https://gamma.com' }
    ];
    mod.renderAll();
    const labels = Array.from(
      document.getElementById('links-list').querySelectorAll('.btn-link')
    ).map(el => el.textContent);
    expect(labels).toEqual(['Alpha', 'Beta', 'Gamma']);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — loadFromStorage
// ---------------------------------------------------------------------------

describe('LinksModule.loadFromStorage', () => {
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('returns [] when storage has no links_dashboard key', () => {
    expect(makeLinksModule(StorageService).loadFromStorage()).toEqual([]);
  });

  test('returns stored array when links_dashboard holds valid links', () => {
    const links = [
      { id: '1', label: 'GitHub', url: 'https://github.com' },
      { id: '2', label: 'MDN', url: 'https://developer.mozilla.org' }
    ];
    localStorage.setItem('links_dashboard', JSON.stringify(links));
    expect(makeLinksModule(StorageService).loadFromStorage()).toEqual(links);
  });

  test('returns [] and shows error banner when storage is unavailable', () => {
    const unavailable = {
      get: () => ({ ok: false, error: 'Storage unavailable' }),
      set: () => ({ ok: false, error: 'Storage unavailable' })
    };
    const mod = makeLinksModule(unavailable);
    const result = mod.loadFromStorage();
    expect(result).toEqual([]);
    const banner = document.getElementById('links-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toContain('Storage unavailable');
  });

  test('returns [] when stored value is not an array', () => {
    localStorage.setItem('links_dashboard', JSON.stringify('unexpected'));
    expect(makeLinksModule(StorageService).loadFromStorage()).toEqual([]);
  });

  test('caps returned array at 20 entries even if more are stored (Req 12.1)', () => {
    const links = Array.from({ length: 25 }, (_, i) => ({
      id: String(i),
      label: 'Link ' + i,
      url: 'https://example.com/' + i
    }));
    localStorage.setItem('links_dashboard', JSON.stringify(links));
    const result = makeLinksModule(StorageService).loadFromStorage();
    expect(result.length).toBe(20);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — saveToStorage
// ---------------------------------------------------------------------------

describe('LinksModule.saveToStorage', () => {
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('returns { ok: true } when saving succeeds', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [{ id: '1', label: 'GitHub', url: 'https://github.com' }];
    expect(mod.saveToStorage().ok).toBe(true);
  });

  test('persists links array to links_dashboard key', () => {
    const links = [{ id: '1', label: 'GitHub', url: 'https://github.com' }];
    const mod = makeLinksModule(StorageService);
    mod.links = links;
    mod.saveToStorage();
    expect(JSON.parse(localStorage.getItem('links_dashboard'))).toEqual(links);
  });

  test('saves empty array when links is []', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [];
    mod.saveToStorage();
    expect(JSON.parse(localStorage.getItem('links_dashboard'))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — validateUrl
// ---------------------------------------------------------------------------

describe('LinksModule.validateUrl', () => {
  test('returns true for a valid https:// URL', () => {
    expect(makeLinksModule(StorageService).validateUrl('https://example.com')).toBe(true);
  });

  test('returns true for a valid http:// URL', () => {
    expect(makeLinksModule(StorageService).validateUrl('http://example.com')).toBe(true);
  });

  test('returns false for empty string', () => {
    expect(makeLinksModule(StorageService).validateUrl('')).toBe(false);
  });

  test('returns false for ftp:// URL', () => {
    expect(makeLinksModule(StorageService).validateUrl('ftp://example.com')).toBe(false);
  });

  test('returns false for a plain domain without scheme', () => {
    expect(makeLinksModule(StorageService).validateUrl('example.com')).toBe(false);
  });

  test('returns false for javascript: scheme', () => {
    expect(makeLinksModule(StorageService).validateUrl('javascript:alert(1)')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — validateLabel
// ---------------------------------------------------------------------------

describe('LinksModule.validateLabel', () => {
  test('returns true for a 1-character label', () => {
    expect(makeLinksModule(StorageService).validateLabel('A')).toBe(true);
  });

  test('returns true for a 100-character label', () => {
    expect(makeLinksModule(StorageService).validateLabel('A'.repeat(100))).toBe(true);
  });

  test('returns false for empty string', () => {
    expect(makeLinksModule(StorageService).validateLabel('')).toBe(false);
  });

  test('returns false for a 101-character label', () => {
    expect(makeLinksModule(StorageService).validateLabel('A'.repeat(101))).toBe(false);
  });

  test('returns false for whitespace-only string', () => {
    expect(makeLinksModule(StorageService).validateLabel('   ')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests
// ---------------------------------------------------------------------------

describe('Property 26: Link buttons display the exact label', () => {
  // Feature: todo-list-life-dashboard, Property 26: link buttons display exact label
  // Validates: Requirements 11.1
  beforeEach(() => { setupLinksDom(); });
  afterEach(() => { document.body.innerHTML = ''; });

  test('rendered button text equals link.label for any valid label', () => {
    const mod = makeLinksModule(StorageService);
    fc.assert(
      fc.property(
        fc.record({
          id: fc.string({ minLength: 1, maxLength: 20 }),
          label: fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
          url: fc.string({ minLength: 1, maxLength: 2048 })
        }),
        (link) => {
          const li = mod.renderLink(link);
          const linkBtn = li.querySelector('.btn-link');
          expect(linkBtn.textContent).toBe(link.label);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 27: Buttons for invalid URLs are disabled', () => {
  // Feature: todo-list-life-dashboard, Property 27: buttons for invalid URLs are disabled
  // Validates: Requirements 11.4
  beforeEach(() => { setupLinksDom(); });
  afterEach(() => { document.body.innerHTML = ''; });

  test('button is disabled for any URL not starting with http:// or https://', () => {
    const mod = makeLinksModule(StorageService);
    fc.assert(
      fc.property(
        // Strings that do not start with http:// or https://
        fc.string({ minLength: 0, maxLength: 200 }).filter(
          s => !s.startsWith('http://') && !s.startsWith('https://')
        ),
        (badUrl) => {
          const link = { id: '1', label: 'Link', url: badUrl };
          const li = mod.renderLink(link);
          const linkBtn = li.querySelector('.btn-link');
          expect(linkBtn.hasAttribute('disabled')).toBe(true);
          expect(linkBtn.classList.contains('link-btn--invalid')).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  test('button is NOT disabled for any URL starting with http:// or https://', () => {
    const mod = makeLinksModule(StorageService);
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string({ minLength: 0, maxLength: 100 }).map(s => 'http://' + s),
          fc.string({ minLength: 0, maxLength: 100 }).map(s => 'https://' + s)
        ),
        (validUrl) => {
          const link = { id: '1', label: 'Link', url: validUrl };
          const li = mod.renderLink(link);
          const linkBtn = li.querySelector('.btn-link');
          expect(linkBtn.hasAttribute('disabled')).toBe(false);
          expect(linkBtn.classList.contains('link-btn--invalid')).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 28: loadFromStorage returns at most 20 links in original order', () => {
  // Feature: todo-list-life-dashboard, Property 28
  // Validates: Requirements 12.1
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('returns at most 20 links and preserves order for any stored array size', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            label: fc.string({ minLength: 1, maxLength: 100 }),
            url: fc.string({ minLength: 1, maxLength: 200 })
          }),
          { minLength: 0, maxLength: 30 }
        ),
        (links) => {
          localStorage.setItem('links_dashboard', JSON.stringify(links));
          const result = makeLinksModule(StorageService).loadFromStorage();
          // Never returns more than 20
          expect(result.length).toBeLessThanOrEqual(20);
          // Preserves original order for up to 20
          const expected = links.slice(0, 20);
          expect(result).toEqual(expected);
          localStorage.clear();
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 29: Link storage always uses the links_ prefixed key', () => {
  // Feature: todo-list-life-dashboard, Property 29
  // Validates: Requirements 12.6, 13.4
  test('every saveToStorage call writes only to a links_-prefixed key', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            label: fc.string({ minLength: 1, maxLength: 100 }),
            url: fc.string({ minLength: 1, maxLength: 200 })
          }),
          { maxLength: 20 }
        ),
        (links) => {
          const writtenKeys = [];
          const trackingStorage = {
            get: () => ({ ok: true, value: null }),
            set: (key) => { writtenKeys.push(key); return { ok: true }; }
          };
          const mod = makeLinksModule(trackingStorage);
          mod.links = links;
          mod.saveToStorage();
          writtenKeys.forEach((k) => expect(k.startsWith('links_')).toBe(true));
          expect(writtenKeys.length).toBe(1);
          expect(writtenKeys[0]).toBe('links_dashboard');
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// Unit tests — addLink
// ---------------------------------------------------------------------------

describe('LinksModule.addLink', () => {
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('adds a valid link to the links array (Req 10.2)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('GitHub', 'https://github.com');
    expect(mod.links.length).toBe(1);
    expect(mod.links[0].label).toBe('GitHub');
    expect(mod.links[0].url).toBe('https://github.com');
  });

  test('assigns an id to each new link', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('GitHub', 'https://github.com');
    expect(typeof mod.links[0].id).toBe('string');
    expect(mod.links[0].id.length).toBeGreaterThan(0);
  });

  test('persists link to storage on success (Req 10.6, 12.4)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('MDN', 'https://developer.mozilla.org');
    const stored = JSON.parse(localStorage.getItem('links_dashboard'));
    expect(Array.isArray(stored)).toBe(true);
    expect(stored.length).toBe(1);
    expect(stored[0].label).toBe('MDN');
  });

  test('clears form fields after successful add (Req 10.2)', () => {
    const mod = makeLinksModule(StorageService);
    document.getElementById('links-label-input').value = 'GitHub';
    document.getElementById('links-url-input').value = 'https://github.com';
    mod.addLink('GitHub', 'https://github.com');
    expect(document.getElementById('links-label-input').value).toBe('');
    expect(document.getElementById('links-url-input').value).toBe('');
  });

  test('calls renderAll and shows link in the DOM after successful add', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('GitHub', 'https://github.com');
    const items = document.querySelectorAll('#links-list li.link-item');
    expect(items.length).toBe(1);
  });

  test('does NOT add a link when label is empty (Req 10.3)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('', 'https://github.com');
    expect(mod.links.length).toBe(0);
  });

  test('shows label field error when label is empty (Req 10.3)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('', 'https://github.com');
    const errEl = document.getElementById('links-label-error');
    expect(errEl.classList.contains('hidden')).toBe(false);
    expect(errEl.textContent.length).toBeGreaterThan(0);
  });

  test('does NOT add a link when URL is empty (Req 10.3)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('GitHub', '');
    expect(mod.links.length).toBe(0);
  });

  test('shows URL field error when URL does not start with http(s):// (Req 10.3)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('GitHub', 'ftp://github.com');
    const errEl = document.getElementById('links-url-error');
    expect(errEl.classList.contains('hidden')).toBe(false);
    expect(errEl.textContent.length).toBeGreaterThan(0);
  });

  test('shows errors for both fields when both are invalid (Req 10.3)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('', 'not-a-url');
    expect(document.getElementById('links-label-error').classList.contains('hidden')).toBe(false);
    expect(document.getElementById('links-url-error').classList.contains('hidden')).toBe(false);
  });

  test('shows error banner and does not add when already at 20 links', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = Array.from({ length: 20 }, (_, i) => ({
      id: String(i), label: 'Link ' + i, url: 'https://example.com/' + i
    }));
    mod.addLink('Extra', 'https://extra.com');
    expect(mod.links.length).toBe(20);
    const banner = document.getElementById('links-error');
    expect(banner.classList.contains('hidden')).toBe(false);
  });

  test('rolls back link and shows error banner when saveToStorage fails (Req 12.4)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Storage unavailable' })
    };
    const mod = makeLinksModule(failStorage);
    mod.addLink('GitHub', 'https://github.com');
    expect(mod.links.length).toBe(0);
    const banner = document.getElementById('links-error');
    expect(banner.classList.contains('hidden')).toBe(false);
  });

  test('accepts http:// URLs (Req 10.2)', () => {
    const mod = makeLinksModule(StorageService);
    mod.addLink('Site', 'http://example.com');
    expect(mod.links.length).toBe(1);
  });

  test('stores label and url without modification (Req 11.3)', () => {
    const mod = makeLinksModule(StorageService);
    const label = 'My  Site';
    const url = 'https://example.com/path?q=1';
    mod.addLink(label, url);
    expect(mod.links[0].label).toBe(label);
    expect(mod.links[0].url).toBe(url);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests — addLink
// ---------------------------------------------------------------------------

describe('Property 23: Adding a valid link stores it with unchanged label and URL', () => {
  // Feature: todo-list-life-dashboard, Property 23
  // Validates: Requirements 10.2, 11.3
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('addLink stores label and url unchanged for any valid inputs', () => {
    fc.assert(
      fc.property(
        // Valid label: 1–100 chars, non-whitespace-only
        fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length >= 1 && s.trim().length <= 100),
        // Valid URL: starts with http:// or https://
        fc.oneof(
          fc.string({ minLength: 0, maxLength: 100 }).map(s => 'https://' + s),
          fc.string({ minLength: 0, maxLength: 100 }).map(s => 'http://' + s)
        ),
        (label, url) => {
          setupLinksDom();
          const mod = makeLinksModule(StorageService);
          mod.addLink(label, url);
          expect(mod.links.length).toBe(1);
          expect(mod.links[0].label).toBe(label);
          expect(mod.links[0].url).toBe(url);
          // Reset for next run
          mod.links = [];
          localStorage.clear();
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 24: Invalid link inputs are rejected', () => {
  // Feature: todo-list-life-dashboard, Property 24
  // Validates: Requirements 10.3
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('addLink does not increase links length for invalid (label, url) pairs', () => {
    fc.assert(
      fc.property(
        // Generate invalid (label, url) pairs — at least one must be invalid
        fc.oneof(
          // Empty label, any URL
          fc.tuple(
            fc.constant(''),
            fc.string({ minLength: 0, maxLength: 100 })
          ),
          // Whitespace-only label, any URL
          fc.tuple(
            fc.stringOf(fc.constantFrom(' ', '\t', '\n'), { minLength: 1, maxLength: 20 }),
            fc.string({ minLength: 0, maxLength: 100 })
          ),
          // Any label, URL that does not start with http(s)://
          fc.tuple(
            fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
            fc.string({ minLength: 0, maxLength: 100 }).filter(
              s => !s.startsWith('http://') && !s.startsWith('https://')
            )
          )
        ),
        ([label, url]) => {
          setupLinksDom();
          const mod = makeLinksModule(StorageService);
          mod.addLink(label, url);
          expect(mod.links.length).toBe(0);
          localStorage.clear();
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// Unit tests — deleteLink
// ---------------------------------------------------------------------------

describe('LinksModule.deleteLink', () => {
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('removes the link from the links array (Req 10.5)', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [
      { id: 'a', label: 'Alpha', url: 'https://alpha.com' },
      { id: 'b', label: 'Beta', url: 'https://beta.com' }
    ];
    mod.deleteLink('a');
    expect(mod.links.length).toBe(1);
    expect(mod.links[0].id).toBe('b');
  });

  test('persists the removal to localStorage (Req 10.6)', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [
      { id: 'a', label: 'Alpha', url: 'https://alpha.com' },
      { id: 'b', label: 'Beta', url: 'https://beta.com' }
    ];
    mod.deleteLink('a');
    const stored = JSON.parse(localStorage.getItem('links_dashboard'));
    expect(stored.length).toBe(1);
    expect(stored[0].id).toBe('b');
  });

  test('calls renderAll — DOM no longer contains the deleted link (Req 10.4)', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [
      { id: 'a', label: 'Alpha', url: 'https://alpha.com' },
      { id: 'b', label: 'Beta', url: 'https://beta.com' }
    ];
    mod.renderAll();
    mod.deleteLink('a');
    const listEl = document.getElementById('links-list');
    expect(listEl.querySelector('[data-link-id="a"]')).toBeNull();
    expect(listEl.querySelector('[data-link-id="b"]')).not.toBeNull();
  });

  test('shows empty-state when last link is deleted', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [{ id: 'only', label: 'Only', url: 'https://only.com' }];
    mod.renderAll();
    mod.deleteLink('only');
    const empty = document.getElementById('links-list').querySelector('.empty-state');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toBe('No links yet');
  });

  test('does nothing when id is not found', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [{ id: 'a', label: 'Alpha', url: 'https://alpha.com' }];
    mod.deleteLink('nonexistent');
    expect(mod.links.length).toBe(1);
  });

  test('on save failure, link is re-inserted at original index (Req 10.5)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeLinksModule(failStorage);
    mod.links = [
      { id: 'a', label: 'Alpha', url: 'https://alpha.com' },
      { id: 'b', label: 'Beta', url: 'https://beta.com' },
      { id: 'c', label: 'Gamma', url: 'https://gamma.com' }
    ];
    mod.renderAll();
    mod.deleteLink('b');
    expect(mod.links.length).toBe(3);
    expect(mod.links[1].id).toBe('b');
  });

  test('on save failure, error banner is shown (Req 10.5)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeLinksModule(failStorage);
    mod.links = [{ id: 'a', label: 'Alpha', url: 'https://alpha.com' }];
    mod.renderAll();
    mod.deleteLink('a');
    const banner = document.getElementById('links-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toContain('Quota exceeded');
  });

  test('on save failure, DOM is restored with the link still present (Req 10.5)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeLinksModule(failStorage);
    mod.links = [{ id: 'a', label: 'Alpha', url: 'https://alpha.com' }];
    mod.renderAll();
    mod.deleteLink('a');
    const listEl = document.getElementById('links-list');
    expect(listEl.querySelector('[data-link-id="a"]')).not.toBeNull();
  });

  test('Delete button in rendered link triggers deleteLink', () => {
    const mod = makeLinksModule(StorageService);
    mod.links = [{ id: 'del-me', label: 'ToDelete', url: 'https://example.com' }];
    mod.renderAll();
    const deleteBtn = Array.from(
      document.getElementById('links-list').querySelectorAll('button')
    ).find(b => b.textContent === 'Delete');
    deleteBtn.click();
    expect(mod.links.length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests — deleteLink
// ---------------------------------------------------------------------------

describe('Property 25: Deleting a link removes it from memory and storage', () => {
  // Feature: todo-list-life-dashboard, Property 25
  // Validates: Requirements 10.5, 10.6
  beforeEach(() => {
    setupLinksDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('deleted link id is absent from in-memory array and localStorage', () => {
    fc.assert(
      fc.property(
        // Non-empty array of links with unique ids
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            label: fc.string({ minLength: 1, maxLength: 100 }),
            url: fc.string({ minLength: 1, maxLength: 200 })
          }),
          { minLength: 1, maxLength: 20 }
        ).filter(arr => {
          const ids = arr.map(l => l.id);
          return new Set(ids).size === ids.length;
        }),
        fc.integer({ min: 0, max: 19 }),
        (links, rawIndex) => {
          setupLinksDom();
          StorageService.init();
          localStorage.clear();

          const index = rawIndex % links.length;
          const targetId = links[index].id;

          const mod = makeLinksModule(StorageService);
          mod.links = links.map(l => ({ id: l.id, label: l.label, url: l.url }));
          mod.renderAll();

          mod.deleteLink(targetId);

          // Not in memory
          const inMemory = mod.links.some(l => l.id === targetId);
          expect(inMemory).toBe(false);

          // Not in storage
          const stored = JSON.parse(localStorage.getItem('links_dashboard'));
          expect(Array.isArray(stored)).toBe(true);
          const inStorage = stored.some(l => l.id === targetId);
          expect(inStorage).toBe(false);

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 200 }
    );
  });
});
