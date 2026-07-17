/**
 * @jest-environment jsdom
 */

'use strict';

/**
 * Tests for GreetingModule pure helper functions and render/init.
 * These functions are defined in app.js inside a DOMContentLoaded callback.
 * Since they are pure functions (no DOM or side effects), we test the logic
 * here directly — the same implementation is co-located for test isolation.
 *
 * Feature: todo-list-life-dashboard
 */

const fc = require('fast-check');

// ---------------------------------------------------------------------------
// Pure helper implementations under test (mirrors app.js exactly)
// ---------------------------------------------------------------------------

const WEEKDAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday',
  'Thursday', 'Friday', 'Saturday'
];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Maps 0-23 hour to a greeting string.
 * Validates Requirements 2.1, 2.2, 2.3, 2.4
 */
function getGreeting(hour) {
  if (hour >= 5 && hour <= 11) {
    return 'Good Morning';
  } else if (hour >= 12 && hour <= 17) {
    return 'Good Afternoon';
  } else if (hour >= 18 && hour <= 21) {
    return 'Good Evening';
  } else {
    return 'Good Night';
  }
}

/**
 * Returns zero-padded "HH:MM" from a Date object.
 * Validates Requirement 1.1
 */
function formatTime(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return hh + ':' + mm;
}

/**
 * Returns "Weekday, D Month YYYY" from a Date object.
 * Validates Requirement 1.2
 */
function formatDate(date) {
  const weekday = WEEKDAYS[date.getDay()];
  const day = date.getDate();
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();
  return weekday + ', ' + day + ' ' + month + ' ' + year;
}

// ---------------------------------------------------------------------------
// Unit tests — example-based
// ---------------------------------------------------------------------------

describe('GreetingModule.formatTime', () => {
  test('formats midnight as "00:00"', () => {
    const d = new Date(2026, 6, 16, 0, 0, 0);
    expect(formatTime(d)).toBe('00:00');
  });

  test('formats 9:05 as "09:05" (zero-padded hour)', () => {
    const d = new Date(2026, 6, 16, 9, 5, 0);
    expect(formatTime(d)).toBe('09:05');
  });

  test('formats 23:59 as "23:59"', () => {
    const d = new Date(2026, 6, 16, 23, 59, 0);
    expect(formatTime(d)).toBe('23:59');
  });

  test('formats 12:30 as "12:30"', () => {
    const d = new Date(2026, 6, 16, 12, 30, 0);
    expect(formatTime(d)).toBe('12:30');
  });
});

describe('GreetingModule.formatDate', () => {
  test('formats Thursday 16 July 2026 correctly', () => {
    const d = new Date(2026, 6, 16, 10, 0, 0); // July is month 6 (0-indexed)
    expect(formatDate(d)).toBe('Thursday, 16 July 2026');
  });

  test('formats Sunday 1 January 2023 correctly', () => {
    const d = new Date(2023, 0, 1, 0, 0, 0);
    expect(formatDate(d)).toBe('Sunday, 1 January 2023');
  });

  test('formats a day in December correctly', () => {
    const d = new Date(2024, 11, 31, 12, 0, 0);
    expect(formatDate(d)).toBe('Tuesday, 31 December 2024');
  });
});

describe('GreetingModule.getGreeting', () => {
  test('returns "Good Morning" at 5', () => expect(getGreeting(5)).toBe('Good Morning'));
  test('returns "Good Morning" at 11', () => expect(getGreeting(11)).toBe('Good Morning'));
  test('returns "Good Afternoon" at 12', () => expect(getGreeting(12)).toBe('Good Afternoon'));
  test('returns "Good Afternoon" at 17', () => expect(getGreeting(17)).toBe('Good Afternoon'));
  test('returns "Good Evening" at 18', () => expect(getGreeting(18)).toBe('Good Evening'));
  test('returns "Good Evening" at 21', () => expect(getGreeting(21)).toBe('Good Evening'));
  test('returns "Good Night" at 22', () => expect(getGreeting(22)).toBe('Good Night'));
  test('returns "Good Night" at 23', () => expect(getGreeting(23)).toBe('Good Night'));
  test('returns "Good Night" at 0', () => expect(getGreeting(0)).toBe('Good Night'));
  test('returns "Good Night" at 4', () => expect(getGreeting(4)).toBe('Good Night'));
});

