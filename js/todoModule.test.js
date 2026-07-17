/**
 * @jest-environment jsdom
 */

'use strict';

/**
 * Tests for TodoModule: renderTask, renderAll, loadFromStorage, saveToStorage,
 * showError, clearError, and addTask.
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
// TodoModule factory — mirrors app.js, accepts StorageService injection.
// ---------------------------------------------------------------------------

function makeTodoModule(storage) {
  const mod = {
    tasks: [],
    editingId: null,

    showError: function (message) {
      const banner = document.getElementById('todo-error');
      if (!banner) { return; }
      const msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = message; }
      banner.classList.remove('hidden');
    },

    clearError: function () {
      const banner = document.getElementById('todo-error');
      if (!banner) { return; }
      const msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = ''; }
      banner.classList.add('hidden');
    },

    loadFromStorage: function () {
      const result = storage.get('tasks_dashboard');
      if (!result.ok) {
        this.showError('Could not load tasks: ' + result.error);
        return [];
      }
      if (Array.isArray(result.value)) {
        return result.value;
      }
      return [];
    },

    saveToStorage: function () {
      return storage.set('tasks_dashboard', this.tasks);
    },

    toggleTask: function (id) {
      let task = null;
      for (let i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) { task = this.tasks[i]; break; }
      }
      if (!task) { return; }

      const previousDone = task.done;
      task.done = !task.done;

      const saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        // Roll back
        task.done = previousDone;
        this.showError('Could not save task: ' + saveResult.error);
      }

      // Re-render the individual task item in the DOM
      const listEl = document.getElementById('todo-list');
      if (listEl) {
        let existingLi = null;
        const children = listEl.children;
        for (let j = 0; j < children.length; j++) {
          if (children[j].dataset && children[j].dataset.taskId === id) {
            existingLi = children[j];
            break;
          }
        }
        const newLi = this.renderTask(task);
        if (existingLi) {
          listEl.replaceChild(newLi, existingLi);
        }
      }
    },

    setEditMode: function (id) {
      // Discard unsaved DOM changes on any previously edited task
      if (this.editingId !== null && this.editingId !== id) {
        this.renderAll();
      }

      this.editingId = id;

      if (id === null) { return; }

      // Find the task object
      var task = null;
      for (var i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) {
          task = this.tasks[i];
          break;
        }
      }
      if (!task) { return; }

      // Find the <li> in the DOM — use dataset iteration to avoid CSS selector injection
      var listEl = document.getElementById('todo-list');
      if (!listEl) { return; }
      var li = null;
      var liChildren = listEl.children;
      for (var j = 0; j < liChildren.length; j++) {
        if (liChildren[j].dataset && liChildren[j].dataset.taskId === id) {
          li = liChildren[j];
          break;
        }
      }
      if (!li) { return; }

      // Find and replace the <label> with an edit <input>
      var labelEl = li.querySelector('.task-label');
      if (!labelEl) { return; }

      var self = this;

      // Build the edit input
      var editInput = document.createElement('input');
      editInput.type = 'text';
      editInput.className = 'task-edit-input';
      editInput.value = task.text;
      editInput.setAttribute('aria-label', 'Edit task text');
      editInput.maxLength = 500;

      // Confirm button
      var confirmBtn = document.createElement('button');
      confirmBtn.className = 'btn-icon btn-confirm';
      confirmBtn.textContent = 'Save';
      confirmBtn.setAttribute('aria-label', 'Save edit for task: ' + task.text);
      confirmBtn.addEventListener('click', function () {
        self.editTask(id, editInput.value);
      });

      // Cancel button
      var cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn-icon btn-cancel';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.setAttribute('aria-label', 'Cancel edit for task: ' + task.text);
      cancelBtn.addEventListener('click', function () {
        self.setEditMode(null);
        self.renderAll();
      });

      // Keyboard shortcuts
      editInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          self.editTask(id, editInput.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          self.setEditMode(null);
          self.renderAll();
        }
      });

      // Swap label → input
      labelEl.parentNode.replaceChild(editInput, labelEl);

      // Insert confirm/cancel buttons into the actions container
      var actionsEl = li.querySelector('.task-actions');
      if (actionsEl) {
        actionsEl.insertBefore(cancelBtn, actionsEl.firstChild);
        actionsEl.insertBefore(confirmBtn, actionsEl.firstChild);
      }

      // Hide the original Edit button while in edit mode
      var buttons = actionsEl ? Array.from(actionsEl.querySelectorAll('button')) : [];
      var editBtn = buttons.find(function (b) {
        return b.textContent === 'Edit';
      });
      if (editBtn) {
        editBtn.style.display = 'none';
      }

      // Move cursor to end
      editInput.focus();
      var len = editInput.value.length;
      editInput.setSelectionRange(len, len);
    },

    editTask: function (id, rawText) {
      var trimmed = (rawText || '').trim();

      // If empty, retain edit mode and focus the input
      if (trimmed === '') {
        var listEl2 = document.getElementById('todo-list');
        var inputEl = null;
        if (listEl2) {
          var kids = listEl2.children;
          for (var k = 0; k < kids.length; k++) {
            if (kids[k].dataset && kids[k].dataset.taskId === id) {
              inputEl = kids[k].querySelector('.task-edit-input');
              break;
            }
          }
        }
        if (inputEl) { inputEl.focus(); }
        return;
      }

      // Find the task
      var task = null;
      for (var i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) {
          task = this.tasks[i];
          break;
        }
      }
      if (!task) { return; }

      // Tentative update
      var originalText = task.text;
      task.text = trimmed;

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        // Revert
        task.text = originalText;
        this.showError('Could not save task: ' + saveResult.error);
        this.editingId = id;
        return;
      }

      // Success
      this.setEditMode(null);
      this.renderAll();
    },

    deleteTask: function (id) {
      var index = -1;
      for (var i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) { index = i; break; }
      }
      if (index === -1) { return; }

      // Optimistic remove
      var removed = this.tasks.splice(index, 1)[0];

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        // Rollback: re-insert at original index
        this.tasks.splice(index, 0, removed);
        this.renderAll();
        this.showError('Could not delete task: ' + saveResult.error);
        return;
      }

      // Success
      this.renderAll();
    },

    addTask: function (rawText) {
      const trimmed = (rawText || '').trim();

      if (trimmed === '') {
        const inputErrorEl = document.getElementById('todo-input-error');
        if (inputErrorEl) {
          inputErrorEl.textContent = 'Task cannot be empty.';
          inputErrorEl.classList.remove('hidden');
        }
        const inputEl = document.getElementById('todo-input');
        if (inputEl) { inputEl.focus(); }
        return;
      }

      let id;
      try {
        id = crypto.randomUUID();
      } catch (e) {
        id = Date.now().toString() + Math.random();
      }

      const task = { id: id, text: trimmed, done: false };
      this.tasks.push(task);

      const saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        this.tasks.pop();
        this.showError('Could not save task: ' + saveResult.error);
        return;
      }

      this.renderAll();
      const inputField = document.getElementById('todo-input');
      if (inputField) { inputField.value = ''; }
      this.clearError();
      const inlineErr = document.getElementById('todo-input-error');
      if (inlineErr) {
        inlineErr.textContent = '';
        inlineErr.classList.add('hidden');
      }
    },

    init: function () {
      this.tasks = this.loadFromStorage();
      this.renderAll();

      const self = this;
      const addBtn = document.getElementById('todo-add-btn');
      const inputEl = document.getElementById('todo-input');

      if (addBtn) {
        addBtn.addEventListener('click', function () {
          self.addTask(inputEl ? inputEl.value : '');
        });
      }

      if (inputEl) {
        inputEl.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            self.addTask(inputEl.value);
          }
        });
      }
    },

    renderAll: function () {
      const listEl = document.getElementById('todo-list');
      if (!listEl) { return; }

      listEl.innerHTML = '';

      if (this.tasks.length === 0) {
        const emptyEl = document.createElement('p');
        emptyEl.className = 'empty-state';
        emptyEl.textContent = 'No tasks yet';
        listEl.appendChild(emptyEl);
        return;
      }

      const self = this;
      for (let i = 0; i < this.tasks.length; i++) {
        listEl.appendChild(self.renderTask(this.tasks[i]));
      }
    },

    renderTask: function (task) {
      const self = this;

      const li = document.createElement('li');
      li.className = 'task-item' + (task.done ? ' task-done' : '');
      li.dataset.taskId = task.id;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = task.done;
      checkbox.setAttribute('aria-label', 'Mark "' + task.text + '" as ' + (task.done ? 'not done' : 'done'));
      checkbox.addEventListener('change', function () {
        self.toggleTask(task.id);
      });

      const label = document.createElement('label');
      label.className = 'task-label';
      label.textContent = task.text;

      const actions = document.createElement('div');
      actions.className = 'task-actions';

      const editBtn = document.createElement('button');
      editBtn.className = 'btn-icon';
      editBtn.textContent = 'Edit';
      editBtn.setAttribute('aria-label', 'Edit task: ' + task.text);
      editBtn.addEventListener('click', function () {
        self.setEditMode(task.id);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'btn-icon';
      deleteBtn.textContent = 'Delete';
      deleteBtn.setAttribute('aria-label', 'Delete task: ' + task.text);
      deleteBtn.addEventListener('click', function () {
        self.deleteTask(task.id);
      });

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      li.appendChild(checkbox);
      li.appendChild(label);
      li.appendChild(actions);

      return li;
    }
  };

  return mod;
}

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

function setupTodoDom() {
  document.body.innerHTML = `
    <div id="todo-error" class="error-banner hidden" role="alert" aria-live="polite">
      <span class="error-message"></span>
      <button class="error-dismiss" aria-label="Dismiss to-do error">×</button>
    </div>
    <input type="text" id="todo-input" />
    <div id="todo-input-error" class="input-error hidden" role="alert" aria-live="polite"></div>
    <ul id="todo-list" class="task-list" aria-label="Task list" aria-live="polite"></ul>
  `;
}

// ---------------------------------------------------------------------------
// Unit tests — renderTask
// ---------------------------------------------------------------------------

describe('TodoModule.renderTask', () => {
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('returns an <li> element', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Buy milk', done: false });
    expect(li.tagName).toBe('LI');
  });

  test('li has class task-item for a not-done task', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Buy milk', done: false });
    expect(li.classList.contains('task-item')).toBe(true);
    expect(li.classList.contains('task-done')).toBe(false);
  });

  test('li has both task-item and task-done classes when task.done === true', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '2', text: 'Read book', done: true });
    expect(li.classList.contains('task-item')).toBe(true);
    expect(li.classList.contains('task-done')).toBe(true);
  });

  test('contains a checkbox input', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Task', done: false });
    expect(li.querySelector('input[type="checkbox"]')).not.toBeNull();
  });

  test('checkbox is unchecked for not-done task', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Task', done: false });
    expect(li.querySelector('input[type="checkbox"]').checked).toBe(false);
  });

  test('checkbox is checked for done task', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Task', done: true });
    expect(li.querySelector('input[type="checkbox"]').checked).toBe(true);
  });

  test('label shows the task text', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Write tests', done: false });
    expect(li.querySelector('.task-label').textContent).toBe('Write tests');
  });

  test('contains an Edit button', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Task', done: false });
    expect(Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Edit')).not.toBeUndefined();
  });

  test('contains a Delete button', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: '1', text: 'Task', done: false });
    expect(Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Delete')).not.toBeUndefined();
  });

  test('Edit button click calls setEditMode with task id', () => {
    const mod = makeTodoModule(StorageService);
    const task = { id: 'abc', text: 'Task', done: false };
    const li = mod.renderTask(task);
    Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Edit').click();
    expect(mod.editingId).toBe('abc');
  });

  test('Delete button click removes task from array', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'x1', text: 'Delete me', done: false }];
    const li = mod.renderTask(mod.tasks[0]);
    Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Delete').click();
    expect(mod.tasks.length).toBe(0);
  });

  test('li stores the task id in data-task-id attribute', () => {
    const mod = makeTodoModule(StorageService);
    const li = mod.renderTask({ id: 'tid-42', text: 'Check id', done: false });
    expect(li.dataset.taskId).toBe('tid-42');
  });
});

// ---------------------------------------------------------------------------
// Unit tests — renderAll
// ---------------------------------------------------------------------------

describe('TodoModule.renderAll', () => {
  beforeEach(() => { setupTodoDom(); });
  afterEach(() => { document.body.innerHTML = ''; });

  test('shows "No tasks yet" empty-state when tasks array is empty (Req 8.5)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [];
    mod.renderAll();
    const empty = document.getElementById('todo-list').querySelector('.empty-state');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toBe('No tasks yet');
  });

  test('renders one <li> per task', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [
      { id: '1', text: 'Task one', done: false },
      { id: '2', text: 'Task two', done: true },
      { id: '3', text: 'Task three', done: false }
    ];
    mod.renderAll();
    expect(document.getElementById('todo-list').querySelectorAll('li.task-item').length).toBe(3);
  });

  test('does not show empty-state when tasks exist', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: '1', text: 'Task', done: false }];
    mod.renderAll();
    expect(document.getElementById('todo-list').querySelector('.empty-state')).toBeNull();
  });

  test('clears previous content before re-rendering', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: '1', text: 'First', done: false }];
    mod.renderAll();
    mod.tasks = [{ id: '2', text: 'Second', done: false }];
    mod.renderAll();
    const items = document.getElementById('todo-list').querySelectorAll('li.task-item');
    expect(items.length).toBe(1);
    expect(items[0].querySelector('.task-label').textContent).toBe('Second');
  });

  test('renders tasks in the same order as the tasks array', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [
      { id: '1', text: 'Alpha', done: false },
      { id: '2', text: 'Beta', done: false },
      { id: '3', text: 'Gamma', done: false }
    ];
    mod.renderAll();
    const labels = Array.from(document.getElementById('todo-list').querySelectorAll('.task-label')).map(el => el.textContent);
    expect(labels).toEqual(['Alpha', 'Beta', 'Gamma']);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — loadFromStorage
// ---------------------------------------------------------------------------

describe('TodoModule.loadFromStorage', () => {
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('returns [] when storage has no tasks_dashboard key', () => {
    expect(makeTodoModule(StorageService).loadFromStorage()).toEqual([]);
  });

  test('returns stored array when tasks_dashboard holds valid tasks', () => {
    const tasks = [
      { id: '1', text: 'Buy milk', done: false },
      { id: '2', text: 'Read book', done: true }
    ];
    localStorage.setItem('tasks_dashboard', JSON.stringify(tasks));
    expect(makeTodoModule(StorageService).loadFromStorage()).toEqual(tasks);
  });

  test('returns [] and shows error banner when storage is unavailable', () => {
    const unavailable = {
      get: () => ({ ok: false, error: 'Storage unavailable' }),
      set: () => ({ ok: false, error: 'Storage unavailable' })
    };
    const mod = makeTodoModule(unavailable);
    const result = mod.loadFromStorage();
    expect(result).toEqual([]);
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toContain('Storage unavailable');
  });

  test('returns [] when stored value is not an array', () => {
    localStorage.setItem('tasks_dashboard', JSON.stringify('unexpected'));
    expect(makeTodoModule(StorageService).loadFromStorage()).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — saveToStorage
// ---------------------------------------------------------------------------

describe('TodoModule.saveToStorage', () => {
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('returns { ok: true } when saving succeeds', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: '1', text: 'Write tests', done: false }];
    expect(mod.saveToStorage().ok).toBe(true);
  });

  test('persists tasks array to tasks_dashboard key', () => {
    const tasks = [
      { id: '1', text: 'Task one', done: false },
      { id: '2', text: 'Task two', done: true }
    ];
    const mod = makeTodoModule(StorageService);
    mod.tasks = tasks;
    mod.saveToStorage();
    expect(JSON.parse(localStorage.getItem('tasks_dashboard'))).toEqual(tasks);
  });

  test('saves empty array when tasks is []', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [];
    mod.saveToStorage();
    expect(JSON.parse(localStorage.getItem('tasks_dashboard'))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — showError / clearError
// ---------------------------------------------------------------------------

describe('TodoModule.showError and clearError', () => {
  beforeEach(() => { setupTodoDom(); });
  afterEach(() => { document.body.innerHTML = ''; });

  test('showError removes "hidden" class and sets message', () => {
    const mod = makeTodoModule(StorageService);
    mod.showError('Something went wrong');
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toBe('Something went wrong');
  });

  test('clearError adds "hidden" class and empties message', () => {
    const mod = makeTodoModule(StorageService);
    mod.showError('Error!');
    mod.clearError();
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(true);
    expect(banner.querySelector('.error-message').textContent).toBe('');
  });
});

// ---------------------------------------------------------------------------
// Unit tests — addTask
// ---------------------------------------------------------------------------

describe('TodoModule.addTask', () => {
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('adds a task to the tasks array on valid input (Req 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('Buy groceries');
    expect(mod.tasks.length).toBe(1);
    expect(mod.tasks[0].text).toBe('Buy groceries');
  });

  test('trims leading/trailing whitespace before storing (Req 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('  Trim me  ');
    expect(mod.tasks[0].text).toBe('Trim me');
  });

  test('assigns a string id to each new task (Req 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('Task with id');
    expect(typeof mod.tasks[0].id).toBe('string');
    expect(mod.tasks[0].id.length).toBeGreaterThan(0);
  });

  test('sets done to false for new tasks (Req 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('New task');
    expect(mod.tasks[0].done).toBe(false);
  });

  test('persists new task to localStorage (Req 9.4)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('Persist me');
    const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
    expect(stored).toHaveLength(1);
    expect(stored[0].text).toBe('Persist me');
  });

  test('clears the input field after successful add (Req 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    document.getElementById('todo-input').value = 'Some task';
    mod.addTask('Some task');
    expect(document.getElementById('todo-input').value).toBe('');
  });

  test('renders the task in the DOM after successful add (Req 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('Visible task');
    const items = document.getElementById('todo-list').querySelectorAll('li.task-item');
    expect(items.length).toBe(1);
    expect(items[0].querySelector('.task-label').textContent).toBe('Visible task');
  });

  test('empty string is rejected — shows inline error (Req 5.3)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('');
    expect(mod.tasks.length).toBe(0);
    const inlineErr = document.getElementById('todo-input-error');
    expect(inlineErr.classList.contains('hidden')).toBe(false);
    expect(inlineErr.textContent).toBeTruthy();
  });

  test('whitespace-only string is rejected — shows inline error (Req 5.3)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('   ');
    expect(mod.tasks.length).toBe(0);
    const inlineErr = document.getElementById('todo-input-error');
    expect(inlineErr.classList.contains('hidden')).toBe(false);
  });

  test('rejected input does not write to storage (Req 5.3)', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('');
    expect(localStorage.getItem('tasks_dashboard')).toBeNull();
  });

  test('on save failure, task is not added to tasks array (Req 5.4)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.addTask('Will fail');
    expect(mod.tasks.length).toBe(0);
  });

  test('on save failure, error banner is shown (Req 5.4)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.addTask('Will fail');
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(false);
  });

  test('on save failure, DOM is not updated (Req 5.4)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.addTask('Will fail');
    expect(document.getElementById('todo-list').querySelectorAll('li.task-item').length).toBe(0);
  });

  test('multiple tasks get distinct ids', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('Task one');
    mod.addTask('Task two');
    expect(mod.tasks[0].id).not.toBe(mod.tasks[1].id);
  });

  test('successful add clears any previous inline error', () => {
    const mod = makeTodoModule(StorageService);
    mod.addTask('');
    mod.addTask('Valid task');
    const inlineErr = document.getElementById('todo-input-error');
    expect(inlineErr.classList.contains('hidden')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Unit tests — toggleTask
// ---------------------------------------------------------------------------

describe('TodoModule.toggleTask', () => {
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('flips done from false to true (Req 7.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 't1', text: 'Read', done: false }];
    mod.renderAll();
    mod.toggleTask('t1');
    expect(mod.tasks[0].done).toBe(true);
  });

  test('flips done from true to false (Req 7.3)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 't1', text: 'Read', done: true }];
    mod.renderAll();
    mod.toggleTask('t1');
    expect(mod.tasks[0].done).toBe(false);
  });

  test('persists the updated done state to localStorage (Req 7.6)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 't1', text: 'Read', done: false }];
    mod.renderAll();
    mod.toggleTask('t1');
    const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
    expect(stored[0].done).toBe(true);
  });

  test('re-renders the task item with task-done class after toggling to done (Req 7.4)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 't1', text: 'Read', done: false }];
    mod.renderAll();
    mod.toggleTask('t1');
    const li = document.getElementById('todo-list').querySelector('[data-task-id="t1"]');
    expect(li.classList.contains('task-done')).toBe(true);
  });

  test('re-renders the task item without task-done class after toggling to not-done (Req 7.5)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 't1', text: 'Read', done: true }];
    mod.renderAll();
    mod.toggleTask('t1');
    const li = document.getElementById('todo-list').querySelector('[data-task-id="t1"]');
    expect(li.classList.contains('task-done')).toBe(false);
  });

  test('on save failure, done is rolled back to previous value (Req 7.7)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [{ id: 't1', text: 'Read', done: false }];
    mod.renderAll();
    mod.toggleTask('t1');
    expect(mod.tasks[0].done).toBe(false);
  });

  test('on save failure, error banner is shown (Req 7.7)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [{ id: 't1', text: 'Read', done: false }];
    mod.renderAll();
    mod.toggleTask('t1');
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toContain('Quota exceeded');
  });

  test('on save failure, DOM re-renders task with original done state (Req 7.7)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [{ id: 't1', text: 'Read', done: false }];
    mod.renderAll();
    mod.toggleTask('t1');
    // After rollback, the li should NOT have task-done
    const li = document.getElementById('todo-list').querySelector('[data-task-id="t1"]');
    expect(li.classList.contains('task-done')).toBe(false);
  });

  test('does nothing when id is not found', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 't1', text: 'Read', done: false }];
    mod.renderAll();
    mod.toggleTask('nonexistent');
    expect(mod.tasks[0].done).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests — toggleTask
// ---------------------------------------------------------------------------

describe('Property 18: Completion toggle is a round-trip', () => {
  // Feature: todo-list-life-dashboard, Property 18: double-toggle restores original done state
  // Validates: Requirements 7.2, 7.3, 7.6
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('double-toggle restores original done state and storage reflects final state', () => {
    fc.assert(
      fc.property(
        fc.record({
          id: fc.string({ minLength: 1, maxLength: 20 }),
          text: fc.string({ minLength: 1, maxLength: 200 }),
          done: fc.boolean()
        }),
        (task) => {
          setupTodoDom();
          StorageService.init();
          localStorage.clear();

          const mod = makeTodoModule(StorageService);
          const originalDone = task.done;
          mod.tasks = [{ id: task.id, text: task.text, done: task.done }];
          mod.renderAll();

          // First toggle
          mod.toggleTask(task.id);
          expect(mod.tasks[0].done).toBe(!originalDone);

          // Second toggle — round trip
          mod.toggleTask(task.id);
          expect(mod.tasks[0].done).toBe(originalDone);

          // Storage must reflect final state
          const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
          expect(stored[0].done).toBe(originalDone);

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 200 }
    );
  });
});



describe('Property 12: Adding any valid task trims and stores it', () => {
  // Feature: todo-list-life-dashboard, Property 12: adding any valid task trims and stores it
  // Validates: Requirements 5.2, 9.4, 9.6
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('any non-empty, non-whitespace string is stored trimmed in memory and localStorage', () => {
    fc.assert(
      fc.property(
        // Generate strings that have at least one non-whitespace character
        fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
        (rawText) => {
          setupTodoDom();
          StorageService.init();
          localStorage.clear();

          const mod = makeTodoModule(StorageService);
          mod.addTask(rawText);

          // Task must be in memory
          expect(mod.tasks.length).toBe(1);
          expect(mod.tasks[0].text).toBe(rawText.trim());

          // Task must be in localStorage under tasks_dashboard
          const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
          expect(Array.isArray(stored)).toBe(true);
          expect(stored.length).toBe(1);
          expect(stored[0].text).toBe(rawText.trim());

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 13: Whitespace-only task inputs are rejected', () => {
  // Feature: todo-list-life-dashboard, Property 13: whitespace-only inputs are rejected
  // Validates: Requirements 5.3
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('any whitespace-only string (including empty) does not add a task or write to storage', () => {
    fc.assert(
      fc.property(
        // Generate strings composed entirely of whitespace characters, or the empty string
        fc.oneof(
          fc.constant(''),
          fc.stringOf(fc.constantFrom(' ', '\t', '\n', '\r'))
        ),
        (wsText) => {
          setupTodoDom();
          StorageService.init();
          localStorage.clear();

          const mod = makeTodoModule(StorageService);
          const lengthBefore = mod.tasks.length;
          mod.addTask(wsText);

          // Task array must not grow
          expect(mod.tasks.length).toBe(lengthBefore);

          // Nothing must be written to storage
          expect(localStorage.getItem('tasks_dashboard')).toBeNull();

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 19: Done tasks receive strikethrough CSS class; not-done tasks do not', () => {
  // Feature: todo-list-life-dashboard, Property 19
  // Validates: Requirements 7.4, 7.5
  beforeEach(() => { setupTodoDom(); });
  afterEach(() => { document.body.innerHTML = ''; });

  test('task-done class matches task.done for any task', () => {
    const mod = makeTodoModule(StorageService);
    fc.assert(
      fc.property(
        fc.record({
          id: fc.string({ minLength: 1, maxLength: 20 }),
          text: fc.string({ minLength: 1, maxLength: 200 }),
          done: fc.boolean()
        }),
        (task) => {
          const li = mod.renderTask(task);
          if (task.done) {
            expect(li.classList.contains('task-done')).toBe(true);
          } else {
            expect(li.classList.contains('task-done')).toBe(false);
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 21: loadFromStorage is a round-trip for any serialized task array', () => {
  // Feature: todo-list-life-dashboard, Property 21
  // Validates: Requirements 9.1
  beforeEach(() => {
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => { localStorage.clear(); });

  test('round-trips any array of task objects through storage', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            text: fc.string({ minLength: 1, maxLength: 500 }),
            done: fc.boolean()
          }),
          { maxLength: 50 }
        ),
        (tasks) => {
          localStorage.setItem('tasks_dashboard', JSON.stringify(tasks));
          expect(makeTodoModule(StorageService).loadFromStorage()).toEqual(tasks);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 22: saveToStorage always uses the tasks_ prefixed key', () => {
  // Feature: todo-list-life-dashboard, Property 22
  // Validates: Requirements 9.6, 13.4
  test('every saveToStorage call writes only to a tasks_-prefixed key', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            text: fc.string({ minLength: 1, maxLength: 500 }),
            done: fc.boolean()
          }),
          { maxLength: 50 }
        ),
        (tasks) => {
          const writtenKeys = [];
          const trackingStorage = {
            get: () => ({ ok: true, value: null }),
            set: (key) => { writtenKeys.push(key); return { ok: true }; }
          };
          const mod = makeTodoModule(trackingStorage);
          mod.tasks = tasks;
          mod.saveToStorage();
          writtenKeys.forEach((k) => expect(k.startsWith('tasks_')).toBe(true));
          expect(writtenKeys.length).toBe(1);
          expect(writtenKeys[0]).toBe('tasks_dashboard');
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// Unit tests — deleteTask
// ---------------------------------------------------------------------------

describe('TodoModule.deleteTask', () => {
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('removes the task from the tasks array (Req 8.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [
      { id: 'a', text: 'Alpha', done: false },
      { id: 'b', text: 'Beta',  done: false }
    ];
    mod.deleteTask('a');
    expect(mod.tasks.length).toBe(1);
    expect(mod.tasks[0].id).toBe('b');
  });

  test('persists the removal to localStorage (Req 8.3)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [
      { id: 'a', text: 'Alpha', done: false },
      { id: 'b', text: 'Beta',  done: false }
    ];
    mod.deleteTask('a');
    const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
    expect(stored.length).toBe(1);
    expect(stored[0].id).toBe('b');
  });

  test('calls renderAll — DOM no longer contains the deleted task (Req 8.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [
      { id: 'a', text: 'Alpha', done: false },
      { id: 'b', text: 'Beta',  done: false }
    ];
    mod.renderAll();
    mod.deleteTask('a');
    const listEl = document.getElementById('todo-list');
    expect(listEl.querySelector('[data-task-id="a"]')).toBeNull();
    expect(listEl.querySelector('[data-task-id="b"]')).not.toBeNull();
  });

  test('shows empty-state when last task is deleted (Req 8.5)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'only', text: 'Only task', done: false }];
    mod.renderAll();
    mod.deleteTask('only');
    const empty = document.getElementById('todo-list').querySelector('.empty-state');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toBe('No tasks yet');
  });

  test('does nothing when id is not found', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Alpha', done: false }];
    mod.deleteTask('nonexistent');
    expect(mod.tasks.length).toBe(1);
  });

  test('on save failure, task is re-inserted at original index (Req 8.4)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [
      { id: 'a', text: 'Alpha', done: false },
      { id: 'b', text: 'Beta',  done: false },
      { id: 'c', text: 'Gamma', done: false }
    ];
    mod.renderAll();
    mod.deleteTask('b');
    expect(mod.tasks.length).toBe(3);
    expect(mod.tasks[1].id).toBe('b');
  });

  test('on save failure, error banner is shown (Req 8.4)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [{ id: 'a', text: 'Alpha', done: false }];
    mod.renderAll();
    mod.deleteTask('a');
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toContain('Quota exceeded');
  });

  test('on save failure, DOM is restored with the task still present (Req 8.4)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [{ id: 'a', text: 'Alpha', done: false }];
    mod.renderAll();
    mod.deleteTask('a');
    const listEl = document.getElementById('todo-list');
    expect(listEl.querySelector('[data-task-id="a"]')).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Property-based tests — deleteTask
// ---------------------------------------------------------------------------

describe('Property 20: Deleting a task removes it from memory and storage', () => {
  // Feature: todo-list-life-dashboard, Property 20
  // Validates: Requirements 8.2, 8.3
  beforeEach(() => {
    setupTodoDom();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('deleted task id is absent from in-memory array and localStorage', () => {
    fc.assert(
      fc.property(
        // Generate a non-empty array of tasks
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            text: fc.string({ minLength: 1, maxLength: 200 }),
            done: fc.boolean()
          }),
          { minLength: 1, maxLength: 20 }
        ).filter(arr => {
          // Ensure all ids are unique
          const ids = arr.map(t => t.id);
          return new Set(ids).size === ids.length;
        }),
        // Pick a random valid index to delete
        fc.integer({ min: 0, max: 19 }),
        (tasks, rawIndex) => {
          setupTodoDom();
          StorageService.init();
          localStorage.clear();

          const index = rawIndex % tasks.length;
          const targetId = tasks[index].id;

          const mod = makeTodoModule(StorageService);
          mod.tasks = tasks.map(t => ({ id: t.id, text: t.text, done: t.done }));
          mod.renderAll();

          mod.deleteTask(targetId);

          // Not in memory
          const inMemory = mod.tasks.some(t => t.id === targetId);
          expect(inMemory).toBe(false);

          // Not in storage
          const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
          expect(Array.isArray(stored)).toBe(true);
          const inStorage = stored.some(t => t.id === targetId);
          expect(inStorage).toBe(false);

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// DOM helper — includes Add button (matches real index.html structure)
// ---------------------------------------------------------------------------

function setupTodoDomWithForm() {
  document.body.innerHTML = `
    <div id="todo-error" class="error-banner hidden" role="alert" aria-live="polite">
      <span class="error-message"></span>
      <button class="error-dismiss" aria-label="Dismiss to-do error">×</button>
    </div>
    <input type="text" id="todo-input" maxlength="500" />
    <div id="todo-input-error" class="input-error hidden" role="alert" aria-live="polite"></div>
    <button id="todo-add-btn" class="btn btn-primary" aria-label="Add task">Add</button>
    <ul id="todo-list" class="task-list" aria-label="Task list" aria-live="polite"></ul>
  `;
}

// ---------------------------------------------------------------------------
// Unit tests — TodoModule.init (Req 9.1, 9.2, 9.3)
// ---------------------------------------------------------------------------

describe('TodoModule.init', () => {
  beforeEach(() => {
    setupTodoDomWithForm();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('loads tasks from storage and populates tasks array (Req 9.1)', () => {
    const tasks = [
      { id: '1', text: 'Persisted task', done: false },
      { id: '2', text: 'Done task', done: true }
    ];
    localStorage.setItem('tasks_dashboard', JSON.stringify(tasks));

    const mod = makeTodoModule(StorageService);
    mod.init();

    expect(mod.tasks).toEqual(tasks);
  });

  test('renders persisted tasks in the DOM after init (Req 9.1)', () => {
    const tasks = [
      { id: '1', text: 'Persisted task', done: false },
      { id: '2', text: 'Done task', done: true }
    ];
    localStorage.setItem('tasks_dashboard', JSON.stringify(tasks));

    const mod = makeTodoModule(StorageService);
    mod.init();

    const items = document.getElementById('todo-list').querySelectorAll('li.task-item');
    expect(items.length).toBe(2);
  });

  test('shows empty state when no tasks in storage (Req 9.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.init();

    expect(mod.tasks).toEqual([]);
    const empty = document.getElementById('todo-list').querySelector('.empty-state');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toBe('No tasks yet');
  });

  test('shows empty state and error banner when storage read fails (Req 9.3)', () => {
    const failStorage = {
      get: () => ({ ok: false, error: 'Storage unavailable' }),
      set: () => ({ ok: false, error: 'Storage unavailable' })
    };

    const mod = makeTodoModule(failStorage);
    mod.init();

    expect(mod.tasks).toEqual([]);
    const empty = document.getElementById('todo-list').querySelector('.empty-state');
    expect(empty).not.toBeNull();
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toContain('Storage unavailable');
  });

  test('Add button click calls addTask with input value (Req 5.1, 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.init();

    const inputEl = document.getElementById('todo-input');
    const addBtn = document.getElementById('todo-add-btn');

    inputEl.value = 'Click-added task';
    addBtn.click();

    expect(mod.tasks.length).toBe(1);
    expect(mod.tasks[0].text).toBe('Click-added task');
    expect(inputEl.value).toBe('');
  });

  test('Enter key on input calls addTask with input value (Req 5.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.init();

    const inputEl = document.getElementById('todo-input');
    inputEl.value = 'Enter-added task';

    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    inputEl.dispatchEvent(enterEvent);

    expect(mod.tasks.length).toBe(1);
    expect(mod.tasks[0].text).toBe('Enter-added task');
    expect(inputEl.value).toBe('');
  });

  test('non-Enter keydown does not add a task', () => {
    const mod = makeTodoModule(StorageService);
    mod.init();

    const inputEl = document.getElementById('todo-input');
    inputEl.value = 'Should not be added';

    const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true });
    inputEl.dispatchEvent(tabEvent);

    expect(mod.tasks.length).toBe(0);
  });

  test('tasks array reflects correct completion state after init (Req 9.1)', () => {
    const tasks = [
      { id: '1', text: 'Done task', done: true }
    ];
    localStorage.setItem('tasks_dashboard', JSON.stringify(tasks));

    const mod = makeTodoModule(StorageService);
    mod.init();

    expect(mod.tasks[0].done).toBe(true);
    const li = document.getElementById('todo-list').querySelector('[data-task-id="1"]');
    expect(li.classList.contains('task-done')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// DOM helper — includes Add button + a second input for edit mode tests
// ---------------------------------------------------------------------------

function setupTodoDomForEdit() {
  document.body.innerHTML = `
    <div id="todo-error" class="error-banner hidden" role="alert" aria-live="polite">
      <span class="error-message"></span>
      <button class="error-dismiss" aria-label="Dismiss to-do error">×</button>
    </div>
    <input type="text" id="todo-input" maxlength="500" />
    <div id="todo-input-error" class="input-error hidden" role="alert" aria-live="polite"></div>
    <button id="todo-add-btn" class="btn btn-primary" aria-label="Add task">Add</button>
    <ul id="todo-list" class="task-list" aria-label="Task list" aria-live="polite"></ul>
  `;
}

// ---------------------------------------------------------------------------
// Unit tests — setEditMode
// ---------------------------------------------------------------------------

describe('TodoModule.setEditMode', () => {
  beforeEach(() => {
    setupTodoDomForEdit();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('sets editingId to the given id (Req 6.1)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Task A', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    expect(mod.editingId).toBe('a');
  });

  test('sets editingId to null when called with null (Req 6.3)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Task A', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.setEditMode(null);
    expect(mod.editingId).toBeNull();
  });

  test('replaces the <label> with an <input> pre-populated with task text (Req 6.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Task A', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    const li = document.querySelector('[data-task-id="a"]');
    expect(li.querySelector('.task-edit-input')).not.toBeNull();
    expect(li.querySelector('.task-edit-input').value).toBe('Task A');
    expect(li.querySelector('.task-label')).toBeNull();
  });

  test('edit input value equals the exact task text (Property 14, Req 6.2)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'b', text: 'Hello World', done: false }];
    mod.renderAll();
    mod.setEditMode('b');
    const li = document.querySelector('[data-task-id="b"]');
    expect(li.querySelector('.task-edit-input').value).toBe('Hello World');
  });

  test('switching to a second task discards unsaved DOM changes on the first (Req 6.3)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [
      { id: 'a', text: 'Task A', done: false },
      { id: 'b', text: 'Task B', done: false }
    ];
    mod.renderAll();
    mod.setEditMode('a');
    // Manually change the edit input value (unsaved)
    const editInput = document.querySelector('[data-task-id="a"] .task-edit-input');
    editInput.value = 'UNSAVED CHANGE';
    // Now switch to task B — task A should revert to its original display
    mod.setEditMode('b');
    const liA = document.querySelector('[data-task-id="a"]');
    expect(liA.querySelector('.task-label')).not.toBeNull();
    expect(liA.querySelector('.task-label').textContent).toBe('Task A');
    expect(liA.querySelector('.task-edit-input')).toBeNull();
  });

  test('a Save button appears in the actions area when in edit mode', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Task A', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    const li = document.querySelector('[data-task-id="a"]');
    const saveBtn = Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Save');
    expect(saveBtn).toBeDefined();
  });

  test('a Cancel button appears in the actions area when in edit mode', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Task A', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    const li = document.querySelector('[data-task-id="a"]');
    const cancelBtn = Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Cancel');
    expect(cancelBtn).toBeDefined();
  });

  test('pressing Cancel restores original task label and exits edit mode (Req 6.6)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Original', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    const li = document.querySelector('[data-task-id="a"]');
    const cancelBtn = Array.from(li.querySelectorAll('button')).find(b => b.textContent === 'Cancel');
    cancelBtn.click();
    expect(mod.editingId).toBeNull();
    const liAfter = document.querySelector('[data-task-id="a"]');
    expect(liAfter.querySelector('.task-label')).not.toBeNull();
    expect(liAfter.querySelector('.task-label').textContent).toBe('Original');
  });

  test('pressing Escape restores original task label and exits edit mode (Req 6.6)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Original', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    const editInput = document.querySelector('[data-task-id="a"] .task-edit-input');
    editInput.value = 'Modified but not saved';
    const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    editInput.dispatchEvent(escEvent);
    expect(mod.editingId).toBeNull();
    const liAfter = document.querySelector('[data-task-id="a"]');
    expect(liAfter.querySelector('.task-label')).not.toBeNull();
    expect(liAfter.querySelector('.task-label').textContent).toBe('Original');
  });
});

// ---------------------------------------------------------------------------
// Unit tests — editTask
// ---------------------------------------------------------------------------

describe('TodoModule.editTask', () => {
  beforeEach(() => {
    setupTodoDomForEdit();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('trims the input and updates task text on success (Req 6.4)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Old text', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.editTask('a', '  New text  ');
    expect(mod.tasks[0].text).toBe('New text');
  });

  test('persists the updated text to localStorage (Req 6.7)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Old text', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.editTask('a', 'Updated text');
    const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
    expect(stored[0].text).toBe('Updated text');
  });

  test('exits edit mode on success (Req 6.4)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Old text', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.editTask('a', 'New text');
    expect(mod.editingId).toBeNull();
  });

  test('calls renderAll on success — label shows new text', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Old text', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.editTask('a', 'Saved text');
    const li = document.querySelector('[data-task-id="a"]');
    expect(li.querySelector('.task-label')).not.toBeNull();
    expect(li.querySelector('.task-label').textContent).toBe('Saved text');
  });

  test('empty trimmed text retains edit mode and does not update task (Req 6.5)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Original', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.editTask('a', '   ');
    expect(mod.tasks[0].text).toBe('Original');
    expect(mod.editingId).toBe('a');
  });

  test('empty trimmed text does not write to storage (Req 6.5)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Original', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    // No previous save — storage is empty
    mod.editTask('a', '');
    expect(localStorage.getItem('tasks_dashboard')).toBeNull();
  });

  test('on save failure, original task text is restored (Req 6.8)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [{ id: 'a', text: 'Original', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.editTask('a', 'New text');
    expect(mod.tasks[0].text).toBe('Original');
  });

  test('on save failure, error banner is shown (Req 6.8)', () => {
    const failStorage = {
      get: () => ({ ok: true, value: null }),
      set: () => ({ ok: false, error: 'Quota exceeded' })
    };
    const mod = makeTodoModule(failStorage);
    mod.tasks = [{ id: 'a', text: 'Original', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    mod.editTask('a', 'New text');
    const banner = document.getElementById('todo-error');
    expect(banner.classList.contains('hidden')).toBe(false);
    expect(banner.querySelector('.error-message').textContent).toContain('Quota exceeded');
  });

  test('pressing Enter confirms the edit (Req 6.4)', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Old text', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    const editInput = document.querySelector('[data-task-id="a"] .task-edit-input');
    editInput.value = 'Confirmed via Enter';
    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    editInput.dispatchEvent(enterEvent);
    expect(mod.tasks[0].text).toBe('Confirmed via Enter');
    expect(mod.editingId).toBeNull();
  });

  test('pressing Save button confirms the edit', () => {
    const mod = makeTodoModule(StorageService);
    mod.tasks = [{ id: 'a', text: 'Old text', done: false }];
    mod.renderAll();
    mod.setEditMode('a');
    const editInput = document.querySelector('[data-task-id="a"] .task-edit-input');
    editInput.value = 'Saved via button';
    const saveBtn = Array.from(document.querySelector('[data-task-id="a"]').querySelectorAll('button')).find(b => b.textContent === 'Save');
    saveBtn.click();
    expect(mod.tasks[0].text).toBe('Saved via button');
    expect(mod.editingId).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Property-based tests — setEditMode / editTask
// ---------------------------------------------------------------------------

describe('Property 14: Edit pre-populates with the current task description', () => {
  // Feature: todo-list-life-dashboard, Property 14
  // Validates: Requirements 6.2
  beforeEach(() => {
    setupTodoDomForEdit();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('edit input is pre-populated with the exact task text for any task', () => {
    fc.assert(
      fc.property(
        fc.record({
          id: fc.string({ minLength: 1, maxLength: 20 }),
          text: fc.string({ minLength: 1, maxLength: 200 }).filter(s => s.trim().length > 0),
          done: fc.boolean()
        }),
        (task) => {
          setupTodoDomForEdit();
          StorageService.init();
          localStorage.clear();

          const mod = makeTodoModule(StorageService);
          mod.tasks = [{ id: task.id, text: task.text, done: task.done }];
          mod.renderAll();
          mod.setEditMode(task.id);

          // Find li safely without CSS selector injection
          const listEl = document.getElementById('todo-list');
          let li = null;
          if (listEl) {
            const kids = listEl.children;
            for (let k = 0; k < kids.length; k++) {
              if (kids[k].dataset && kids[k].dataset.taskId === task.id) { li = kids[k]; break; }
            }
          }
          const editInput = li ? li.querySelector('.task-edit-input') : null;
          expect(editInput).not.toBeNull();
          expect(editInput.value).toBe(task.text);

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Property 15: Only one task is in edit mode at a time', () => {
  // Feature: todo-list-life-dashboard, Property 15
  // Validates: Requirements 6.3
  beforeEach(() => {
    setupTodoDomForEdit();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('when edit mode switches to task B, task A returns to display mode', () => {
    fc.assert(
      fc.property(
        fc.record({
          id: fc.constant('task-a'),
          text: fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
          done: fc.boolean()
        }),
        fc.record({
          id: fc.constant('task-b'),
          text: fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
          done: fc.boolean()
        }),
        (taskA, taskB) => {
          setupTodoDomForEdit();
          StorageService.init();
          localStorage.clear();

          const mod = makeTodoModule(StorageService);
          mod.tasks = [
            { id: taskA.id, text: taskA.text, done: taskA.done },
            { id: taskB.id, text: taskB.text, done: taskB.done }
          ];
          mod.renderAll();

          // Enter edit mode for A
          mod.setEditMode(taskA.id);
          expect(mod.editingId).toBe(taskA.id);

          // Switch to B — A must return to display mode
          mod.setEditMode(taskB.id);
          expect(mod.editingId).toBe(taskB.id);

          // A's li should have the label back, not the input
          const liA = document.querySelector('[data-task-id="task-a"]');
          expect(liA).not.toBeNull();
          expect(liA.querySelector('.task-label')).not.toBeNull();
          expect(liA.querySelector('.task-edit-input')).toBeNull();

          // B's li should have the input
          const liB = document.querySelector('[data-task-id="task-b"]');
          expect(liB).not.toBeNull();
          expect(liB.querySelector('.task-edit-input')).not.toBeNull();

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 50 }
    );
  });
});

describe('Property 16: Confirming a valid edit updates the task description', () => {
  // Feature: todo-list-life-dashboard, Property 16
  // Validates: Requirements 6.4, 6.7
  beforeEach(() => {
    setupTodoDomForEdit();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('any non-empty non-whitespace edit string updates task text in memory and storage', () => {
    fc.assert(
      fc.property(
        fc.record({
          id: fc.string({ minLength: 1, maxLength: 20 }),
          text: fc.string({ minLength: 1, maxLength: 200 }).filter(s => s.trim().length > 0),
          done: fc.boolean()
        }),
        fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
        (task, editText) => {
          setupTodoDomForEdit();
          StorageService.init();
          localStorage.clear();

          const mod = makeTodoModule(StorageService);
          mod.tasks = [{ id: task.id, text: task.text, done: task.done }];
          mod.renderAll();
          mod.setEditMode(task.id);
          mod.editTask(task.id, editText);

          // Memory
          expect(mod.tasks[0].text).toBe(editText.trim());

          // Storage
          const stored = JSON.parse(localStorage.getItem('tasks_dashboard'));
          expect(stored[0].text).toBe(editText.trim());

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Property 17: Canceling an edit restores the original description', () => {
  // Feature: todo-list-life-dashboard, Property 17
  // Validates: Requirements 6.6
  beforeEach(() => {
    setupTodoDomForEdit();
    StorageService.init();
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  test('after cancel the task text in DOM and memory equals the original', () => {
    fc.assert(
      fc.property(
        fc.record({
          id: fc.string({ minLength: 1, maxLength: 20 }),
          text: fc.string({ minLength: 1, maxLength: 200 }).filter(s => s.trim().length > 0),
          done: fc.boolean()
        }),
        fc.string({ maxLength: 200 }),
        (task, modifiedText) => {
          setupTodoDomForEdit();
          StorageService.init();
          localStorage.clear();

          const mod = makeTodoModule(StorageService);
          const originalText = task.text;
          mod.tasks = [{ id: task.id, text: task.text, done: task.done }];
          mod.renderAll();

          mod.setEditMode(task.id);

          // Simulate user typing (change input value, do NOT confirm)
          // Find li safely without CSS selector injection
          const listEl = document.getElementById('todo-list');
          let editInputEl = null;
          if (listEl) {
            const kids = listEl.children;
            for (let k = 0; k < kids.length; k++) {
              if (kids[k].dataset && kids[k].dataset.taskId === task.id) {
                editInputEl = kids[k].querySelector('.task-edit-input');
                break;
              }
            }
          }
          if (editInputEl) { editInputEl.value = modifiedText; }

          // Cancel
          mod.setEditMode(null);
          mod.renderAll();

          // Memory must be unchanged
          expect(mod.tasks[0].text).toBe(originalText);

          // DOM label must show original text — find li safely
          const listEl2 = document.getElementById('todo-list');
          let liAfter = null;
          if (listEl2) {
            const kids2 = listEl2.children;
            for (let k = 0; k < kids2.length; k++) {
              if (kids2[k].dataset && kids2[k].dataset.taskId === task.id) { liAfter = kids2[k]; break; }
            }
          }
          expect(liAfter).not.toBeNull();
          expect(liAfter.querySelector('.task-label')).not.toBeNull();
          expect(liAfter.querySelector('.task-label').textContent).toBe(originalText);

          localStorage.clear();
          document.body.innerHTML = '';
        }
      ),
      { numRuns: 100 }
    );
  });
});
