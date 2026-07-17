# Requirements Document

## Introduction

This document describes five new enhancement features for the existing To-Do List Life Dashboard — a single-page, client-side web application built with plain HTML, CSS, and Vanilla JavaScript. All data is persisted exclusively through the browser's localStorage API.

The five enhancements are:

1. **Light / Dark mode toggle** — a persistent theme switch stored in localStorage.
2. **Custom user name in the greeting** — the user can enter their name so the greeting reads "Good Morning, [Name]!" instead of the generic phrase.
3. **Configurable Pomodoro duration** — the user can change the timer's session length instead of being fixed at 25 minutes.
4. **Duplicate task prevention** — the system rejects a new task whose text matches an existing task (case-insensitive).
5. **Task list sorting** — the user can reorder the task list by completion status, alphabetical order, or original creation order.

---

## Glossary

- **Dashboard**: The single-page web application described in this and the base requirements document.
- **Theme**: The active visual color scheme applied to the Dashboard; one of "light" or "dark".
- **Theme_Toggle**: The UI control that switches the active Theme between light and dark.
- **Greeting_Panel**: The UI section that displays the current time, date, and a time-of-day greeting message.
- **User_Name**: The non-empty display name entered by the user, stored in Storage and shown in the greeting.
- **Name_Input**: The UI control inside the Greeting_Panel that accepts and saves the User_Name.
- **Focus_Timer**: The UI component that implements a configurable countdown timer with Start, Stop, and Reset controls.
- **Session_Duration**: The total countdown length of a Focus_Timer session in whole minutes; must be between 1 and 99 (inclusive).
- **Duration_Input**: The UI control inside the Focus_Timer panel that accepts the Session_Duration value.
- **Todo_List**: The UI component that manages a collection of task items.
- **Task**: A single to-do item with a text description, a unique identifier, a creation timestamp, and a completion state (done / not done).
- **Sort_Order**: The active ordering rule for the Todo_List; one of "creation" (default), "alpha", or "status".
- **Storage**: The browser's localStorage API used for all client-side data persistence.
- **Modern_Browser**: Chrome, Firefox, Edge, or Safari at a currently supported release version.

---

## Requirements

### Requirement 14: Light / Dark Mode Toggle

**User Story:** As a user, I want to switch between a light theme and a dark theme, so that I can use the Dashboard comfortably in different lighting conditions.

#### Acceptance Criteria

1. THE Dashboard SHALL provide a Theme_Toggle control that is always visible regardless of which panel is in focus.
2. WHEN the user activates the Theme_Toggle, THE Dashboard SHALL switch the active Theme to the alternate Theme (light → dark, or dark → light) within 200 ms.
3. WHEN the active Theme is "dark", THE Dashboard SHALL apply a dark color scheme to all panels, text, inputs, and buttons, ensuring a minimum contrast ratio of 4.5:1 between text and background for all readable content.
4. WHEN the active Theme is "light", THE Dashboard SHALL apply the existing light color scheme to all panels, text, inputs, and buttons, ensuring a minimum contrast ratio of 4.5:1 between text and background for all readable content.
5. WHEN the user activates the Theme_Toggle, THE Dashboard SHALL save the resulting Theme value to Storage under the key "theme_dashboard".
6. WHEN the Dashboard loads, THE Dashboard SHALL read the Theme value from Storage and apply it before the first render completes, so that no light-to-dark flash is visible during the initial render.
7. IF no Theme value exists in Storage when the Dashboard loads, THEN THE Dashboard SHALL apply the "light" Theme as the default.
8. IF the stored Theme value is not exactly "light" or "dark", THEN THE Dashboard SHALL discard it and apply the "light" Theme as the default.
9. IF the Storage read or write operation for the Theme fails, THEN THE Dashboard SHALL continue operating with the current in-memory Theme value and display a non-blocking error indication to the user.

---

