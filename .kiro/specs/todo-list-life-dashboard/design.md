# Design Document: To-Do List Life Dashboard

## Overview

The To-Do List Life Dashboard is a single-page, client-side web application with zero runtime dependencies. It combines four functional panels — Greeting, Focus Timer, To-Do List, and Quick Links — into one cohesive productivity hub. All state lives in `localStorage`; there is no backend, build step, or framework involved.

The design follows a vanilla JavaScript module pattern: one HTML file wires up the DOM skeleton, one CSS file handles all presentation, and one JS file contains all logic organized as self-contained module objects. Communication between modules happens through DOM events and direct function calls; there is no virtual DOM or reactive framework.

---

## Architecture

The application is structured as three files plus a stateless asset layer:

```
project-root/
├── index.html          ← single HTML entry point
├── css/
│   └── style.css       ← all styling
└── js/
    └── app.js          ← all application logic
```

`app.js` is divided into clearly separated internal modules initialized in a `DOMContentLoaded` handler:

```
app.js
├── StorageService      ← localStorage wrapper with error handling
├── GreetingModule      ← time/date/greeting display + interval
├── TimerModule         ← Pomodoro countdown, state machine
├── TodoModule          ← task CRUD, local state, DOM rendering
└── LinksModule         ← quick-link CRUD, local state, DOM rendering
```

No module imports another via ES module syntax (no `import`/`export`). All modules are plain objects (IIFEs or const object literals) scoped inside the top-level `DOMContentLoaded` callback. They communicate through direct method calls and the shared `StorageService`.

### Initialization sequence

```mermaid
sequenceDiagram
    participant B as Browser
    participant H as index.html
    participant J as app.js
    B->>H: parse HTML
    H->>J: load script (defer)
    J->>J: DOMContentLoaded fires
    J->>StorageService: init (detect availability)
    J->>GreetingModule: init (render + start interval)
    J->>TimerModule: init (render 25:00, bind controls)
    J->>TodoModule: init (load from storage, render)
    J->>LinksModule: init (load from storage, render)
```

---

## Components and Interfaces

### StorageService

Wraps `localStorage` with a try/catch layer so every caller gets a consistent result object instead of an uncaught exception.

```js
StorageService = {
  isAvailable: Boolean,           // set once on init
  get(key): { ok, value, error }  // returns null value on miss or failure
  set(key, value): { ok, error }  // serializes to JSON
  remove(key): { ok, error }
}
```

All other modules call `StorageService.get` / `StorageService.set` exclusively. They never call `localStorage` directly.

---

### GreetingModule

Responsible for the Greeting Panel: time, date, and greeting text.

**Internal state:** a single `setInterval` handle.

**Public interface:**
```js
GreetingModule = {
  init()          // render immediately, start 60-second interval
  render()        // update all three display elements
  getGreeting(hour: number): string  // pure function, 0-23 → greeting string
  formatTime(date: Date): string     // pure function → "HH:MM"
  formatDate(date: Date): string     // pure function → "Weekday, D Month YYYY"
}
```

The interval fires every 60 000 ms. On each tick `render()` is called, which reads `new Date()` and updates the DOM elements for time, date, and greeting.

---

### TimerModule

Implements the Pomodoro countdown as an explicit state machine.

**States:** `IDLE` | `RUNNING` | `PAUSED` | `DONE`

**Transitions:**
```mermaid
stateDiagram-v2
    [*] --> IDLE: init
    IDLE --> RUNNING: Start pressed
    RUNNING --> PAUSED: Stop pressed
    RUNNING --> IDLE: Reset pressed
    RUNNING --> DONE: reaches 00:00
    PAUSED --> RUNNING: Start pressed
    PAUSED --> IDLE: Reset pressed
    DONE --> IDLE: alert dismissed / Reset pressed
```

**Internal state:**
```js
{ state: 'IDLE' | 'RUNNING' | 'PAUSED' | 'DONE', remaining: number /* seconds */ }
```

`remaining` starts at 1500 (25 × 60). The `setInterval` handle is stored as a module-level variable and cleared on Stop/Reset/Done.

**Public interface:**
```js
TimerModule = {
  init()
  start()
  stop()
  reset()
  formatTime(seconds: number): string   // pure function → "MM:SS"
  updateControls()                      // sync button disabled states to current state
  onTick()                              // decrements remaining, checks for 00:00
}
```

Alert: when `remaining` reaches 0 the module calls `alert()` (native browser dialog). This satisfies both the audible (browser default) and visual (blocks UI) requirement, and works in all target browsers without any library.

