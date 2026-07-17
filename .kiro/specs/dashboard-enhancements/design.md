# Design Document: Dashboard Enhancements

## Overview

This document describes the technical design for five incremental enhancements to the existing
To-Do List Life Dashboard — a zero-dependency, single-page application built with plain
HTML/CSS/vanilla JavaScript. All state is persisted through the browser's localStorage API, and
every localStorage interaction goes exclusively through `StorageService`.

The five enhancements are:

| # | Feature | New Storage Key | Primary Module |
|---|---------|-----------------|----------------|
| 14 | Light / Dark Mode Toggle | `theme_dashboard` | ThemeModule (new inline `<script>`) |
| 15 | Custom User Name in Greeting | `user_name_dashboard` | GreetingModule |
| 16 | Configurable Pomodoro Duration | `timer_duration_dashboard` | TimerModule |
| 17 | Prevent Duplicate Tasks | — | TodoModule |
| 18 | Sort Tasks | `tasks_sort_dashboard` | TodoModule |

### Architectural Constraints (unchanged)

- **No build system, no ES modules, no external runtime dependencies** — the app is a single
  `index.html` loading one CSS file and one JS file.
- All modules are plain objects declared inside a single `DOMContentLoaded` callback in
  `js/app.js`.
- `StorageService` is the **only code that touches `localStorage`**.
- The page initialisation sequence is:
  1. Inline `<script>` in `<head>` runs (theme bootstrap — new).
  2. `<link>` loads `css/style.css`.
  3. `DOMContentLoaded` fires → `app.js` modules bootstrap.

---

## Architecture

### Theme Application Timing

The most critical constraint for dark mode is **preventing a flash of the wrong theme** (FOIT).
Because `DOMContentLoaded` fires after the first paint in some browsers, the theme class must be
applied in a **synchronous inline `<script>` in `<head>`**, before `<body>` is parsed.

```
Browser parses <head>
  → Inline <script> runs synchronously:
       reads localStorage["theme_dashboard"]
       sets document.documentElement.dataset.theme = "dark" | "light"
  → <link> loads style.css (already has CSS custom-property definitions
       that respond to [data-theme="dark"] on <html>)
Browser paints first frame — already in the correct theme
  → <body> content renders
  → DOMContentLoaded fires → app.js bootstraps ThemeModule, wires the toggle button
```

### CSS Custom Properties Layer

All colour tokens are declared as CSS custom properties on `:root` (light theme defaults),
overridden when `html[data-theme="dark"]` is present. No JavaScript touches colour values
directly.

```
:root                           ← light theme tokens
html[data-theme="dark"]         ← dark theme token overrides
```

### Module Dependency Map (after enhancements)

```
app.js (DOMContentLoaded)
├── StorageService.init()
├── ThemeModule.init()          ← NEW: wires toggle button, reads current data-theme
├── GreetingModule.init()       ← MODIFIED: adds name input, builds personalised greeting
├── TimerModule.init()          ← MODIFIED: reads duration from storage, adds Duration_Input
├── TodoModule.init()           ← MODIFIED: adds sort control, duplicate check, createdAt/insertionIndex
└── LinksModule.init()          ← UNCHANGED
```

---

## Components and Interfaces

### 14 — ThemeModule (new module in `app.js`)

#### Inline `<script>` in `<head>` (anti-flash bootstrap)

```html
<script>
  (function () {
    var VALID = { light: true, dark: true };
    var stored;
    try { stored = localStorage.getItem('theme_dashboard'); } catch (e) {}
    document.documentElement.dataset.theme =
      (stored && VALID[stored]) ? stored : 'light';
  }());
</script>
```

This IIFE:
- Uses a try/catch to survive `SecurityError` (private browsing) without crashing.
- Applies the stored theme **synchronously before first paint**.
- Falls back to `'light'` on any invalid or missing value.

#### `ThemeModule` object (inside `DOMContentLoaded`)

```
ThemeModule = {
  _current: string,          // "light" | "dark"

  init():     void           // reads data-theme from <html>, wires toggle button
  toggle():   void           // flips _current, updates DOM, saves to storage, shows error on fail
  getTheme(): "light"|"dark" // pure getter — returns _current
}
```

**`init()`** steps:
1. Read `document.documentElement.dataset.theme` (already set by the inline script).
2. Assign to `_current`.
3. Bind click handler on `#theme-toggle` button to call `toggle()`.
4. Update toggle button's `aria-label` and `aria-pressed` to reflect initial state.

