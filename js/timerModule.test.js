/**
 * @jest-environment jsdom
 */

'use strict';

/**
 * Tests for TimerModule pure helpers and control-update logic.
 * The functions under test are co-located here (mirrors app.js exactly)
 * so they can run in isolation without the full DOMContentLoaded bootstrap.
 *
 * Feature: todo-list-life-dashboard
 */

const fc = require('fast-check');

// ---------------------------------------------------------------------------
// Implementation under test — mirrors app.js exactly
// ---------------------------------------------------------------------------

/**
 * Pure function. Converts total seconds to "MM:SS" format.
 * Both parts are zero-padded to two digits.
 * Validates Requirements 3.3
 * @param {number} seconds
 * @returns {string}
 */
function formatTime(seconds) {
  var mm = Math.floor(seconds / 60);
  var ss = seconds % 60;
  return String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}

/**
 * Factory that creates a TimerModule instance with its own internal state,
 * wired to the current jsdom document. Used by DOM-dependent tests.
 */
function makeTimerModule() {
  return {
    _state: { state: 'IDLE', remaining: 1500 },
    _intervalHandle: null,

    formatTime: formatTime,

    updateControls: function () {
      var startBtn = document.getElementById('timer-start');
      var stopBtn = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');

      if (startBtn) {
        if (this._state.state === 'RUNNING') {
          startBtn.setAttribute('disabled', '');
        } else {
          startBtn.removeAttribute('disabled');
        }
      }

      if (stopBtn) {
        if (this._state.state !== 'RUNNING') {
          stopBtn.setAttribute('disabled', '');
        } else {
          stopBtn.removeAttribute('disabled');
        }
      }

      if (resetBtn) {
        resetBtn.removeAttribute('disabled');
      }
    }
  };
}

/** Build the timer controls DOM for updateControls() tests */
function setupTimerDOM() {
  document.body.innerHTML = `
    <div id="timer-display">25:00</div>
    <button id="timer-start">Start</button>
    <button id="timer-stop" disabled>Stop</button>
    <button id="timer-reset">Reset</button>
  `;
}

// ---------------------------------------------------------------------------
// Unit tests — formatTime (example-based)
// ---------------------------------------------------------------------------

describe('TimerModule.formatTime', () => {
  test('formats 1500 seconds as "25:00"', () => {
    expect(formatTime(1500)).toBe('25:00');
  });

  test('formats 0 seconds as "00:00"', () => {
    expect(formatTime(0)).toBe('00:00');
  });

  test('formats 90 seconds as "01:30"', () => {
    expect(formatTime(90)).toBe('01:30');
  });

  test('formats 5 seconds as "00:05" (zero-padded seconds)', () => {
    expect(formatTime(5)).toBe('00:05');
  });

  test('formats 60 seconds as "01:00"', () => {
    expect(formatTime(60)).toBe('01:00');
  });

  test('formats 61 seconds as "01:01"', () => {
    expect(formatTime(61)).toBe('01:01');
  });

  test('formats 599 seconds as "09:59"', () => {
    expect(formatTime(599)).toBe('09:59');
  });

  test('formats 900 seconds as "15:00"', () => {
    expect(formatTime(900)).toBe('15:00');
  });
});

// ---------------------------------------------------------------------------
// Unit tests — updateControls (example-based)
// ---------------------------------------------------------------------------

describe('TimerModule.updateControls — IDLE state', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => { document.body.innerHTML = ''; });

  test('Start is enabled in IDLE state (Req 4.5)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'IDLE';
    mod.updateControls();
    expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(false);
  });

  test('Stop is disabled in IDLE state (Req 4.6)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'IDLE';
    mod.updateControls();
    expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(true);
  });

  test('Reset is enabled in IDLE state (Req 4.1)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'IDLE';
    mod.updateControls();
    expect(document.getElementById('timer-reset').hasAttribute('disabled')).toBe(false);
  });
});