---

### TodoModule

Manages the task list with full CRUD.

**Task shape:**
```js
{
  id: string,        // crypto.randomUUID() or Date.now().toString()
  text: string,      // trimmed, max 500 chars
  done: boolean
}
```

**Internal state:** `tasks: Task[]` — the authoritative in-memory array.

**Storage key:** `tasks_dashboard` (satisfies `tasks_` prefix requirement)

**Public interface:**
```js
TodoModule = {
  init()
  addTask(rawText: string): { ok, error }
  editTask(id: string, rawText: string): { ok, error }
  toggleTask(id: string): { ok, error }
  deleteTask(id: string): { ok, error }
  renderAll()
  renderTask(task: Task): HTMLElement
  loadFromStorage(): Task[]
  saveToStorage(): { ok, error }
  setEditMode(id: string | null)    // null exits edit mode
}
```

**Single-edit-mode:** the module tracks `editingId: string | null`. Calling `setEditMode(id)` with a new id saves any pending text for the previous editing task (or discards it, per spec), then enters edit mode on the new task.

**Rendering approach:** `renderAll()` does a full re-render of the task list container (`innerHTML` cleared, then each task appended). This avoids incremental DOM diffing complexity while remaining fast for typical list sizes (< 200 tasks).

---

### LinksModule

Manages the quick-links collection.

**Link shape:**
```js
{
  id: string,
  label: string,   // 1-100 chars
  url: string      // 1-2048 chars, must begin with http:// or https://
}
```

**Internal state:** `links: Link[]` — max 20 entries enforced on add.

**Storage key:** `links_dashboard` (satisfies `links_` prefix requirement)

**Public interface:**
```js
LinksModule = {
  init()
  addLink(label: string, url: string): { ok, error }
  deleteLink(id: string): { ok, error }
  renderAll()
  renderLink(link: Link): HTMLElement
  loadFromStorage(): Link[]
  saveToStorage(): { ok, error }
  validateUrl(url: string): boolean  // pure function
  validateLabel(label: string): boolean  // pure function
}
```

Clicking a link button calls `window.open(url, '_blank', 'noopener,noreferrer')`. If the stored URL does not begin with `http://` or `https://`, the button is rendered `disabled` with a visual flag class.

---

## Data Models

### Task

| Field | Type    | Constraints                          |
|-------|---------|--------------------------------------|
| `id`  | string  | unique, generated on creation        |
| `text`| string  | 1–500 chars after trim               |
| `done`| boolean | defaults to `false`                  |

**Storage format:** JSON array of Task objects, stored under key `tasks_dashboard`.

```json
[
  { "id": "1720000000000", "text": "Write design doc", "done": false },
  { "id": "1720000000001", "text": "Review requirements", "done": true }
]
```

### Link

| Field   | Type   | Constraints                                    |
|---------|--------|------------------------------------------------|
| `id`    | string | unique, generated on creation                  |
| `label` | string | 1–100 chars                                    |
| `url`   | string | 1–2048 chars, must begin with http:// or https://|

**Storage format:** JSON array of Link objects, stored under key `links_dashboard`. Maximum 20 entries.

```json
[
  { "id": "1720000000002", "label": "GitHub", "url": "https://github.com" }
]
```

### Storage Key Inventory

| Key                  | Owner        | Description              |
|----------------------|--------------|--------------------------|
| `tasks_dashboard`    | TodoModule   | Serialized Task[]        |
| `links_dashboard`    | LinksModule  | Serialized Link[]        |

Both keys use the required prefixes (`tasks_` and `links_`) and will not collide with other applications.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Time formatting produces valid 24-hour HH:MM strings

*For any* valid JavaScript `Date` object, `GreetingModule.formatTime(date)` SHALL return a string that exactly matches the pattern `HH:MM` where HH is a zero-padded integer in [00, 23] and MM is a zero-padded integer in [00, 59].

**Validates: Requirements 1.1**

---

### Property 2: Date formatting includes all required components

*For any* valid JavaScript `Date` object, `GreetingModule.formatDate(date)` SHALL return a string that contains a day-of-week name, a numeric day, a month name, and a four-digit year.

**Validates: Requirements 1.2**

---

### Property 3: Greeting function covers all hours exhaustively

*For any* integer hour in [0, 23], `GreetingModule.getGreeting(hour)` SHALL return exactly one of {"Good Morning", "Good Afternoon", "Good Evening", "Good Night"}, and the returned greeting SHALL correspond to the correct time-of-day range (05–11 → Morning, 12–17 → Afternoon, 18–21 → Evening, 22–23 and 00–04 → Night).

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