**`toggle()`** steps:
1. Flip `_current`: `'light'` → `'dark'`, `'dark'` → `'light'`.
2. Set `document.documentElement.dataset.theme = this._current`.
3. Update `aria-label` / `aria-pressed` on the toggle button.
4. Call `StorageService.set('theme_dashboard', this._current)`.
5. On failure: show the global `#storage-error` banner (non-blocking); in-memory state is already
   updated so the visual change persists for the session.

#### HTML change: Theme_Toggle button in `<head>` / fixed position

The toggle is added **outside** the `<main>` grid so it is always visible:

```html
<!-- placed immediately before <main> in <body> -->
<div class="theme-toggle-container">
  <button id="theme-toggle" class="btn btn-icon theme-toggle-btn"
    aria-label="Switch to dark theme"
    aria-pressed="false">
    🌙
  </button>
</div>
```

The `aria-pressed` attribute is toggled by `ThemeModule` to reflect the current state.

---

### 15 — GreetingModule changes

#### HTML change: Name_Input in Greeting Panel

```html
<div class="name-input-row">
  <label for="name-input" class="sr-only">Your name</label>
  <input type="text" id="name-input" class="text-input"
    placeholder="Enter your name…" maxlength="50"
    aria-label="Enter your name"
    aria-describedby="name-input-error" />
  <button id="name-save-btn" class="btn btn-primary" aria-label="Save name">Save</button>
  <div id="name-input-error" class="input-error hidden"
    role="alert" aria-live="polite"></div>
</div>
```

#### `GreetingModule` state additions

```
GreetingModule._userName: string | null   // trimmed stored name, or null
```

#### `GreetingModule` method changes

| Method | Change |
|--------|--------|
| `init()` | Load `user_name_dashboard` from storage → `_userName`; pre-populate name input; call `render()` |
| `render()` | Use `buildGreetingText(hour, _userName)` for `#greeting-message` |
| `getGreeting(hour)` | **Unchanged** — still returns the base phrase |
| `buildGreetingText(hour, name)` | **New pure helper** — returns `"[phrase], [name]!"` or `"[phrase]"` |
| `saveName(rawText)` | **New** — trims, validates, saves to storage, updates `_userName`, calls `render()` |

**`buildGreetingText(hour, name)` signature:**

```js
/**
 * Pure function.
 * @param {number} hour   0-23
 * @param {string|null} name  trimmed user name or null
 * @returns {string}
 */
function buildGreetingText(hour, name) { … }
// e.g. buildGreetingText(9, "Alice") → "Good Morning, Alice!"
// e.g. buildGreetingText(9, null)    → "Good Morning"
```

**`saveName(rawText)` steps:**
1. Trim `rawText`. If empty → show inline error `"Name cannot be empty"`, retain focus, return.
2. `StorageService.set('user_name_dashboard', trimmed)`. On failure → show inline error, do NOT
   update `_userName`.
3. On success → `_userName = trimmed`; pre-populate name input with new value; `render()`;
   clear inline error.

---

### 16 — TimerModule changes

#### HTML change: Duration_Input in Timer Panel

```html
<div class="duration-input-row">
  <label for="duration-input" class="sr-only">Session duration in minutes</label>
  <input type="number" id="duration-input" class="text-input duration-input"
    min="1" max="99" step="1" value="25"
    aria-label="Session duration in minutes (1–99)"
    aria-describedby="duration-input-error" />
  <button id="duration-apply-btn" class="btn btn-secondary" aria-label="Apply duration">Apply</button>
  <div id="duration-input-error" class="input-error hidden"
    role="alert" aria-live="polite"></div>
</div>
```

#### `TimerModule` state additions

```
TimerModule._sessionMinutes: number   // current configured duration (1-99), default 25
```

#### `TimerModule` method changes

| Method | Change |
|--------|--------|
| `init()` | Load `timer_duration_dashboard` → `_sessionMinutes`; compute `_state.remaining = _sessionMinutes * 60`; update display; bind Duration_Input; call `updateControls()` |
| `reset()` | Use `_sessionMinutes * 60` instead of hardcoded `1500` |
| `onTick()` (session-end) | Reset `remaining` to `_sessionMinutes * 60` instead of `1500` |
| `applyDuration(rawValue)` | **New** — validates, saves, updates `_sessionMinutes`, resets timer |
| `updateControls()` | Also toggle `disabled` on `#duration-input` and `#duration-apply-btn` based on state |

**`applyDuration(rawValue)` steps:**
1. Parse `rawValue` to integer. If `NaN` or not in `[1, 99]` → show inline error `"Duration must be a whole number between 1 and 99 minutes."`, retain focus, return.
2. `StorageService.set('timer_duration_dashboard', parsed)`. On failure → show inline error
   (non-blocking), continue with in-memory update.