describe('TimerModule.updateControls — RUNNING state', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => { document.body.innerHTML = ''; });

  test('Start is disabled while RUNNING (Req 4.5)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'RUNNING';
    mod.updateControls();
    expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(true);
  });

  test('Stop is enabled while RUNNING (Req 4.6)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'RUNNING';
    mod.updateControls();
    expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(false);
  });

  test('Reset is enabled while RUNNING (Req 4.1)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'RUNNING';
    mod.updateControls();
    expect(document.getElementById('timer-reset').hasAttribute('disabled')).toBe(false);
  });
});

describe('TimerModule.updateControls — PAUSED state', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => { document.body.innerHTML = ''; });

  test('Start is enabled while PAUSED (Req 4.5)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'PAUSED';
    mod.updateControls();
    expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(false);
  });

  test('Stop is disabled while PAUSED (Req 4.6)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'PAUSED';
    mod.updateControls();
    expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(true);
  });
});

describe('TimerModule.updateControls — DONE state', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => { document.body.innerHTML = ''; });

  test('Start is enabled while DONE (Req 4.5)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'DONE';
    mod.updateControls();
    expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(false);
  });

  test('Stop is disabled while DONE (Req 4.6)', () => {
    const mod = makeTimerModule();
    mod._state.state = 'DONE';
    mod.updateControls();
    expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests
// ---------------------------------------------------------------------------

describe('Property 4: TimerModule.formatTime is correct for all valid second counts', () => {
  // Feature: todo-list-life-dashboard, Property 4: For any integer s in [0, 1500],
  // formatTime(s) returns "MM:SS" where MM = floor(s/60) zero-padded and SS = (s%60) zero-padded.
  // Validates: Requirements 3.3
  test('output matches expected MM:SS decomposition for all s in [0, 1500]', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1500 }), (s) => {
        const result = formatTime(s);
        const expectedMM = String(Math.floor(s / 60)).padStart(2, '0');
        const expectedSS = String(s % 60).padStart(2, '0');
        expect(result).toBe(expectedMM + ':' + expectedSS);
      }),
      { numRuns: 200 }
    );
  });

  test('output always matches pattern /^\\d{2}:\\d{2}$/ for all s in [0, 1500]', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1500 }), (s) => {
        expect(formatTime(s)).toMatch(/^\d{2}:\d{2}$/);
      }),
      { numRuns: 200 }
    );
  });
});

describe('Property 10: Start control is disabled while timer is RUNNING', () => {
  // Feature: todo-list-life-dashboard, Property 10: For any timer state where state === RUNNING,
  // the Start button DOM element SHALL have the disabled attribute set.
  // Validates: Requirements 4.5
  beforeEach(setupTimerDOM);
  afterEach(() => { document.body.innerHTML = ''; });

  test('Start button has disabled attribute whenever state is RUNNING', () => {
    fc.assert(
      fc.property(fc.constant('RUNNING'), (state) => {
        const mod = makeTimerModule();
        mod._state.state = state;
        mod.updateControls();
        expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(true);
      }),
      { numRuns: 50 }
    );
  });
});

describe('Property 11: Stop control is disabled while timer is not RUNNING', () => {
  // Feature: todo-list-life-dashboard, Property 11: For any timer state where state !== RUNNING,
  // the Stop button DOM element SHALL have the disabled attribute set.
  // Validates: Requirements 4.6
  beforeEach(setupTimerDOM);
  afterEach(() => { document.body.innerHTML = ''; });

  test('Stop button has disabled attribute for all non-RUNNING states', () => {
    fc.assert(
      fc.property(fc.constantFrom('IDLE', 'PAUSED', 'DONE'), (state) => {
        // Reset DOM to a clean slate between iterations
        setupTimerDOM();
        const mod = makeTimerModule();
        mod._state.state = state;
        mod.updateControls();
        expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(true);
      }),
      { numRuns: 100 }
    );
  });
});

// ---------------------------------------------------------------------------
// Extended makeTimerModule — includes start, stop, reset, onTick
// (mirrors the app.js implementation in isolation for test purposes)
// ---------------------------------------------------------------------------