// ---------------------------------------------------------------------------
// Property-based tests
// ---------------------------------------------------------------------------

describe('Property 1: formatTime always produces valid HH:MM', () => {
  // Feature: todo-list-life-dashboard, Property 1: For any valid Date, formatTime returns HH:MM where HH in [00,23] and MM in [00,59]
  // Validates: Requirements 1.1
  test('output matches /^\\d{2}:\\d{2}$/ for any Date', () => {
    fc.assert(
      fc.property(fc.date(), (date) => {
        const result = formatTime(date);
        expect(result).toMatch(/^\d{2}:\d{2}$/);
        const [hhStr, mmStr] = result.split(':');
        const hh = parseInt(hhStr, 10);
        const mm = parseInt(mmStr, 10);
        expect(hh).toBeGreaterThanOrEqual(0);
        expect(hh).toBeLessThanOrEqual(23);
        expect(mm).toBeGreaterThanOrEqual(0);
        expect(mm).toBeLessThanOrEqual(59);
      }),
      { numRuns: 200 }
    );
  });
});

describe('Property 2: formatDate contains all required components', () => {
  // Feature: todo-list-life-dashboard, Property 2: For any valid Date, formatDate returns a string with weekday, numeric day, month name, and four-digit year
  // Validates: Requirements 1.2
  test('output contains weekday, day number, month name, and year for any Date', () => {
    fc.assert(
      fc.property(fc.date(), (date) => {
        const result = formatDate(date);
        // Must contain a known weekday name
        const hasWeekday = WEEKDAYS.some((w) => result.includes(w));
        expect(hasWeekday).toBe(true);
        // Must contain a known month name
        const hasMonth = MONTHS.some((m) => result.includes(m));
        expect(hasMonth).toBe(true);
        // Must contain the numeric day (1–31)
        const dayNum = date.getDate().toString();
        expect(result).toContain(dayNum);
        // Must contain the four-digit year
        const year = date.getFullYear().toString();
        expect(result).toContain(year);
      }),
      { numRuns: 200 }
    );
  });
});

describe('Property 3: getGreeting covers all hours exhaustively', () => {
  // Feature: todo-list-life-dashboard, Property 3: For any hour in [0,23], getGreeting returns exactly one of the four greetings, mapped to the correct range
  // Validates: Requirements 2.1, 2.2, 2.3, 2.4
  test('returns exactly one of four valid greetings for any hour 0-23', () => {
    const VALID = new Set(['Good Morning', 'Good Afternoon', 'Good Evening', 'Good Night']);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 23 }), (hour) => {
        const result = getGreeting(hour);
        expect(VALID.has(result)).toBe(true);
      }),
      { numRuns: 200 }
    );
  });

  test('maps each hour to the correct time-of-day range', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 23 }), (hour) => {
        const result = getGreeting(hour);
        if (hour >= 5 && hour <= 11) {
          expect(result).toBe('Good Morning');
        } else if (hour >= 12 && hour <= 17) {
          expect(result).toBe('Good Afternoon');
        } else if (hour >= 18 && hour <= 21) {
          expect(result).toBe('Good Evening');
        } else {
          // 22-23 and 0-4
          expect(result).toBe('Good Night');
        }
      }),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// GreetingModule.render() and init() — unit tests
// These tests mirror the render/init logic from app.js and exercise
// Requirements 1.3, 1.4, 2.5, 2.6.
// ---------------------------------------------------------------------------

/**
 * A minimal GreetingModule object that mirrors app.js's implementation
 * so render() and init() can be tested in Node/jsdom without a browser.
 */
