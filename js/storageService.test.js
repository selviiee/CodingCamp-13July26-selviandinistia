'use strict';

/**
 * Tests for StorageService.
 * StorageService is defined inside a DOMContentLoaded callback in app.js.
 * Since all methods are pure logic over localStorage, we mirror the
 * implementation here for isolated, browser-independent testing using
 * a mock localStorage.
 *
 * Feature: todo-list-life-dashboard
 * Requirements: 13.4, 13.5
 */

const fc = require('fast-check');

// ---------------------------------------------------------------------------
// Mock localStorage
// ---------------------------------------------------------------------------

function createMockLocalStorage() {
  let store = {};
  return {
    getItem: function (key) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    setItem: function (key, value) {
      store[key] = String(value);
    },
    removeItem: function (key) {
      delete store[key];
    },
    clear: function () {
      store = {};
    },
    _store: function () {
      return store;
    }
  };
}

// ---------------------------------------------------------------------------
// StorageService factory (mirrors app.js exactly)
// ---------------------------------------------------------------------------

function createStorageService(mockStorage) {
  return {
    isAvailable: false,

    init: function () {
      const TEST_KEY = '__storage_test__';
      try {
        mockStorage.setItem(TEST_KEY, '1');
        mockStorage.getItem(TEST_KEY);
        mockStorage.removeItem(TEST_KEY);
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
        const raw = mockStorage.getItem(key);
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
        mockStorage.setItem(key, JSON.stringify(value));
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
        mockStorage.removeItem(key);
        return { ok: true };
      } catch (e) {
        return { ok: false, error: 'Failed to remove from storage' };
      }
    }
  };
}

// ---------------------------------------------------------------------------
// Helper: unavailable storage (throws on every operation)
// ---------------------------------------------------------------------------

function createThrowingStorage() {
  return {
    getItem: function () { throw new Error('Storage disabled'); },
    setItem: function () { throw new Error('Storage disabled'); },
    removeItem: function () { throw new Error('Storage disabled'); }
  };
}

// ---------------------------------------------------------------------------
// Helper: storage that throws DOMException on setItem (quota exceeded)
// ---------------------------------------------------------------------------

function createQuotaExceededStorage() {
  const base = createMockLocalStorage();
  return {
    getItem: base.getItem.bind(base),
    setItem: function () {
      const err = new DOMException('QuotaExceededError', 'QuotaExceededError');
      throw err;
    },
    removeItem: base.removeItem.bind(base)
  };
}

// ---------------------------------------------------------------------------
// Unit tests — StorageService.init
// ---------------------------------------------------------------------------