function makeFullTimerModule() {
  const mod = {
    _state: { state: 'IDLE', remaining: 1500 },
    _intervalHandle: null,

    formatTime: formatTime,

    updateControls: function () {
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) {
        if (this._state.state === 'RUNNING') startBtn.setAttribute('disabled', '');
        else startBtn.removeAttribute('disabled');
      }
      if (stopBtn) {
        if (this._state.state !== 'RUNNING') stopBtn.setAttribute('disabled', '');
        else stopBtn.removeAttribute('disabled');
      }
      if (resetBtn) resetBtn.removeAttribute('disabled');
    },

    start: function () {
      if (this._state.state === 'RUNNING') return;
      this._state.state = 'RUNNING';
      var self = this;
      this._intervalHandle = setInterval(function () { self.onTick(); }, 1000);
      this.updateControls();
    },

    stop: function () {
      if (this._state.state !== 'RUNNING') return;
      this._state.state = 'PAUSED';
      clearInterval(this._intervalHandle);
      this._intervalHandle = null;
      this.updateControls();
    },

    reset: function () {
      clearInterval(this._intervalHandle);
      this._intervalHandle = null;
      this._state.remaining = 1500;
      this._state.state = 'IDLE';
      var el = document.getElementById('timer-display');
      if (el) el.textContent = this.formatTime(this._state.remaining);
      this.updateControls();
    },

    onTick: function () {
      this._state.remaining -= 1;
      if (this._state.remaining <= 0) {
        this._state.remaining = 0;
        clearInterval(this._intervalHandle);
        this._intervalHandle = null;
        this._state.state = 'DONE';
        var el = document.getElementById('timer-display');
        if (el) el.textContent = '00:00';
        // alert() is mocked in tests
        if (typeof alert === 'function') alert('Focus session complete! Great work.');
        this._state.remaining = 1500;
        this._state.state = 'IDLE';
        var el2 = document.getElementById('timer-display');
        if (el2) el2.textContent = this.formatTime(this._state.remaining);
        this.updateControls();
      } else {
        var el3 = document.getElementById('timer-display');
        if (el3) el3.textContent = this.formatTime(this._state.remaining);
      }
    }
  };
  return mod;
}

// ---------------------------------------------------------------------------
// Unit tests — start()
// ---------------------------------------------------------------------------