3. Set `_sessionMinutes = parsed`.
4. If state is `IDLE` or `PAUSED`: set `_state.remaining = _sessionMinutes * 60`,
   update display, call `updateControls()`.

**`validateDuration(value)` pure helper:**

```js
/**
 * Pure function. Returns true iff value is a whole number integer in [1, 99].
 * @param {*} value
 * @returns {boolean}
 */
function validateDuration(value) { … }
```

---

### 17 — TodoModule duplicate check

No new HTML elements are needed — the existing `#todo-input-error` and edit-mode inline error
surface the duplicate message.

#### New pure helper: `isDuplicateTask`

```js
/**
 * Pure function. Returns true if trimmedText matches the text of any task in
 * the tasks array (case-insensitive), optionally excluding a task by id.
 *
 * @param {string} trimmedText   already-trimmed candidate text
 * @param {Array<{id:string, text:string}>} tasks
 * @param {string|null} excludeId   id of the task being edited, or null
 * @returns {boolean}
 */
function isDuplicateTask(trimmedText, tasks, excludeId) { … }
```

#### `addTask()` change

After the empty-string check, **before** `crypto.randomUUID()`:

```
if (isDuplicateTask(trimmed, this.tasks, null)) {
    show inline error "A task with this name already exists."
    retain focus on #todo-input
    return
}
```

#### `editTask()` change

After the empty-string check, **before** the tentative text update:

```
if (isDuplicateTask(trimmed, this.tasks, id)) {
    show inline error on the edit input "A task with this name already exists."
    retain focus on edit input
    return
}
```

---

### 18 — TodoModule sort control

#### HTML change: Sort `<select>` in Todo Panel

```html
<div class="todo-sort-row">
  <label for="todo-sort" class="sr-only">Sort tasks by</label>
  <select id="todo-sort" class="sort-select" aria-label="Sort tasks by">
    <option value="creation">Creation order</option>
    <option value="alpha">A–Z</option>
    <option value="status">Status (incomplete first)</option>
  </select>
</div>
```

#### `TodoModule` state additions

```
TodoModule._sortOrder: "creation"|"alpha"|"status"   // default "creation"
TodoModule._nextInsertionIndex: number               // monotonically increasing, starts at 0
```

#### Task object schema change

Current: `{ id, text, done }`  
New: `{ id, text, done, createdAt: number, insertionIndex: number }`

`createdAt` = `Date.now()` at creation time (ms epoch).  
`insertionIndex` = `_nextInsertionIndex++` at creation time.

Existing tasks loaded from storage that lack these fields are **migrated on load**:
- `createdAt` → `0` (treated as oldest)
- `insertionIndex` → their array position index

#### New pure helper: `sortTasks`

```js
/**
 * Pure function. Returns a new sorted array; does NOT mutate the input.
 *
 * Sort keys by order:
 *   "creation" — ascending by (createdAt, insertionIndex)
 *   "alpha"    — case-insensitive A→Z; ties broken by (createdAt, insertionIndex)
 *   "status"   — incomplete (done=false) first, then complete (done=true);
 *                within each group ascending by (createdAt, insertionIndex)
 *
 * @param {Array<{id:string, text:string, done:boolean, createdAt:number, insertionIndex:number}>} tasks
 * @param {"creation"|"alpha"|"status"} order
 * @returns {Array}  new sorted array
 */
function sortTasks(tasks, order) { … }
```

#### `TodoModule` method changes

| Method | Change |
|--------|--------|
| `init()` | Load `tasks_sort_dashboard` → `_sortOrder`; set `<select>` value; bind `change` event; compute `_nextInsertionIndex`; run `migrateTaskFields()` |
| `addTask()` | Assign `createdAt = Date.now()`, `insertionIndex = _nextInsertionIndex++` to new task |
| `renderAll()` | Call `sortTasks(this.tasks, this._sortOrder)` to get display order; render that order (do NOT mutate `this.tasks`) |
| `loadFromStorage()` | After loading, call `migrateTaskFields()` |
| `setSortOrder(order)` | **New** — validates, saves, updates `_sortOrder`, calls `renderAll()` |

**`migrateTaskFields(tasks)` pure helper:**

```js
/**
 * Pure function. Returns a new array where every task object is guaranteed to
 * have `createdAt` (number) and `insertionIndex` (number). Missing fields are
 * filled with safe defaults: createdAt=0, insertionIndex=array-position.
 *
 * @param {Array} tasks
 * @returns {Array}
 */
function migrateTaskFields(tasks) { … }
```