describe('StorageService.init', () => {
  test('sets isAvailable to true when localStorage works', () => {
    const storage = createMockLocalStorage();
    const svc = createStorageService(storage);
    svc.init();
    expect(svc.isAvailable).toBe(true);
  });

  test('sets isAvailable to false when localStorage throws', () => {
    const svc = createStorageService(createThrowingStorage());
    svc.init();
    expect(svc.isAvailable).toBe(false);
  });

  test('removes the test key after init (no side effects)', () => {
    const storage = createMockLocalStorage();
    const svc = createStorageService(storage);
    svc.init();
    expect(storage.getItem('__storage_test__')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Unit tests — StorageService.get
// ---------------------------------------------------------------------------

describe('StorageService.get', () => {
  test('returns { ok: false, error } when storage is unavailable', () => {
    const svc = createStorageService(createMockLocalStorage());
    // Do NOT call init — isAvailable stays false
    const result = svc.get('any_key');
    expect(result.ok).toBe(false);
    expect(result.error).toBeDefined();
  });

  test('returns { ok: true, value: null } on cache miss', () => {
    const storage = createMockLocalStorage();
    const svc = createStorageService(storage);
    svc.init();
    const result = svc.get('nonexistent_key');
    expect(result.ok).toBe(true);
    expect(result.value).toBeNull();
  });

  test('returns { ok: true, value } with parsed value on hit', () => {
    const storage = createMockLocalStorage();
    storage.setItem('my_key', JSON.stringify({ hello: 'world' }));
    const svc = createStorageService(storage);
    svc.init();
    const result = svc.get('my_key');
    expect(result.ok).toBe(true);
    expect(result.value).toEqual({ hello: 'world' });
  });

  test('returns { ok: false } when stored value is invalid JSON', () => {
    const storage = createMockLocalStorage();
    storage.setItem('bad_key', 'not-valid-json{{{');
    const svc = createStorageService(storage);
    svc.init();
    const result = svc.get('bad_key');
    expect(result.ok).toBe(false);
  });

  test('round-trips arrays correctly', () => {
    const storage = createMockLocalStorage();
    const arr = [{ id: '1', text: 'task', done: false }];
    storage.setItem('tasks_dashboard', JSON.stringify(arr));
    const svc = createStorageService(storage);
    svc.init();
    const result = svc.get('tasks_dashboard');
    expect(result.ok).toBe(true);
    expect(result.value).toEqual(arr);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — StorageService.set
// ---------------------------------------------------------------------------

describe('StorageService.set', () => {
  test('returns { ok: false, error } when storage is unavailable', () => {
    const svc = createStorageService(createMockLocalStorage());
    // Do NOT call init
    const result = svc.set('key', 'value');
    expect(result.ok).toBe(false);
    expect(result.error).toBeDefined();
  });

  test('returns { ok: true } and persists value on success', () => {
    const storage = createMockLocalStorage();
    const svc = createStorageService(storage);
    svc.init();
    const result = svc.set('tasks_dashboard', [1, 2, 3]);
    expect(result.ok).toBe(true);
    expect(storage.getItem('tasks_dashboard')).toBe(JSON.stringify([1, 2, 3]));
  });

  test('returns { ok: false, error: "Storage quota exceeded" } on DOMException', () => {
    const svc = createStorageService(createQuotaExceededStorage());
    svc.isAvailable = true; // bypass init check since setItem throws for quota
    const result = svc.set('key', 'value');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Storage quota exceeded');
  });

  test('serializes object values to JSON', () => {
    const storage = createMockLocalStorage();
    const svc = createStorageService(storage);
    svc.init();
    const obj = { id: 'abc', done: true };
    svc.set('test_key', obj);
    expect(storage.getItem('test_key')).toBe(JSON.stringify(obj));
  });
});

// ---------------------------------------------------------------------------
// Unit tests — StorageService.remove
// ---------------------------------------------------------------------------

describe('StorageService.remove', () => {
  test('returns { ok: false, error } when storage is unavailable', () => {
    const svc = createStorageService(createMockLocalStorage());
    // Do NOT call init
    const result = svc.remove('key');
    expect(result.ok).toBe(false);
    expect(result.error).toBeDefined();
  });

  test('returns { ok: true } and removes the key on success', () => {
    const storage = createMockLocalStorage();
    storage.setItem('delete_me', '"value"');
    const svc = createStorageService(storage);
    svc.init();
    const result = svc.remove('delete_me');
    expect(result.ok).toBe(true);
    expect(storage.getItem('delete_me')).toBeNull();
  });

  test('returns { ok: true } when removing a key that does not exist', () => {
    const storage = createMockLocalStorage();
    const svc = createStorageService(storage);
    svc.init();
    const result = svc.remove('nonexistent');
    expect(result.ok).toBe(true);
  });

  test('returns { ok: false } when removeItem throws', () => {
    const storage = createMockLocalStorage();
    const throwing = {
      getItem: storage.getItem.bind(storage),
      setItem: storage.setItem.bind(storage),
      removeItem: function () { throw new Error('removeItem failed'); }
    };
    const svc = createStorageService(throwing);
    svc.isAvailable = true;
    const result = svc.remove('key');
    expect(result.ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests
// ---------------------------------------------------------------------------

describe('Property: StorageService.set + get round-trip for any serializable value', () => {
  // Feature: todo-list-life-dashboard
  // Validates: Requirements 13.4, 13.5
  // For any JSON-serializable value, set then get returns the same value (deep equal).
  test('set+get is a round-trip for any JSON-serializable primitive or object', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }).filter(k => k.trim().length > 0),
        fc.jsonValue(),
        (key, value) => {
          const storage = createMockLocalStorage();
          const svc = createStorageService(storage);
          svc.init();
          const setResult = svc.set(key, value);
          expect(setResult.ok).toBe(true);
          const getResult = svc.get(key);
          expect(getResult.ok).toBe(true);
          expect(getResult.value).toEqual(value);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property: StorageService.get returns { ok: false } when unavailable', () => {
  // Feature: todo-list-life-dashboard
  // Validates: Requirements 13.5
  // For any key, get always returns { ok: false } when isAvailable is false.
  test('get always returns ok: false when storage is not available', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        (key) => {
          const svc = createStorageService(createMockLocalStorage());
          // isAvailable is false (no init called)
          const result = svc.get(key);
          expect(result.ok).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property: StorageService.set returns { ok: false } when unavailable', () => {
  // Feature: todo-list-life-dashboard
  // Validates: Requirements 13.5
  // For any key+value, set always returns { ok: false } when isAvailable is false.
  test('set always returns ok: false when storage is not available', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        fc.jsonValue(),
        (key, value) => {
          const svc = createStorageService(createMockLocalStorage());
          const result = svc.set(key, value);
          expect(result.ok).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property: StorageService.remove leaves key absent from storage', () => {
  // Feature: todo-list-life-dashboard
  // Validates: Requirements 13.4, 13.5
  // After remove succeeds, get on the same key returns { ok: true, value: null }.
  test('after successful remove, get returns null for the same key', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }).filter(k => k.trim().length > 0),
        fc.jsonValue(),
        (key, value) => {
          const storage = createMockLocalStorage();
          const svc = createStorageService(storage);
          svc.init();
          svc.set(key, value);
          const removeResult = svc.remove(key);
          expect(removeResult.ok).toBe(true);
          const getResult = svc.get(key);
          expect(getResult.ok).toBe(true);
          expect(getResult.value).toBeNull();
        }
      ),
      { numRuns: 200 }
    );
  });
});