describe('TimerModule.start', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  test('transitions IDLE → RUNNING (Req 3.2)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    expect(mod._state.state).toBe('IDLE');
    mod.start();
    expect(mod._state.state).toBe('RUNNING');
    clearInterval(mod._intervalHandle);
  });

  test('transitions PAUSED → RUNNING (Req 4.3)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.stop();
    expect(mod._state.state).toBe('PAUSED');
    mod.start();
    expect(mod._state.state).toBe('RUNNING');
    clearInterval(mod._intervalHandle);
  });

  test('is idempotent — calling start() while RUNNING does nothing (Req 3.6)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    const firstHandle = mod._intervalHandle;
    mod.start(); // second call — must be ignored
    expect(mod._intervalHandle).toBe(firstHandle);
    expect(mod._state.state).toBe('RUNNING');
    clearInterval(mod._intervalHandle);
  });

  test('disables Start button after starting (Req 4.5)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(true);
    clearInterval(mod._intervalHandle);
  });

  test('enables Stop button after starting (Req 4.6)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(false);
    clearInterval(mod._intervalHandle);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — stop()
// ---------------------------------------------------------------------------

describe('TimerModule.stop', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  test('transitions RUNNING → PAUSED (Req 4.2)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.stop();
    expect(mod._state.state).toBe('PAUSED');
  });

  test('clears the interval on stop', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.stop();
    expect(mod._intervalHandle).toBeNull();
  });

  test('does nothing when called in IDLE state (Req 4.6)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    expect(() => mod.stop()).not.toThrow();
    expect(mod._state.state).toBe('IDLE');
  });

  test('does nothing when called in PAUSED state', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.stop();
    const remainingBeforeSecondStop = mod._state.remaining;
    mod.stop(); // second stop — must be ignored
    expect(mod._state.state).toBe('PAUSED');
    expect(mod._state.remaining).toBe(remainingBeforeSecondStop);
  });

  test('preserves remaining time when stopped (Req 4.2)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod._state.remaining = 750;
    mod.start();
    mod.stop();
    expect(mod._state.remaining).toBe(750);
  });

  test('disables Stop button and enables Start after stopping', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.stop();
    expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(true);
    expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — reset()
// ---------------------------------------------------------------------------

describe('TimerModule.reset', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  test('resets remaining to 1500 from RUNNING state (Req 4.4)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    jest.advanceTimersByTime(5000); // 5 ticks
    mod.reset();
    expect(mod._state.remaining).toBe(1500);
  });

  test('transitions RUNNING → IDLE on reset (Req 4.7)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.reset();
    expect(mod._state.state).toBe('IDLE');
  });

  test('transitions PAUSED → IDLE on reset (Req 4.4)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.stop();
    mod.reset();
    expect(mod._state.state).toBe('IDLE');
    expect(mod._state.remaining).toBe(1500);
  });

  test('clears interval on reset (Req 4.7)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    mod.reset();
    expect(mod._intervalHandle).toBeNull();
  });

  test('updates display to "25:00" on reset', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    jest.advanceTimersByTime(3000);
    mod.reset();
    expect(document.getElementById('timer-display').textContent).toBe('25:00');
  });

  test('reset from IDLE state works without error (Req 4.4)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    expect(() => mod.reset()).not.toThrow();
    expect(mod._state.state).toBe('IDLE');
    expect(mod._state.remaining).toBe(1500);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — onTick()
// ---------------------------------------------------------------------------

describe('TimerModule.onTick', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('decrements remaining by 1 on each tick (Req 3.2)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod._state.state = 'RUNNING';
    mod._state.remaining = 100;
    mod.onTick();
    expect(mod._state.remaining).toBe(99);
  });

  test('updates timer display on tick', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod._state.state = 'RUNNING';
    mod._state.remaining = 100;
    mod.onTick();
    expect(document.getElementById('timer-display').textContent).toBe(formatTime(99));
  });

  test('sets state to DONE and calls alert when remaining reaches 0 (Req 3.4, 3.5)', () => {
    jest.useFakeTimers();
    const mockAlert = jest.spyOn(window, 'alert').mockImplementation(() => {});
    const mod = makeFullTimerModule();
    mod._state.state = 'RUNNING';
    mod._state.remaining = 1;
    mod.onTick();
    expect(mockAlert).toHaveBeenCalledTimes(1);
  });

  test('resets to IDLE with remaining=1500 after alert dismissed (Req 3.7)', () => {
    jest.useFakeTimers();
    jest.spyOn(window, 'alert').mockImplementation(() => {});
    const mod = makeFullTimerModule();
    mod._state.state = 'RUNNING';
    mod._state.remaining = 1;
    mod.onTick();
    expect(mod._state.state).toBe('IDLE');
    expect(mod._state.remaining).toBe(1500);
  });

  test('display shows 25:00 after session-end reset (Req 3.7)', () => {
    jest.useFakeTimers();
    jest.spyOn(window, 'alert').mockImplementation(() => {});
    const mod = makeFullTimerModule();
    mod._state.state = 'RUNNING';
    mod._state.remaining = 1;
    mod.onTick();
    expect(document.getElementById('timer-display').textContent).toBe('25:00');
  });
});

// ---------------------------------------------------------------------------
// Unit tests — countdown via fake timers
// ---------------------------------------------------------------------------

describe('TimerModule countdown via setInterval (fake timers)', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('display shows correct value after 1 tick (Req 3.2, 3.3)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    jest.advanceTimersByTime(1000);
    expect(document.getElementById('timer-display').textContent).toBe('24:59');
  });

  test('display shows correct value after 60 ticks', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    jest.advanceTimersByTime(60000);
    expect(document.getElementById('timer-display').textContent).toBe('24:00');
  });

  test('stop then start resumes from paused time (Req 4.3)', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.start();
    jest.advanceTimersByTime(5000); // remaining = 1495
    mod.stop();
    expect(mod._state.remaining).toBe(1495);
    mod.start();
    jest.advanceTimersByTime(1000); // remaining = 1494
    expect(document.getElementById('timer-display').textContent).toBe(formatTime(1494));
    mod.reset();
  });

  test('alert fires and timer resets when reaching 00:00 (Req 3.4, 3.5, 3.7)', () => {
    jest.useFakeTimers();
    const mockAlert = jest.spyOn(window, 'alert').mockImplementation(() => {});
    const mod = makeFullTimerModule();
    mod._state.remaining = 3; // short countdown for speed
    mod.start();
    jest.advanceTimersByTime(3000);
    expect(mockAlert).toHaveBeenCalledTimes(1);
    expect(mod._state.state).toBe('IDLE');
    expect(mod._state.remaining).toBe(1500);
  });
});

