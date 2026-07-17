# Implementation Plan: To-Do List Life Dashboard

## Overview

Build a single-page, zero-dependency productivity dashboard using plain HTML, CSS, and vanilla JavaScript. Implementation proceeds module by module inside a single `app.js` file, wiring all modules together at the end. Each task builds directly on the previous one; there are no orphaned components.

## Tasks

- [x] 1. Scaffold project files and HTML structure
  - Create `index.html` with semantic HTML skeleton: four panel sections (greeting, timer, todo, links), all required `id` anchors for JS targeting, and a `<script src="js/app.js" defer>` tag
  - Create `css/style.css` with base resets, grid/flex layout for the four panels, and placeholder CSS classes for error banners, strikethrough, disabled state, and empty-state text
  - Create `js/app.js` with the top-level `DOMContentLoaded` callback and five empty module stubs: `StorageService`, `GreetingModule`, `TimerModule`, `TodoModule`, `LinksModule`
  - Add `aria-live="polite"` error banner elements inside each panel's HTML, each with a dismiss button
  - _Requirements: 13.1, 13.2, 13.3_

- [x] 2. Implement StorageService
  - [x] 2.1 Implement StorageService with availability detection, get, set, and remove
    - Write `StorageService.init()`: perform a test write/read/delete inside try/catch; set `isAvailable`
    - Write `StorageService.get(key)`: return `{ ok, value, error }` — returns `{ ok: true, value: null }` on cache miss; returns `{ ok: false }` when unavailable or on parse error
    - Write `StorageService.set(key, value)`: serialize to JSON, catch `DOMException` (quota), return `{ ok, error }`
    - Write `StorageService.remove(key)`: wrap in try/catch, return `{ ok, error }`
    - _Requirements: 13.4, 13.5_


- [x] 3. Implement GreetingModule
  - [x] 3.1 Implement GreetingModule pure helper functions
    - Write `GreetingModule.formatTime(date)`: return zero-padded `HH:MM` string from a `Date` object
    - Write `GreetingModule.formatDate(date)`: return `"Weekday, D Month YYYY"` (e.g., "Thursday, 16 July 2026")
    - Write `GreetingModule.getGreeting(hour)`: return `"Good Morning"` (05–11), `"Good Afternoon"` (12–17), `"Good Evening"` (18–21), `"Good Night"` (22–04)
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4_


  - [x] 3.5 Implement GreetingModule.init and render
    - Write `GreetingModule.render()`: read `new Date()`, update the time, date, and greeting DOM elements
    - Write `GreetingModule.init()`: call `render()` immediately, then start a `setInterval` of 60 000 ms that calls `render()` on each tick
    - _Requirements: 1.3, 1.4, 2.5, 2.6_

- [x] 4. Implement TimerModule
  - [x] 4.1 Implement TimerModule state machine and pure helpers
    - Write `TimerModule.formatTime(seconds)`: return `"MM:SS"` with both parts zero-padded to two digits
    - Define internal state object `{ state: 'IDLE', remaining: 1500 }` and module-level interval handle
    - Write `TimerModule.updateControls()`: set `disabled` attribute on Start when `state === 'RUNNING'`; set `disabled` on Stop when `state !== 'RUNNING'`; enable Reset at all times
    - _Requirements: 3.1, 3.3, 4.1, 4.5, 4.6_


  - [x] 4.3 Implement TimerModule.start, stop, reset, and onTick
    - Write `TimerModule.onTick()`: decrement `remaining`; if `remaining === 0` clear interval, set `state = 'DONE'`, call `alert()`, then reset to IDLE; otherwise update timer display
    - Write `TimerModule.start()`: if `state === 'RUNNING'` do nothing (idempotent); transition IDLE/PAUSED → RUNNING, set interval, call `updateControls()`
    - Write `TimerModule.stop()`: if `state !== 'RUNNING'` do nothing; transition to PAUSED, clear interval, call `updateControls()`
    - Write `TimerModule.reset()`: clear interval, set `remaining = 1500`, `state = 'IDLE'`, update display, call `updateControls()`
    - _Requirements: 3.2, 3.4, 3.5, 3.6, 3.7, 4.2, 4.3, 4.4, 4.7_


  - [x] 4.5 Implement TimerModule.init
    - Write `TimerModule.init()`: render initial `25:00` to the display element, bind click handlers for Start, Stop, and Reset buttons, call `updateControls()`
    - _Requirements: 3.1, 4.1_

