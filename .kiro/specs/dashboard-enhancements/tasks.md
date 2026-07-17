# Implementation Plan: Dashboard Enhancements

## Overview

Five incremental enhancements are added to the existing plain HTML/CSS/vanilla-JS dashboard.
All work happens in three files: `index.html`, `css/style.css`, and `js/app.js`.
No build system, no modules, no external dependencies are introduced.
Implementation follows the existing conventions: plain objects inside the single
`DOMContentLoaded` callback, all storage access through `StorageService`.

---

## Tasks

- [ ] 1. Add CSS custom-property theme tokens and dark-mode overrides to `style.css`
  - Declare all colour tokens as CSS custom properties on `:root` (light-theme defaults) using
    the exact values defined in the design document's CSS Custom Properties section.
  - Add the `html[data-theme="dark"]` override block with the dark-mode token values from the
    design document.
  - Replace every hardcoded hex colour value in the existing rules with the corresponding
    `var(--color-*)` reference so the theme switch takes effect without any further JS changes.
  - Add styles for `.theme-toggle-container` and `.theme-toggle-btn` (fixed/always-visible
    positioning, icon sizing, transition).
  - Add styles for `.name-input-row`, `.duration-input-row`, `.todo-sort-row`, and
    `.sort-select` layout helpers referenced by the new HTML controls.
  - _Requirements: 14.3, 14.4_

- [ ] 2. Add the anti-flash inline script and Theme_Toggle button to `index.html`
  - [ ] 2.1 Insert the synchronous inline `<script>` IIFE in `<head>` (before `<link>`)
    - The IIFE reads `localStorage['theme_dashboard']` inside a `try/catch`.
    - Sets `document.documentElement.dataset.theme` to the stored value if it is exactly
      `"light"` or `"dark"`, otherwise falls back to `"light"`.
    - Use the exact guard object `{ light: true, dark: true }` pattern from the design.
    - _Requirements: 14.6, 14.7, 14.8, 14.9_
  - [ ] 2.2 Add the Theme_Toggle button markup to `<body>` (immediately before `<main>`)
    - `<div class="theme-toggle-container">` wrapping `<button id="theme-toggle" …>`.
    - Initial `aria-label="Switch to dark theme"`, `aria-pressed="false"`, inner text `🌙`.
    - _Requirements: 14.1_
  - [ ] 2.3 Add the Name_Input row markup inside the Greeting Panel section
    - Label (`.sr-only`), `<input id="name-input">`, `<button id="name-save-btn">`,
      and `<div id="name-input-error" class="input-error hidden" …>`.
    - Attributes as specified in the design: `maxlength="50"`, `aria-describedby`, `aria-label`.
    - _Requirements: 15.1, 15.4, 15.8_
  - [ ] 2.4 Add the Duration_Input row markup inside the Focus Timer Panel section
    - Label (`.sr-only`), `<input type="number" id="duration-input" min="1" max="99" step="1" value="25">`,
      `<button id="duration-apply-btn">`, and `<div id="duration-input-error" …>`.
    - Place it between the timer controls row and the bottom of the panel.
    - _Requirements: 16.1, 16.2, 16.3_
  - [ ] 2.5 Add the Sort `<select>` row markup inside the To-Do List Panel section
    - Label (`.sr-only`), `<select id="todo-sort" class="sort-select">` with three
      `<option>` elements: `value="creation"` (Creation order), `value="alpha"` (A–Z),
      `value="status"` (Status — incomplete first).
    - Place it immediately below the panel title, before the todo-form.
    - _Requirements: 18.1_