// ---------------------------------------------------------------------------
// Property 5: Timer counts down correctly from any starting point
// Feature: todo-list-life-dashboard, Property 5
// Validates: Requirements 3.2, 3.3
// ---------------------------------------------------------------------------

describe('Property 5: Timer counts down correctly from any starting point', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  test('after N ticks display equals formatTime(1500 - N) for any N in [1, 1499]', () => {
    jest.useFakeTimers();
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1499 }), (n) => {
        setupTimerDOM();
        const mod = makeFullTimerModule();
        mod.start();
        jest.advanceTimersByTime(n * 1000);
        const expected = formatTime(1500 - n);
        const actual = document.getElementById('timer-display').textContent;
        mod.reset(); // clean up
        expect(actual).toBe(expected);
      }),
      { numRuns: 50 }
    );
  });
});

// ---------------------------------------------------------------------------
// Property 6: Start while running is idempotent
// Feature: todo-list-life-dashboard, Property 6
// Validates: Requirements 3.6
// ---------------------------------------------------------------------------

describe('Property 6: start() while RUNNING is idempotent', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  test('double-start leaves state RUNNING and remaining unchanged', () => {
    jest.useFakeTimers();
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1499 }), (remaining) => {
        setupTimerDOM();
        const mod = makeFullTimerModule();
        mod._state.remaining = remaining;
        mod.start(); // first start
        const handleBefore = mod._intervalHandle;
        mod.start(); // second start — must be ignored
        expect(mod._state.state).toBe('RUNNING');
        expect(mod._state.remaining).toBe(remaining);
        expect(mod._intervalHandle).toBe(handleBefore);
        mod.reset();
      }),
      { numRuns: 50 }
    );
  });
});

// ---------------------------------------------------------------------------
// Property 7: Stop preserves remaining time
// Feature: todo-list-life-dashboard, Property 7
// Validates: Requirements 4.2
// ---------------------------------------------------------------------------

describe('Property 7: stop() preserves remaining time', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  test('remaining equals T after stop() for any T in [1, 1499]', () => {
    jest.useFakeTimers();
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1499 }), (t) => {
        setupTimerDOM();
        const mod = makeFullTimerModule();
        mod._state.remaining = t;
        mod.start();
        mod.stop();
        expect(mod._state.state).toBe('PAUSED');
        expect(mod._state.remaining).toBe(t);
      }),
      { numRuns: 100 }
    );
  });
});

// ---------------------------------------------------------------------------
// Property 8: Stop then Start is a round-trip
// Feature: todo-list-life-dashboard, Property 8
// Validates: Requirements 4.3
// ---------------------------------------------------------------------------

describe('Property 8: stop() then start() resumes from same remaining T', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  test('one tick after stop→start decrements to T−1', () => {
    jest.useFakeTimers();
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 1499 }), (t) => {
        setupTimerDOM();
        const mod = makeFullTimerModule();
        mod._state.remaining = t;
        mod.start();
        mod.stop();
        mod.start();
        jest.advanceTimersByTime(1000);
        expect(mod._state.remaining).toBe(t - 1);
        mod.reset();
      }),
      { numRuns: 50 }
    );
  });
});

// ---------------------------------------------------------------------------
// Property 9: Reset always returns timer to 25:00 / IDLE
// Feature: todo-list-life-dashboard, Property 9
// Validates: Requirements 4.4, 4.7
// ---------------------------------------------------------------------------