- [x] 5. Checkpoint — Timer and Greeting complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement TodoModule
  - [x] 6.1 Implement TodoModule storage helpers and data loading
    - Write `TodoModule.loadFromStorage()`: call `StorageService.get('tasks_dashboard')`; if `ok` and value is an array return it, otherwise return `[]` and show error banner if `!ok`
    - Write `TodoModule.saveToStorage()`: call `StorageService.set('tasks_dashboard', tasks)`; return the result object
    - Initialize internal `tasks` array and `editingId = null`
    - _Requirements: 9.1, 9.2, 9.3, 9.5, 9.6, 13.4_

  - [x] 6.3 Implement TodoModule.renderTask and renderAll
    - Write `TodoModule.renderTask(task)`: return an `<li>` containing a checkbox (`<input type="checkbox">`), a `<label>` with the task text, an Edit button, and a Delete button; apply strikethrough CSS class when `task.done === true`; wire per-item event handlers
    - Write `TodoModule.renderAll()`: clear the task list container, append `renderTask()` for each task, or show "No tasks yet" empty-state element when the array is empty
    - _Requirements: 7.4, 7.5, 8.5_


  - [x] 6.5 Implement TodoModule.addTask
    - Trim input; reject empty/whitespace-only (show inline error, retain focus) per Req 5.3
    - Generate `id` via `crypto.randomUUID()` (fallback `Date.now().toString() + Math.random()`)
    - Push task to array, call `saveToStorage()`; if save fails, pop the task, show error banner, do not update DOM
    - On success call `renderAll()`, clear input field
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 9.4_


  - [x] 6.7 Implement TodoModule.setEditMode and editTask
    - Write `TodoModule.setEditMode(id)`: if `editingId !== null`, discard unsaved changes on previous task; set `editingId = id`; if `id !== null` replace that task's `<label>` with an `<input>` pre-populated with current text, cursor at end
    - Write `TodoModule.editTask(id, rawText)`: trim input; if empty retain edit mode with focus; otherwise update `tasks` array, call `saveToStorage()`; if save fails show error, do not apply; on success call `setEditMode(null)`, call `renderAll()`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_


  - [x] 6.9 Implement TodoModule.toggleTask
    - Flip `task.done`, call `saveToStorage()`; if save fails roll back `done` and re-render task, show error banner; on success re-render task (strikethrough update)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_


  - [x] 6.11 Implement TodoModule.deleteTask
    - Remove task from `tasks` array, call `saveToStorage()`; if save fails re-insert task at original index, re-render, show error banner; on success call `renderAll()`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_


  - [x] 6.13 Implement TodoModule.init
    - Call `loadFromStorage()`, assign result to internal `tasks` array, call `renderAll()`, bind the add-task form submit and Enter key handler
    - _Requirements: 9.1, 9.2, 9.3_