- [ ] 3. Implement `ThemeModule` in `js/app.js`
  - [ ] 3.1 Declare the `ThemeModule` object with `_current`, `init()`, `toggle()`, and `getTheme()`
    - `init()`: reads `document.documentElement.dataset.theme`, assigns to `_current`,
      binds click on `#theme-toggle` to `toggle()`, sets initial `aria-label` and `aria-pressed`.
    - `toggle()`: flips `_current` light↔dark, updates `dataset.theme`, updates `aria-label`/
      `aria-pressed`, calls `StorageService.set('theme_dashboard', …)`, on failure shows
      `#storage-error` banner (non-blocking; in-memory state still updated).
    - `getTheme()`: returns `_current`.
    - Wire `ThemeModule.init()` into the bootstrap sequence (before `GreetingModule.init()`).
    - _Requirements: 14.1, 14.2, 14.5, 14.9_
  - [ ]* 3.2 Write unit tests for `ThemeModule` toggle logic
    - Test light→dark toggle updates `_current` and `dataset.theme`.
    - Test dark→light toggle.
    - Test that `aria-pressed` is set correctly after each toggle.
    - _Requirements: 14.2, 14.3, 14.4_

- [ ] 4. Checkpoint — theme layer
  - Open `index.html` in a browser, verify no flash on load, verify toggle switches colours
    globally, verify preference survives a page reload.

- [ ] 5. Implement `GreetingModule` enhancements in `js/app.js`
  - [ ] 5.1 Add `_userName` state and `buildGreetingText(hour, name)` pure helper
    - `buildGreetingText` returns `"[phrase], [name]!"` when `name` is a non-empty string,
      and `"[phrase]"` (no comma, no exclamation mark) when `name` is `null` or `""`.
    - Update `render()` to call `buildGreetingText(now.getHours(), this._userName)` instead
      of calling `getGreeting` directly.
    - _Requirements: 15.2, 15.3, 15.4, 15.7_
  - [ ]* 5.2 Write unit tests for `buildGreetingText`
    - Test all four time-of-day phrases with a non-null name (expects comma and `!` suffix).
    - Test all four phrases with `null` name (expects bare phrase, no suffix).
    - Test with empty-string name (treated as no name).
    - _Requirements: 15.7_
  - [ ] 5.3 Add `saveName(rawText)` method and wire the Name_Input controls
    - `init()`: load `user_name_dashboard` from `StorageService.get`, assign to `_userName`,
      pre-populate `#name-input`, call `render()`.
    - `saveName(rawText)`: trim → empty check (show inline error `"Name cannot be empty"`,
      retain focus, return) → `StorageService.set('user_name_dashboard', trimmed)` (on failure
      show inline error `"Name could not be saved"`, do NOT update `_userName`) → on success
      set `_userName`, pre-populate input, `render()`, clear inline error.
    - Bind `#name-save-btn` click and `#name-input` Enter key to `saveName`.
    - _Requirements: 15.1, 15.2, 15.5, 15.6, 15.8_
  - [ ]* 5.4 Write unit tests for `saveName` validation
    - Test empty/whitespace input shows inline error and does not call `StorageService.set`.
    - Test valid input updates `_userName` and calls `render()`.
    - _Requirements: 15.5, 15.6_