---

### Property 4: Timer MM:SS formatter is correct for all valid second counts

*For any* integer `s` in [0, 1500], `TimerModule.formatTime(s)` SHALL return a string matching `MM:SS` where MM is `Math.floor(s / 60)` zero-padded to two digits and SS is `(s % 60)` zero-padded to two digits.

**Validates: Requirements 3.3**

---

### Property 5: Timer counts down correctly from any starting point

*For any* integer `N` in [1, 1499], after the timer starts from 1500 seconds remaining and N interval ticks fire, the displayed time SHALL equal `TimerModule.formatTime(1500 - N)`.

**Validates: Requirements 3.2, 3.3**

---

### Property 6: Start while running is idempotent

*For any* timer state where `state === RUNNING` and remaining time `T`, calling `TimerModule.start()` SHALL leave `state` as `RUNNING` and `remaining` unchanged at `T` (no second interval is created).

**Validates: Requirements 3.6**

---

### Property 7: Stop preserves remaining time

*For any* timer state where `state === RUNNING` and remaining time `T` (1 ≤ T ≤ 1499), calling `TimerModule.stop()` SHALL transition state to `PAUSED` and SHALL preserve `remaining` as exactly `T`.

**Validates: Requirements 4.2**

---

### Property 8: Stop then Start is a round-trip

*For any* remaining time `T` (1 ≤ T ≤ 1499), calling `TimerModule.stop()` then `TimerModule.start()` SHALL resume counting down from the same `T` (i.e., the next tick decrements to T − 1).

**Validates: Requirements 4.3**

---

### Property 9: Reset always returns timer to 25:00

*For any* timer state (IDLE, RUNNING, PAUSED, or DONE), calling `TimerModule.reset()` SHALL set `remaining` to 1500 and `state` to `IDLE`, with no active countdown interval.

**Validates: Requirements 4.4, 4.7**

---

### Property 10: Start control is disabled while timer is running

*For any* timer state where `state === RUNNING`, the Start button DOM element SHALL have the `disabled` attribute set.

**Validates: Requirements 4.5**

---

### Property 11: Stop control is disabled while timer is not running

*For any* timer state where `state !== RUNNING`, the Stop button DOM element SHALL have the `disabled` attribute set.

**Validates: Requirements 4.6**

---

### Property 12: Adding any valid task trims and stores it

*For any* non-empty, non-whitespace-only string `s` of length ≤ 500 characters, calling `TodoModule.addTask(s)` SHALL result in a task with `text === s.trim()` appearing in both the in-memory task array and in `localStorage` under the `tasks_dashboard` key.

**Validates: Requirements 5.2, 9.4, 9.6**

---

### Property 13: Whitespace-only task inputs are rejected

*For any* string composed entirely of whitespace characters (including the empty string), calling `TodoModule.addTask(s)` SHALL not increase the length of the task array and SHALL not write a new task to storage.

**Validates: Requirements 5.3**

---

### Property 14: Edit pre-populates with the current task description

*For any* task with description `text`, entering edit mode for that task SHALL populate the edit input field with the value exactly equal to `text`.

**Validates: Requirements 6.2**

---

### Property 15: Only one task is in edit mode at a time

*For any* two distinct tasks A and B, if A is in edit mode and `setEditMode(B.id)` is called, task A SHALL return to display mode (with its original saved description restored) and task B SHALL enter edit mode.

**Validates: Requirements 6.3**

---

### Property 16: Confirming a valid edit updates the task description

*For any* task and any non-empty, non-whitespace-only string `s`, confirming an edit with input value `s` SHALL update the task's `text` to `s.trim()` in both memory and storage.

**Validates: Requirements 6.4, 6.7**

---

### Property 17: Canceling an edit restores the original description

*For any* task with description `original`, entering edit mode, modifying the input to any value, then canceling SHALL result in the task's displayed and stored description remaining equal to `original`.

**Validates: Requirements 6.6**

---

### Property 18: Completion toggle is a round-trip

*For any* task with completion state `done`, calling `toggleTask(id)` twice SHALL return `done` to its original value, and both intermediate and final states SHALL be reflected in storage.

**Validates: Requirements 7.2, 7.3, 7.6**

---

### Property 19: Done tasks receive strikethrough visual; not-done tasks do not

*For any* task, when its `done` state is `true`, its rendered DOM element SHALL have the strikethrough CSS class applied; when `done` is `false`, the strikethrough CSS class SHALL be absent.