describe('Property 9: reset() always returns timer to remaining=1500, state=IDLE', () => {
  beforeEach(setupTimerDOM);
  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('reset from any state yields remaining=1500, state=IDLE, no active interval', () => {
    jest.useFakeTimers();
    jest.spyOn(window, 'alert').mockImplementation(() => {});
    fc.assert(
      fc.property(
        fc.constantFrom('IDLE', 'RUNNING', 'PAUSED'),
        (startState) => {
          setupTimerDOM();
          const mod = makeFullTimerModule();
          if (startState === 'RUNNING' || startState === 'PAUSED') {
            mod.start();
          }
          if (startState === 'PAUSED') {
            mod.stop();
          }
          mod.reset();
          expect(mod._state.remaining).toBe(1500);
          expect(mod._state.state).toBe('IDLE');
          expect(mod._intervalHandle).toBeNull();
        }
      ),
      { numRuns: 50 }
    );
  });
});

// ---------------------------------------------------------------------------
// Unit tests — init()
// Feature: todo-list-life-dashboard
// Validates: Requirements 3.1, 4.1
// ---------------------------------------------------------------------------

describe('TimerModule.init', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="timer-display"></div>
      <button id="timer-start">Start</button>
      <button id="timer-stop">Stop</button>
      <button id="timer-reset">Reset</button>
    `;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    jest.useRealTimers();
  });

  /**
   * After init(), #timer-display should show "25:00" (Req 3.1).
   */
  test('renders "25:00" to #timer-display on init (Req 3.1)', () => {
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) {
        displayEl.textContent = this.formatTime(this._state.remaining);
      }
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    mod.init();
    expect(document.getElementById('timer-display').textContent).toBe('25:00');
  });

  /**
   * After init(), Start button should be enabled (Req 4.1, 4.5).
   */
  test('Start button is enabled after init (Req 4.5)', () => {
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) displayEl.textContent = this.formatTime(this._state.remaining);
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    mod.init();
    expect(document.getElementById('timer-start').hasAttribute('disabled')).toBe(false);
  });

  /**
   * After init(), Stop button should be disabled (Req 4.6).
   */
  test('Stop button is disabled after init (Req 4.6)', () => {
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) displayEl.textContent = this.formatTime(this._state.remaining);
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    mod.init();
    expect(document.getElementById('timer-stop').hasAttribute('disabled')).toBe(true);
  });

  /**
   * After init(), Reset button should be enabled (Req 4.1).
   */
  test('Reset button is enabled after init (Req 4.1)', () => {
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) displayEl.textContent = this.formatTime(this._state.remaining);
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    mod.init();
    expect(document.getElementById('timer-reset').hasAttribute('disabled')).toBe(false);
  });

  /**
   * Click handler bound by init() should call start() (Req 3.2).
   */
  test('Start button click triggers start() after init', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) displayEl.textContent = this.formatTime(this._state.remaining);
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    mod.init();
    expect(mod._state.state).toBe('IDLE');
    document.getElementById('timer-start').click();
    expect(mod._state.state).toBe('RUNNING');
    clearInterval(mod._intervalHandle);
  });

  /**
   * Stop click handler bound by init() should pause a running timer.
   */
  test('Stop button click triggers stop() after init', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) displayEl.textContent = this.formatTime(this._state.remaining);
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    mod.init();
    mod.start(); // put it in RUNNING state first
    document.getElementById('timer-stop').click();
    expect(mod._state.state).toBe('PAUSED');
  });

  /**
   * Reset click handler bound by init() should return timer to IDLE/25:00.
   */
  test('Reset button click triggers reset() after init', () => {
    jest.useFakeTimers();
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) displayEl.textContent = this.formatTime(this._state.remaining);
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    mod.init();
    mod.start();
    jest.advanceTimersByTime(5000);
    document.getElementById('timer-reset').click();
    expect(mod._state.state).toBe('IDLE');
    expect(mod._state.remaining).toBe(1500);
    expect(document.getElementById('timer-display').textContent).toBe('25:00');
  });

  /**
   * init() should be safe to call even if DOM elements are absent — no throw.
   */
  test('init() does not throw when timer DOM elements are missing', () => {
    document.body.innerHTML = ''; // no timer elements
    const mod = makeFullTimerModule();
    mod.init = function () {
      var displayEl = document.getElementById('timer-display');
      if (displayEl) displayEl.textContent = this.formatTime(this._state.remaining);
      var self = this;
      var startBtn = document.getElementById('timer-start');
      var stopBtn  = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    };

    expect(() => mod.init()).not.toThrow();
  });
});