#### `setSortOrder(order)` steps:
1. Validate: must be `"creation"`, `"alpha"`, or `"status"`. If invalid, return early.
2. `_sortOrder = order`.
3. `StorageService.set('tasks_sort_dashboard', order)`. On failure: show error banner
   (non-blocking, auto-dismisses after 5 seconds); continue with in-memory update.
4. `renderAll()`.

---

## Data Models

### Storage Keys Summary

| Key | Type | Default | Valid Values |
|-----|------|---------|--------------|
| `theme_dashboard` | `string` | `"light"` | `"light"` \| `"dark"` |
| `user_name_dashboard` | `string` | `null` (absent) | Non-empty trimmed string, 1–50 chars |
| `timer_duration_dashboard` | `number` | `25` | Integer in `[1, 99]` |
| `tasks_dashboard` | `Array<Task>` | `[]` | See Task schema |
| `tasks_sort_dashboard` | `string` | `"creation"` | `"creation"` \| `"alpha"` \| `"status"` |

### Task Object Schema (updated)

```js
{
  id:             string,   // crypto.randomUUID() or Date.now().toString() + Math.random()
  text:           string,   // trimmed, non-empty, case-sensitively stored
  done:           boolean,  // completion state
  createdAt:      number,   // Date.now() at task creation (ms since Unix epoch)
  insertionIndex: number    // monotonically increasing counter within session
}
```

### Validation Rules

| Field | Rule | On violation |
|-------|------|--------------|
| `theme_dashboard` | Must be exactly `"light"` or `"dark"` | Discard → default `"light"` |
| `user_name_dashboard` | Trimmed length 1–50 | On load: discard if outside range; on input: show inline error |
| `timer_duration_dashboard` | Integer, `1 ≤ n ≤ 99` | Discard → default `25` |
| `tasks_sort_dashboard` | One of `"creation"`, `"alpha"`, `"status"` | Discard → default `"creation"` |
| Task `text` (add/edit) | Non-empty after trim; no case-insensitive duplicate among existing tasks | Show inline error, retain focus |

### CSS Custom Properties — Theme Tokens

```css
:root {
  /* Surfaces */
  --color-bg:          #f0f2f5;
  --color-surface:     #ffffff;
  --color-surface-alt: #fafafa;
  /* Text */
  --color-text-primary:   #1a1a2e;
  --color-text-secondary: #5a6080;
  --color-text-muted:     #9aa0bb;
  /* Brand */
  --color-accent:       #4a6cf7;
  --color-accent-hover: #3a5ce6;
  /* Borders */
  --color-border:       #e8eaf0;
  --color-border-input: #d0d5dd;
  /* Feedback */
  --color-error-bg:     #fff0f0;
  --color-error-border: #f5c2c2;
  --color-error-text:   #842029;
  /* Components */
  --color-btn-secondary-bg:   #e8eaf0;
  --color-btn-secondary-text: #1a1a2e;
  --color-task-item-bg:       #fafafa;
  --color-task-item-hover:    #f4f5f9;
  --color-link-btn-bg:        #eef0fb;
}

html[data-theme="dark"] {
  --color-bg:          #0f1117;
  --color-surface:     #1a1d2e;
  --color-surface-alt: #22253a;
  --color-text-primary:   #e8eaf0;
  --color-text-secondary: #a0a8c8;
  --color-text-muted:     #5a6080;
  --color-accent:       #7b96f8;
  --color-accent-hover: #6a84f0;
  --color-border:       #2e3150;
  --color-border-input: #3a3f60;
  --color-error-bg:     #2e1a1a;
  --color-error-border: #7a3030;
  --color-error-text:   #f5a0a0;
  --color-btn-secondary-bg:   #2e3150;
  --color-btn-secondary-text: #e8eaf0;
  --color-task-item-bg:       #22253a;
  --color-task-item-hover:    #282c46;
  --color-link-btn-bg:        #1e2240;
}
```

All existing CSS rules that currently use hardcoded hex values are migrated to reference these
custom properties. Contrast ratios for text-on-background pairs in dark mode:
- `--color-text-primary` (`#e8eaf0`) on `--color-surface` (`#1a1d2e`): ~10.5:1 ✓
- `--color-text-secondary` (`#a0a8c8`) on `--color-surface` (`#1a1d2e`): ~5.6:1 ✓
- `--color-accent` (`#7b96f8`) on `--color-surface` (`#1a1d2e`): ~5.1:1 ✓