**Validates: Requirements 7.4, 7.5**

---

### Property 20: Deleting a task removes it from memory and storage

*For any* task in the task array, calling `TodoModule.deleteTask(id)` SHALL result in no task with that `id` existing in the in-memory array or in the `localStorage` value for `tasks_dashboard`.

**Validates: Requirements 8.2, 8.3**

---

### Property 21: Loading tasks from storage is a round-trip

*For any* serialized task collection written to `localStorage` under `tasks_dashboard`, calling `TodoModule.loadFromStorage()` SHALL return an in-memory array whose tasks have identical `id`, `text`, and `done` values in the same order.

**Validates: Requirements 9.1**

---

### Property 22: Task storage always uses the tasks_ prefixed key

*For any* task operation (add, edit, toggle, delete), all `localStorage` reads and writes performed by `TodoModule` SHALL use keys that begin with the prefix `tasks_`.

**Validates: Requirements 9.6, 13.4**

---

### Property 23: Adding a valid link stores it with unchanged label and URL

*For any* label of 1–100 characters and URL of 1–2048 characters beginning with `http://` or `https://`, calling `LinksModule.addLink(label, url)` SHALL add a link to the collection with `link.label === label` and `link.url === url` (values stored without modification).

**Validates: Requirements 10.2, 11.3**

---

### Property 24: Invalid link inputs are rejected

*For any* input pair `(label, url)` where `label` is empty, `url` is empty, or `url` does not begin with `http://` or `https://`, calling `LinksModule.addLink(label, url)` SHALL not increase the length of the link collection.

**Validates: Requirements 10.3**

---

### Property 25: Deleting a link removes it from memory and storage

*For any* link in the link collection, calling `LinksModule.deleteLink(id)` SHALL result in no link with that `id` existing in memory or in `localStorage` under `links_dashboard`.

**Validates: Requirements 10.5, 10.6**

---

### Property 26: Link buttons display the exact label

*For any* link with `label`, the rendered button's text content SHALL equal `label` exactly.

**Validates: Requirements 11.1**

---

### Property 27: Buttons for invalid URLs are disabled

*For any* link whose `url` does not begin with `http://` or `https://`, the rendered button SHALL have the `disabled` attribute set.

**Validates: Requirements 11.4**

---

### Property 28: Loading links from storage preserves order and count (max 20)

*For any* link collection of size `n` serialized to `localStorage` under `links_dashboard`, calling `LinksModule.loadFromStorage()` SHALL return at most 20 links in the same order as stored.

**Validates: Requirements 12.1**

---

### Property 29: Link storage always uses the links_ prefixed key

*For any* link operation (add, delete), all `localStorage` reads and writes performed by `LinksModule` SHALL use keys that begin with the prefix `links_`.

**Validates: Requirements 12.6, 13.4**

---

## Error Handling

### Storage unavailability

`StorageService.init()` checks whether `localStorage` is available by performing a test write/read/delete inside a try/catch. If that fails, `isAvailable` is set to `false`. Every subsequent call to `set` or `get` returns `{ ok: false, error: 'Storage unavailable' }` immediately without attempting a real operation.

The calling module checks the return value and, if `ok === false`, displays an inline error banner and keeps its in-memory state unchanged — matching the spec requirement to "preserve all in-memory data for the current session without crashing."

### Quota exceeded

`StorageService.set()` catches `DOMException` (including `QuotaExceededError`) and returns `{ ok: false, error: 'Storage quota exceeded' }`. The caller shows the error and rolls back or refuses the pending operation.

### Error display pattern

Each module exposes a `showError(message)` helper that writes to a dedicated `<div aria-live="polite" class="error-banner">` element in its panel. The banner is visually distinct (e.g., red background, warning icon). A dismiss button clears it.

### Storage operation failure per module

| Operation                | On failure behavior                                              |
|--------------------------|------------------------------------------------------------------|
| TodoModule.addTask       | Do not add task to array or DOM; show error banner               |
| TodoModule.editTask      | Do not apply description update; show error banner               |
| TodoModule.toggleTask    | Roll back `done` to previous value; re-render task; show error   |
| TodoModule.deleteTask    | Keep task in array and DOM; show error banner                    |
| LinksModule.addLink      | Do not add link to array or DOM; show error banner               |
| LinksModule.deleteLink   | Keep link in array and DOM; show error banner                    |
| Load on init (both)      | Treat as empty collection; show persistent error banner          |

---

## Testing Strategy

### Dual-testing approach