- [ ] 6. Implement `TimerModule` enhancements in `js/app.js`
  - [ ] 6.1 Add `_sessionMinutes` state and `validateDuration(value)` pure helper
    - `validateDuration`: returns `true` iff `value` is an integer and `1 ≤ value ≤ 99`.
    - `init()`: load `timer_duration_dashboard` from storage; if valid integer in `[1, 99]`
      use it, else default to `25`; assign to `_sessionMinutes`; set
      `_state.remaining = _sessionMinutes * 60`; update timer display; bind Duration_Input;
      call `updateControls()`.
    - _Requirements: 16.8, 16.9, 16.10_
  - [ ]* 6.2 Write unit tests for `validateDuration`
    - Test boundary values: 1 (valid), 99 (valid), 0 (invalid), 100 (invalid).
    - Test non-integer: `1.5` (invalid), `"25"` string (invalid), `NaN` (invalid).
    - _Requirements: 16.5, 16.10_
  - [ ] 6.3 Add `applyDuration(rawValue)` method and update `reset()` and `onTick()`
    - `applyDuration`: parse to integer → `validateDuration` check (on failure show inline
      error `"Duration must be a whole number between 1 and 99 minutes."`, retain focus,
      return) → `StorageService.set('timer_duration_dashboard', parsed)` (on failure show
      inline error, continue) → set `_sessionMinutes = parsed` → if `IDLE` or `PAUSED`
      set `_state.remaining = _sessionMinutes * 60`, update display, call `updateControls()`.
    - `reset()`: replace hardcoded `1500` with `this._sessionMinutes * 60`.
    - `onTick()` (post-session-end reset): replace hardcoded `1500` with
      `this._sessionMinutes * 60`.
    - `updateControls()`: also disable/enable `#duration-input` and `#duration-apply-btn`
      based on whether state is `RUNNING` (disabled) or `IDLE`/`PAUSED` (enabled).
    - Bind `#duration-apply-btn` click and `#duration-input` Enter key to `applyDuration`.
    - _Requirements: 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.11, 16.12_
  - [ ]* 6.4 Write unit tests for `applyDuration`
    - Test valid value updates `_sessionMinutes` and `_state.remaining` when IDLE.
    - Test invalid value shows error and does not change `_sessionMinutes`.
    - Test that Duration_Input is disabled while RUNNING.
    - _Requirements: 16.2, 16.3, 16.4, 16.5_

- [ ] 7. Checkpoint — greeting and timer enhancements
  - Verify greeting shows name suffix after saving; verify timer resets to custom duration;
    verify duration input is disabled while running.

- [ ] 8. Implement duplicate-task prevention in `TodoModule` (`js/app.js`)
  - [ ] 8.1 Add `isDuplicateTask(trimmedText, tasks, excludeId)` pure helper
    - Returns `true` if `trimmedText` (case-insensitive) matches the `text` of any task in
      `tasks` whose `id` is not equal to `excludeId` (use `null` for add flow).
    - Comparison: `trimmedText.toLowerCase() === task.text.toLowerCase()`.
    - _Requirements: 17.1, 17.4_
  - [ ]* 8.2 Write unit tests for `isDuplicateTask`
    - Test exact match returns `true`.
    - Test case-insensitive match returns `true` (e.g., `"Buy milk"` vs `"buy MILK"`).
    - Test no match returns `false`.
    - Test excludeId correctly skips the task being edited.
    - Test empty tasks array returns `false`.
    - _Requirements: 17.1, 17.6_
  - [ ] 8.3 Add duplicate check to `addTask()` and `editTask()`
    - In `addTask()`: after the empty-string guard, before `crypto.randomUUID()`, call
      `isDuplicateTask(trimmed, this.tasks, null)`. On duplicate: show inline error
      `"A task with this name already exists."` on `#todo-input-error`, retain focus,
      return.
    - In `editTask()`: after the empty-string guard, before the tentative text update, call
      `isDuplicateTask(trimmed, this.tasks, id)`. On duplicate: show inline error on the
      edit input (create/update a sibling error element below the edit input), retain
      focus, return.
    - _Requirements: 17.2, 17.3, 17.4, 17.5, 17.6_
  - [ ]* 8.4 Write integration-style unit tests for `addTask` duplicate guard
    - Test that adding the same text twice does not grow `this.tasks`.
    - Test that after deleting a task the same text can be added again (Req 17.5).
    - _Requirements: 17.2, 17.5_