### Requirement 15: Custom User Name in Greeting

**User Story:** As a user, I want to enter my name so that the greeting says "Good Morning, [Name]!" instead of just "Good Morning", making the Dashboard feel more personal.

#### Acceptance Criteria

1. THE Greeting_Panel SHALL provide a Name_Input field that accepts a User_Name of 1–50 characters after trimming.
2. WHEN the user submits a non-empty name via the Name_Input (by pressing Enter or activating a Save control), THE Greeting_Panel SHALL trim leading and trailing whitespace from the input value, save the trimmed User_Name to Storage under the key "user_name_dashboard", and update the displayed greeting to the format "[greeting], [User_Name]!" (e.g., "Good Morning, Alice!") within 200 ms.
3. WHEN the Dashboard loads and a User_Name is present in Storage, THE Greeting_Panel SHALL display the greeting in the format "[greeting], [User_Name]!" within 200 ms of the first render.
4. WHEN the Dashboard loads and no User_Name is present in Storage, THE Greeting_Panel SHALL display the greeting without a name (e.g., "Good Morning") and show the Name_Input field in an empty, editable state.
5. IF the user attempts to submit an empty or whitespace-only value via the Name_Input, THEN THE Greeting_Panel SHALL not update the User_Name, SHALL display an inline error message stating "Name cannot be empty", and SHALL retain focus on the Name_Input field.
6. IF the Storage save operation for the User_Name fails, THEN THE Greeting_Panel SHALL discard the input, not update the displayed User_Name, and SHALL display an inline error message indicating the name could not be saved.
7. WHEN a User_Name is saved, THE Greeting_Panel SHALL update the greeting text for all four time-of-day variants to include the User_Name suffix: "Good Morning, [User_Name]!" (05:00–11:59), "Good Afternoon, [User_Name]!" (12:00–17:59), "Good Evening, [User_Name]!" (18:00–21:59), "Good Night, [User_Name]!" (22:00–04:59).
8. WHEN the Dashboard loads and a User_Name is present in Storage, THE Greeting_Panel SHALL pre-populate the Name_Input field with the stored User_Name value.

---

### Requirement 16: Configurable Pomodoro Session Duration

**User Story:** As a user, I want to set the Pomodoro timer to a custom number of minutes, so that I can adapt focus sessions to my actual working style rather than being fixed at 25 minutes.

#### Acceptance Criteria

1. THE Focus_Timer SHALL provide a Duration_Input that accepts a whole-number Session_Duration in the range 1–99 minutes.
2. WHILE the Focus_Timer is in the IDLE or PAUSED state, THE Focus_Timer SHALL allow the user to change the Session_Duration via the Duration_Input.
3. WHILE the Focus_Timer is in the RUNNING state, THE Focus_Timer SHALL disable the Duration_Input to prevent mid-session changes.
4. WHEN the Focus_Timer is in the IDLE or PAUSED state and the user submits a valid Session_Duration via the Duration_Input (by pressing Enter or activating an Apply control via pointer or keyboard), THE Focus_Timer SHALL reset any active or paused countdown to the new Session_Duration and display the new value in MM:SS format within 200 ms.
5. IF the user submits a value that is not a whole number between 1 and 99 (inclusive), THEN THE Focus_Timer SHALL not change the Session_Duration, SHALL display an inline error message identifying the acceptable range (1–99 minutes), and SHALL retain focus on the Duration_Input.
6. WHEN the user activates the Reset control, THE Focus_Timer SHALL reset the countdown to the currently configured Session_Duration (not always back to 25:00).
7. WHEN the user activates the session-end dismissal control (a button or equivalent interactive element), THE Focus_Timer SHALL return to the currently configured Session_Duration in the IDLE state.
8. WHEN the Dashboard loads, THE Focus_Timer SHALL read the persisted Session_Duration from Storage under the key "timer_duration_dashboard" and initialize the countdown with that value.
9. IF no Session_Duration is found in Storage on load, THEN THE Focus_Timer SHALL default to 25 minutes.
10. IF the stored Session_Duration is not a whole number in the range 1–99, THEN THE Focus_Timer SHALL discard it and default to 25 minutes.
11. WHEN the user applies a valid new Session_Duration, THE Focus_Timer SHALL save it to Storage under the key "timer_duration_dashboard".
12. IF the Storage save operation for the Session_Duration fails, THEN THE Focus_Timer SHALL continue using the new Session_Duration in memory for the current session and display a non-blocking inline error message indicating that the duration could not be saved persistently.