The test suite combines example-based unit tests (for concrete scenarios, edge cases, and error conditions) with property-based tests (for universal behavioral guarantees across generated input spaces).

Property-based tests use [fast-check](https://fast-check.dev/) — a mature, well-maintained PBT library for JavaScript with no runtime dependency. Each property test runs a minimum of 100 iterations (fast-check default is 100; increase with `{ numRuns: 200 }` for complex generators).

Each property test is tagged with a comment referencing its design property:
```
// Feature: todo-list-life-dashboard, Property N: <property text>
```

### Unit test scope (example-based)

- **Initialization smoke tests**: panels render, controls present, storage not crashing
- **Timer boundary**: reaches 00:00, alert fires, state resets to IDLE
- **Storage error paths**: `StorageService` returns `{ ok: false }`, each module rolls back or refuses correctly
- **Edit cancel**: input is cleared, original text restored
- **Empty state**: last task deleted → "No tasks yet" visible
- **Link navigation**: `window.open` called with correct URL and `_blank` target
- **Timer interval**: fake timers advance 60 s, greeting updates; fake timers advance 1 s, timer decrements

### Property test scope

Each correctness property (Properties 1–29 above) maps to one property-based test:

| Property | Generator(s) | What is verified |
|----------|-------------|-----------------|
| 1 | `fc.date()` | `formatTime` output matches `/^\d{2}:\d{2}$/`, values in range |
| 2 | `fc.date()` | `formatDate` output contains weekday, day, month, year |
| 3 | `fc.integer({ min: 0, max: 23 })` | `getGreeting` returns correct greeting for every hour |
| 4 | `fc.integer({ min: 0, max: 1500 })` | `formatTime` produces correct MM:SS decomposition |
| 5 | `fc.integer({ min: 1, max: 1499 })` | Timer state after N ticks shows 1500 − N formatted |
| 6 | Running timer state | Double-start leaves state unchanged |
| 7 | `fc.integer({ min: 1, max: 1499 })` | Stop preserves `remaining === T` |
| 8 | `fc.integer({ min: 1, max: 1499 })` | Stop→Start resumes from T |
| 9 | Any timer state enum | Reset always yields remaining=1500, state=IDLE |
| 10 | Running timer state | Start button has `disabled` attribute |
| 11 | Non-running timer states | Stop button has `disabled` attribute |
| 12 | `fc.string({ minLength: 1, maxLength: 500 })` filtered non-whitespace | addTask round-trip via storage |
| 13 | `fc.stringOf(fc.constantFrom(' ','\t','\n'))` | addTask rejects whitespace-only |
| 14 | Any task with any text | Edit input pre-populated correctly |
| 15 | Two distinct task objects | Single-edit-mode invariant |
| 16 | Task + valid edit string | Confirmed edit updates text |
| 17 | Task + any edit string | Canceled edit restores original |
| 18 | Task with any `done` state | Double-toggle restores original state |
| 19 | Task with any `done` state | Strikethrough class presence matches `done` |
| 20 | Task array + task ID | deleteTask removes from memory and storage |
| 21 | Array of task objects | loadFromStorage round-trip |
| 22 | Any task operation | Storage key begins with `tasks_` |
| 23 | Valid label + valid URL string | addLink stores without modification |
| 24 | Invalid (label, URL) pairs | addLink rejects, length unchanged |
| 25 | Link collection + link ID | deleteLink removes from memory and storage |
| 26 | Link with any valid label | Button text equals label |
| 27 | URLs not starting with http(s) | Button is disabled |
| 28 | Link array of any size (0–30) | loadFromStorage returns ≤ 20 in original order |
| 29 | Any link operation | Storage key begins with `links_` |

### Browser compatibility

The code relies only on APIs available in all target browsers (Chrome, Firefox, Edge, Safari latest stable):
- `localStorage` (universal)
- `setInterval` / `clearInterval` (universal)
- `Date` (universal)
- `crypto.randomUUID()` (available in all target browsers since 2021; fallback: `Date.now().toString() + Math.random()`)
- `window.open` with `noopener,noreferrer` (universal)
- Native `alert()` for timer completion (universal)

No polyfills, transpilation, or build tools are required.

### Accessibility notes

- All interactive controls (`<button>`, `<input>`) receive appropriate `aria-label` or visible labels.
- The error banner uses `aria-live="polite"` so screen readers announce errors.
- Timer display uses `aria-live="off"` (seconds ticking would be noisy) with an `aria-label` updated on state changes.
- Completion toggle is a `<input type="checkbox">` with an associated `<label>` for screen reader support.