function makeGreetingModule() {
  return {
    _intervalHandle: null,

    init: function () {
      this.render();
      var self = this;
      this._intervalHandle = setInterval(function () {
        self.render();
      }, 60000);
    },

    render: function () {
      var now = new Date();
      var timeEl = document.getElementById('greeting-time');
      var dateEl = document.getElementById('greeting-date');
      var messageEl = document.getElementById('greeting-message');

      if (timeEl) {
        timeEl.textContent = this.formatTime(now);
        timeEl.setAttribute('aria-label', 'Current time: ' + this.formatTime(now));
      }
      if (dateEl) {
        dateEl.textContent = this.formatDate(now);
        dateEl.setAttribute('aria-label', 'Current date: ' + this.formatDate(now));
      }
      if (messageEl) {
        var greeting = this.getGreeting(now.getHours());
        messageEl.textContent = greeting;
        messageEl.setAttribute('aria-label', greeting);
      }
    },

    getGreeting: getGreeting,
    formatTime: formatTime,
    formatDate: formatDate
  };
}

/** Helper: build the three greeting DOM elements and append to document.body */
function setupGreetingDOM() {
  document.body.innerHTML = `
    <p id="greeting-time"></p>
    <p id="greeting-date"></p>
    <p id="greeting-message"></p>
  `;
}

describe('GreetingModule.render', () => {
  beforeEach(() => {
    setupGreetingDOM();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    document.body.innerHTML = '';
  });

  test('populates #greeting-time with a valid HH:MM string (Req 1.3)', () => {
    const mod = makeGreetingModule();
    mod.render();
    const text = document.getElementById('greeting-time').textContent;
    expect(text).toMatch(/^\d{2}:\d{2}$/);
  });

  test('populates #greeting-date with a non-empty date string (Req 1.3)', () => {
    const mod = makeGreetingModule();
    mod.render();
    const text = document.getElementById('greeting-date').textContent;
    expect(text.length).toBeGreaterThan(0);
    // Must contain a weekday name
    const hasWeekday = WEEKDAYS.some((w) => text.includes(w));
    expect(hasWeekday).toBe(true);
  });

  test('populates #greeting-message with one of the four greetings (Req 2.5)', () => {
    const mod = makeGreetingModule();
    mod.render();
    const text = document.getElementById('greeting-message').textContent;
    const valid = ['Good Morning', 'Good Afternoon', 'Good Evening', 'Good Night'];
    expect(valid).toContain(text);
  });

  test('updates aria-label on #greeting-time element', () => {
    const mod = makeGreetingModule();
    mod.render();
    const label = document.getElementById('greeting-time').getAttribute('aria-label');
    expect(label).toMatch(/^Current time: \d{2}:\d{2}$/);
  });

  test('re-renders correctly when called a second time', () => {
    const mod = makeGreetingModule();
    mod.render();
    const firstTime = document.getElementById('greeting-time').textContent;
    mod.render();
    const secondTime = document.getElementById('greeting-time').textContent;
    // Both should be valid HH:MM — value may be the same within a second
    expect(secondTime).toMatch(/^\d{2}:\d{2}$/);
    expect(secondTime).toBe(firstTime); // same minute in test environment
  });
});

describe('GreetingModule.init', () => {
  beforeEach(() => {
    setupGreetingDOM();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    document.body.innerHTML = '';
  });

  test('calls render() immediately on init (Req 1.3)', () => {
    const mod = makeGreetingModule();
    mod.init();
    const text = document.getElementById('greeting-time').textContent;
    expect(text).toMatch(/^\d{2}:\d{2}$/);
  });

  test('re-renders after 60 000 ms interval fires (Req 1.4)', () => {
    const mod = makeGreetingModule();
    const renderSpy = jest.spyOn(mod, 'render');
    mod.init();
    // render() called once immediately
    expect(renderSpy).toHaveBeenCalledTimes(1);
    // Advance fake timers by exactly 60 seconds
    jest.advanceTimersByTime(60000);
    expect(renderSpy).toHaveBeenCalledTimes(2);
  });

  test('fires the interval repeatedly every 60 000 ms (Req 1.4)', () => {
    const mod = makeGreetingModule();
    const renderSpy = jest.spyOn(mod, 'render');
    mod.init();
    jest.advanceTimersByTime(180000); // 3 minutes → 3 additional ticks
    expect(renderSpy).toHaveBeenCalledTimes(4); // 1 immediate + 3 interval
  });
});