---

### Requirement 17: Prevent Duplicate Tasks

**User Story:** As a user, I want the Dashboard to stop me from adding a task that already exists in my list, so that I do not end up with identical entries that waste effort.

#### Acceptance Criteria

1. WHEN the user attempts to add a Task, THE Todo_List SHALL compare the trimmed input text against the trimmed text of every existing Task using a case-insensitive comparison.
2. IF the trimmed input text matches the trimmed text of any existing Task (case-insensitively), THEN THE Todo_List SHALL not create a new Task, SHALL display an inline error message adjacent to the input field indicating a duplicate task exists, and SHALL retain focus on the input field.
3. IF no duplicate is found, THEN THE Todo_List SHALL proceed with unique identifier generation and the Storage write as defined in Requirement 5.
4. THE Todo_List SHALL perform the duplicate check before the unique identifier is generated and before any Storage write is attempted.
5. WHEN a Task is deleted, THE Todo_List SHALL allow a new Task with the same text as the deleted Task to be added.
6. WHEN a Task's description is updated via the edit flow, THE Todo_List SHALL apply the same case-insensitive duplicate check against all other Tasks (excluding the Task being edited); IF a duplicate is found among the other Tasks, THE Todo_List SHALL not apply the update, SHALL display an inline error message adjacent to the edit input field, and SHALL retain focus on the edit input field.

---

### Requirement 18: Sort Tasks

**User Story:** As a user, I want to sort my task list by different criteria, so that I can view the tasks in the order most useful to me at any given moment.

#### Acceptance Criteria

1. THE Todo_List SHALL provide a sort control that lets the user choose among the following Sort_Order values: "creation" (default — original insertion order), "alpha" (A–Z by task text, case-insensitive), and "status" (incomplete tasks first, then completed tasks; within each group the creation order is preserved).
2. WHEN the user selects a Sort_Order, THE Todo_List SHALL re-render the task list in the selected order within 200 ms without modifying the underlying tasks array storage order.
3. THE Todo_List SHALL apply the active Sort_Order on every renderAll() call, so that newly added or modified tasks appear in the correct position immediately.
4. WHEN the Dashboard loads, THE Todo_List SHALL read the persisted Sort_Order from Storage under the key "tasks_sort_dashboard" and apply it when rendering the initial task list.
5. IF no Sort_Order is found in Storage on load, THEN THE Todo_List SHALL default to the "creation" Sort_Order.
6. IF the stored Sort_Order value is not one of "creation", "alpha", or "status", THEN THE Todo_List SHALL discard it and default to the "creation" Sort_Order.
7. WHEN the user changes the Sort_Order, THE Todo_List SHALL save the new Sort_Order value to Storage under the key "tasks_sort_dashboard".
8. IF the Storage save operation for the Sort_Order fails, THEN THE Todo_List SHALL continue applying the selected Sort_Order in memory for the current session and display a non-blocking error indication that auto-dismisses after 5 seconds.
9. WHEN a Task is added, THE Todo_List SHALL assign both a creation timestamp (milliseconds since Unix epoch) and a monotonically increasing insertion index to the Task, which together serve as the stable sort key for the "creation" and "status" Sort_Orders. When two tasks share the same millisecond timestamp, the insertion index is used as a tiebreaker.