- [ ] 9. Implement task sorting in `TodoModule` (`js/app.js`)
  - [ ] 9.1 Add `migrateTaskFields(tasks)` pure helper and `_nextInsertionIndex` state
    - `migrateTaskFields`: returns a new array where each task object is guaranteed to have
      `createdAt` (number, default `0`) and `insertionIndex` (number, default array-position
      index). Does NOT mutate the input array.
    - `_nextInsertionIndex`: initialised in `init()` to `Math.max(...tasks.map(t =>
      t.insertionIndex)) + 1` after migration (or `0` for empty list).
    - Update `loadFromStorage()` to call `migrateTaskFields` on the loaded array.
    - _Requirements: 18.9_
  - [ ]* 9.2 Write unit tests for `migrateTaskFields`
    - Test that tasks missing both fields receive `createdAt=0` and `insertionIndex` equal to
      their array position.
    - Test that existing valid fields are preserved unchanged.
    - Test that the returned array is a new reference (input not mutated).
    - _Requirements: 18.9_
  - [ ] 9.3 Add `sortTasks(tasks, order)` pure helper
    - `"creation"` order: ascending by `(createdAt, insertionIndex)`.
    - `"alpha"` order: case-insensitive A→Z; ties broken by `(createdAt, insertionIndex)`.
    - `"status"` order: incomplete (`done=false`) first, then complete (`done=true`); within
      each group ascending by `(createdAt, insertionIndex)`.
    - Returns a **new** array; does NOT mutate the input.
    - _Requirements: 18.1, 18.2, 18.3_
  - [ ]* 9.4 Write unit tests for `sortTasks`
    - Test `"creation"` order preserves insertion sequence.
    - Test `"alpha"` order is case-insensitive and handles ties.
    - Test `"status"` order puts incomplete tasks before complete tasks, preserving
      creation order within each group.
    - Test that the input array is not mutated.
    - _Requirements: 18.1, 18.2_
  - [ ] 9.5 Add `_sortOrder` state, `setSortOrder(order)` method, and update `addTask()` and `renderAll()`
    - `init()`: load `tasks_sort_dashboard` from storage → validate (must be `"creation"`,
      `"alpha"`, or `"status"`; else default `"creation"`); set `#todo-sort` `value`; bind
      `change` event on `#todo-sort` to `setSortOrder`.
    - `addTask()`: assign `createdAt = Date.now()` and `insertionIndex = this._nextInsertionIndex++`
      to every new task object.
    - `renderAll()`: call `sortTasks(this.tasks, this._sortOrder)` to get the display array;
      iterate over that array for rendering; do NOT mutate `this.tasks`.
    - `setSortOrder(order)`: validate → set `_sortOrder` → `StorageService.set(
      'tasks_sort_dashboard', order)` (on failure show `#storage-error` with a 5-second
      auto-dismiss; continue with in-memory update) → `renderAll()`.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9_
  - [ ]* 9.6 Write unit tests for `setSortOrder`
    - Test invalid order string is rejected (no storage write, no re-render).
    - Test valid order updates `_sortOrder` and triggers `renderAll`.
    - _Requirements: 18.6, 18.7_

- [ ] 10. Final checkpoint — full integration
  - Ensure all automated tests pass (`npm test -- --run` or equivalent single-run command).
  - Manually verify: theme toggle, custom greeting name, configurable timer duration,
    duplicate-task rejection (add and edit flows), task sorting in all three modes, and
    localStorage persistence across a page reload.

---

## Notes

- Sub-tasks marked with `*` are optional and can be skipped for a faster MVP build.
- Every task references the specific requirement clause(s) it satisfies for full traceability.
- Tasks 1 and 2 (HTML/CSS) must be completed before any JS module tasks that depend on the
  new DOM elements.
- The design uses vanilla JavaScript throughout — no language selection is required.
- Pure helpers (`buildGreetingText`, `validateDuration`, `isDuplicateTask`, `sortTasks`,
  `migrateTaskFields`) are well-suited for property-based or table-driven unit tests.
- The design does NOT include a formal "Correctness Properties" section, so no property-based
  test sub-tasks are included; standard unit tests are used instead.

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5"] },
    { "id": 1, "tasks": ["1", "3.1", "5.1", "6.1", "8.1", "9.1", "9.3"] },
    { "id": 2, "tasks": ["3.2", "5.2", "5.3", "6.2", "6.3", "8.2", "8.3", "9.2", "9.4", "9.5"] },
    { "id": 3, "tasks": ["5.4", "6.4", "8.4", "9.6"] }
  ]
}
```