- [x] 7. Checkpoint — TodoModule complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Implement LinksModule
  - [x] 8.1 Implement LinksModule validation helpers and storage
    - Write `LinksModule.validateUrl(url)`: return `true` if string starts with `http://` or `https://`, `false` otherwise
    - Write `LinksModule.validateLabel(label)`: return `true` if `1 ≤ label.trim().length ≤ 100`
    - Write `LinksModule.loadFromStorage()`: call `StorageService.get('links_dashboard')`; return array (max 20 entries) or `[]` on failure (show error banner if `!ok`)
    - Write `LinksModule.saveToStorage()`: call `StorageService.set('links_dashboard', links)`; return result
    - Initialize internal `links` array
    - _Requirements: 10.3, 11.4, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 13.4_


  - [x] 8.3 Implement LinksModule.renderLink and renderAll
    - Write `LinksModule.renderLink(link)`: return an `<li>` with a button showing `link.label`; if `validateUrl(link.url)` is false set `disabled` and apply invalid-URL CSS class; add `window.open(url, '_blank', 'noopener,noreferrer')` click handler; include a Delete button
    - Write `LinksModule.renderAll()`: clear link list container, append `renderLink()` for each link, or show empty state when no links
    - _Requirements: 11.1, 11.2, 11.4_


  - [x] 8.5 Implement LinksModule.addLink
    - Validate label and URL; if invalid show per-field error indication, do not create link
    - Enforce max 20 links limit — if already at 20, show error banner
    - Generate `id`, push to `links` array, call `saveToStorage()`; if save fails pop the link, show error banner; on success call `renderAll()`, clear form fields
    - _Requirements: 10.1, 10.2, 10.3, 10.6, 12.4_


  - [x] 8.7 Implement LinksModule.deleteLink
    - Remove link from `links` array, call `saveToStorage()`; if save fails re-insert at original index, re-render, show error banner; on success call `renderAll()`
    - _Requirements: 10.4, 10.5, 10.6_

  - [x] 8.9 Implement LinksModule.init
    - Call `loadFromStorage()`, assign result to internal `links` array, call `renderAll()`, bind the add-link form submit handler
    - _Requirements: 12.1, 12.2, 12.3_

- [x] 9. Checkpoint — LinksModule complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Wire all modules and finalize error handling
  - [x] 10.1 Wire modules in DOMContentLoaded and implement showError helpers
    - Add `showError(message)` and `clearError()` helpers to each module that write/clear the module's `aria-live="polite"` error banner and wire the dismiss button
    - Call `StorageService.init()`, then `GreetingModule.init()`, `TimerModule.init()`, `TodoModule.init()`, `LinksModule.init()` in sequence
    - Verify StorageService `isAvailable` after init; if `false`, show a top-level error banner explaining localStorage is unavailable
    - _Requirements: 13.5_

  - [x] 10.2 Apply accessibility attributes across all panels
    - Ensure all `<button>` elements have descriptive `aria-label` or visible text labels
    - Ensure completion checkboxes have associated `<label>` elements for screen reader support
    - Set `aria-live="off"` on the timer display; update `aria-label` on state transitions
    - Confirm all error banners use `aria-live="polite"`
    - _Requirements: 13.2_

- [x] 11. Final checkpoint — End-to-end integration
  - Ensure all tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP delivery
- Each task references specific requirements for full traceability
- Property tests use [fast-check](https://fast-check.dev/) — install with `npm install --save-dev fast-check` (dev dependency only; zero runtime dependency)
- `crypto.randomUUID()` is available in Chrome 92+, Firefox 95+, Edge 92+, Safari 15.4+; use `Date.now().toString() + Math.random()` as a fallback for broader compatibility
- All modules are plain objects (no ES modules); every module is scoped inside the `DOMContentLoaded` callback in `app.js`
- StorageService is the only code that ever touches `localStorage` directly

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1"] },
    { "id": 1, "tasks": ["2.2", "3.1"] },
    { "id": 2, "tasks": ["3.2", "3.3", "3.4", "3.5"] },
    { "id": 3, "tasks": ["4.1", "6.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "6.2", "6.3"] },
    { "id": 5, "tasks": ["4.4", "4.5", "6.4", "6.5"] },
    { "id": 6, "tasks": ["6.6", "6.7", "8.1"] },
    { "id": 7, "tasks": ["6.8", "6.9", "8.2", "8.3"] },
    { "id": 8, "tasks": ["6.10", "6.11", "8.4", "8.5"] },
    { "id": 9, "tasks": ["6.12", "6.13", "8.6", "8.7"] },
    { "id": 10, "tasks": ["8.8", "8.9"] },
    { "id": 11, "tasks": ["10.1"] },
    { "id": 12, "tasks": ["10.2"] }
  ]
}
```
