'use strict';

document.addEventListener('DOMContentLoaded', function () {

  // ==========================================================
  // StorageService
  // Wraps localStorage with error handling. All modules use
  // this exclusively — no direct localStorage calls elsewhere.
  // ==========================================================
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

  // ==========================================================
  // ThemeModule
  // Manages light/dark theme toggle and persistence.
  // ==========================================================
  const ThemeModule = {
    init: function () {
      // Read current theme state from the <html> class (set by inline script)
      var isDark = document.documentElement.classList.contains('dark');
      var toggleBtn = document.getElementById('theme-toggle');
      if (toggleBtn) {
        toggleBtn.textContent = isDark ? '☀️ Light' : '🌙 Dark';
        toggleBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        toggleBtn.addEventListener('click', function () {
          ThemeModule.toggle();
        });
      }
    },

    toggle: function () {
      var htmlEl = document.documentElement;
      var isDark = htmlEl.classList.contains('dark');
      if (isDark) {
        htmlEl.classList.remove('dark');
        StorageService.set('theme_dashboard', 'light');
      } else {
        htmlEl.classList.add('dark');
        StorageService.set('theme_dashboard', 'dark');
      }
      var nowDark = htmlEl.classList.contains('dark');
      var toggleBtn = document.getElementById('theme-toggle');
      if (toggleBtn) {
        toggleBtn.textContent = nowDark ? '☀️ Light' : '🌙 Dark';
        toggleBtn.setAttribute('aria-label', nowDark ? 'Switch to light mode' : 'Switch to dark mode');
      }
    }
  };

  // ==========================================================
  // GreetingModule
  // Manages the Greeting panel: time, date, greeting text,
  // and custom name input.
  // ==========================================================
  const GreetingModule = {
    _name: '',

    showError: function (message) {
      var banner = document.getElementById('greeting-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = message; }
      banner.classList.remove('hidden');
      var dismissBtn = banner.querySelector('.error-dismiss');
      if (dismissBtn) {
        dismissBtn.onclick = function () { GreetingModule.clearError(); };
      }
    },

    clearError: function () {
      var banner = document.getElementById('greeting-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = ''; }
      banner.classList.add('hidden');
    },

    init: function () {
      // Load persisted name
      var result = StorageService.get('name_dashboard');
      if (result.ok && typeof result.value === 'string') {
        this._name = result.value;
      }

      // Populate name input with current saved name
      var nameInput = document.getElementById('greeting-name-input');
      if (nameInput) {
        nameInput.value = this._name;
      }

      // Wire save button
      var self = this;
      var saveBtn = document.getElementById('greeting-name-save');
      if (saveBtn) {
        saveBtn.addEventListener('click', function () {
          self.saveName();
        });
      }
      if (nameInput) {
        nameInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { self.saveName(); }
        });
      }

      this.render();
      setInterval(function () {
        GreetingModule.render();
      }, 60000);
    },

    saveName: function () {
      var nameInput = document.getElementById('greeting-name-input');
      var nameErrEl = document.getElementById('greeting-name-error');
      var raw = nameInput ? nameInput.value : '';
      var trimmed = raw.trim();

      if (trimmed === '') {
        if (nameErrEl) {
          nameErrEl.textContent = 'Name cannot be empty.';
          nameErrEl.classList.remove('hidden');
        }
        if (nameInput) { nameInput.focus(); }
        return;
      }

      if (nameErrEl) {
        nameErrEl.textContent = '';
        nameErrEl.classList.add('hidden');
      }

      this._name = trimmed;
      StorageService.set('name_dashboard', trimmed);
      if (nameInput) { nameInput.value = trimmed; }
      this.render();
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
        var fullGreeting = this._name ? greeting + ', ' + this._name + '!' : greeting;
        messageEl.textContent = fullGreeting;
        messageEl.setAttribute('aria-label', fullGreeting);
      }
    },

    getGreeting: function (hour) {
      if (hour >= 5 && hour <= 11) {
        return 'Good Morning';
      } else if (hour >= 12 && hour <= 17) {
        return 'Good Afternoon';
      } else if (hour >= 18 && hour <= 21) {
        return 'Good Evening';
      } else {
        return 'Good Night';
      }
    },

    formatTime: function (date) {
      const hh = String(date.getHours()).padStart(2, '0');
      const mm = String(date.getMinutes()).padStart(2, '0');
      return hh + ':' + mm;
    },

    formatDate: function (date) {
      const WEEKDAYS = [
        'Sunday', 'Monday', 'Tuesday', 'Wednesday',
        'Thursday', 'Friday', 'Saturday'
      ];
      const MONTHS = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];
      const weekday = WEEKDAYS[date.getDay()];
      const day = date.getDate();
      const month = MONTHS[date.getMonth()];
      const year = date.getFullYear();
      return weekday + ', ' + day + ' ' + month + ' ' + year;
    }
  };

  // ==========================================================
  // TimerModule
  // Implements the Pomodoro countdown as a state machine.
  // States: IDLE | RUNNING | PAUSED | DONE
  // Supports configurable duration persisted in localStorage.
  // ==========================================================
  const TimerModule = {
    _state: { state: 'IDLE', remaining: 1500 },
    _intervalHandle: null,

    showError: function (message) {
      var banner = document.getElementById('timer-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = message; }
      banner.classList.remove('hidden');
      var dismissBtn = banner.querySelector('.error-dismiss');
      if (dismissBtn) {
        dismissBtn.onclick = function () { TimerModule.clearError(); };
      }
    },

    clearError: function () {
      var banner = document.getElementById('timer-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = ''; }
      banner.classList.add('hidden');
    },

    /** Read the configured duration in minutes from the input (1-99). */
    getConfiguredMinutes: function () {
      var input = document.getElementById('timer-duration-input');
      if (!input) { return 25; }
      var val = parseInt(input.value, 10);
      if (isNaN(val) || val < 1) { return 1; }
      if (val > 99) { return 99; }
      return val;
    },

    init: function () {
      var self = this;

      // Load persisted duration
      var durResult = StorageService.get('timer_duration_dashboard');
      var durationInput = document.getElementById('timer-duration-input');
      if (durResult.ok && typeof durResult.value === 'number') {
        var saved = durResult.value;
        if (saved >= 1 && saved <= 99) {
          if (durationInput) { durationInput.value = saved; }
          this._state.remaining = saved * 60;
        }
      }

      // Show initial display
      var displayEl = document.getElementById('timer-display');
      if (displayEl) {
        displayEl.textContent = this.formatTime(this._state.remaining);
        displayEl.setAttribute('aria-label', 'Timer display showing ' + this.formatTime(this._state.remaining));
      }

      // Wire duration input: persist on change, validate, update display when IDLE
      if (durationInput) {
        durationInput.addEventListener('input', function () {
          var val = parseInt(durationInput.value, 10);
          var errEl = document.getElementById('timer-duration-error');
          if (isNaN(val) || val < 1 || val > 99) {
            if (errEl) {
              errEl.textContent = 'Duration must be between 1 and 99 minutes.';
              errEl.classList.remove('hidden');
            }
            return;
          }
          if (errEl) {
            errEl.textContent = '';
            errEl.classList.add('hidden');
          }
          StorageService.set('timer_duration_dashboard', val);
          // Update display if IDLE so user sees the new time
          if (self._state.state === 'IDLE') {
            self._state.remaining = val * 60;
            var dispEl = document.getElementById('timer-display');
            if (dispEl) {
              dispEl.textContent = self.formatTime(self._state.remaining);
              dispEl.setAttribute('aria-label', 'Timer display showing ' + self.formatTime(self._state.remaining));
            }
          }
        });
      }

      var startBtn = document.getElementById('timer-start');
      var stopBtn = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      if (startBtn) { startBtn.addEventListener('click', function () { self.start(); }); }
      if (stopBtn)  { stopBtn.addEventListener('click',  function () { self.stop();  }); }
      if (resetBtn) { resetBtn.addEventListener('click', function () { self.reset(); }); }
      this.updateControls();
    },

    start: function () {
      if (this._state.state === 'RUNNING') { return; }
      // If IDLE, recalculate from input
      if (this._state.state === 'IDLE') {
        this._state.remaining = this.getConfiguredMinutes() * 60;
        var dispEl = document.getElementById('timer-display');
        if (dispEl) {
          dispEl.textContent = this.formatTime(this._state.remaining);
        }
      }
      this._state.state = 'RUNNING';
      var self = this;
      this._intervalHandle = setInterval(function () {
        self.onTick();
      }, 1000);
      var displayEl = document.getElementById('timer-display');
      if (displayEl) {
        displayEl.setAttribute('aria-label', 'Timer running, ' + this.formatTime(this._state.remaining) + ' remaining');
      }
      this.updateControls();
    },

    stop: function () {
      if (this._state.state !== 'RUNNING') { return; }
      this._state.state = 'PAUSED';
      clearInterval(this._intervalHandle);
      this._intervalHandle = null;
      var displayEl = document.getElementById('timer-display');
      if (displayEl) {
        displayEl.setAttribute('aria-label', 'Timer paused at ' + this.formatTime(this._state.remaining));
      }
      this.updateControls();
    },

    reset: function () {
      clearInterval(this._intervalHandle);
      this._intervalHandle = null;
      // Use currently configured duration, not hard-coded 1500
      this._state.remaining = this.getConfiguredMinutes() * 60;
      this._state.state = 'IDLE';
      var displayEl = document.getElementById('timer-display');
      if (displayEl) {
        displayEl.textContent = this.formatTime(this._state.remaining);
        displayEl.setAttribute('aria-label', 'Timer display showing ' + this.formatTime(this._state.remaining));
      }
      this.updateControls();
    },

    formatTime: function (seconds) {
      var mm = Math.floor(seconds / 60);
      var ss = seconds % 60;
      return String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
    },

    updateControls: function () {
      var startBtn = document.getElementById('timer-start');
      var stopBtn = document.getElementById('timer-stop');
      var resetBtn = document.getElementById('timer-reset');
      var durationInput = document.getElementById('timer-duration-input');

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

      // Duration input disabled while RUNNING
      if (durationInput) {
        if (this._state.state === 'RUNNING') {
          durationInput.setAttribute('disabled', '');
        } else {
          durationInput.removeAttribute('disabled');
        }
      }
    },

    onTick: function () {
      this._state.remaining -= 1;
      if (this._state.remaining <= 0) {
        this._state.remaining = 0;
        clearInterval(this._intervalHandle);
        this._intervalHandle = null;
        this._state.state = 'DONE';
        var displayEl = document.getElementById('timer-display');
        if (displayEl) {
          displayEl.textContent = '00:00';
          displayEl.setAttribute('aria-label', 'Timer display showing 00:00');
        }
        alert('Focus session complete! Great work.');
        // Reset to IDLE using configured duration after alert
        this._state.remaining = this.getConfiguredMinutes() * 60;
        this._state.state = 'IDLE';
        var resetDisplayEl = document.getElementById('timer-display');
        if (resetDisplayEl) {
          resetDisplayEl.textContent = this.formatTime(this._state.remaining);
          resetDisplayEl.setAttribute('aria-label', 'Timer display showing ' + this.formatTime(this._state.remaining));
        }
        this.updateControls();
      } else {
        var el = document.getElementById('timer-display');
        if (el) {
          el.textContent = this.formatTime(this._state.remaining);
          el.setAttribute('aria-label', 'Timer display showing ' + this.formatTime(this._state.remaining));
        }
      }
    }
  };

  // ==========================================================
  // TodoModule
  // Manages the task list with full CRUD, duplicate prevention,
  // and sort-by-creation/alpha/status support.
  // ==========================================================
  const TodoModule = {
    tasks: [],
    editingId: null,
    _sortMode: 'creation',

    showError: function (message) {
      var banner = document.getElementById('todo-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = message; }
      banner.classList.remove('hidden');
      var dismissBtn = banner.querySelector('.error-dismiss');
      if (dismissBtn) {
        dismissBtn.onclick = function () { TodoModule.clearError(); };
      }
    },

    clearError: function () {
      var banner = document.getElementById('todo-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = ''; }
      banner.classList.add('hidden');
    },

    loadFromStorage: function () {
      var result = StorageService.get('tasks_dashboard');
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
      return StorageService.set('tasks_dashboard', this.tasks);
    },

    init: function () {
      // Load sort preference
      var sortResult = StorageService.get('sort_dashboard');
      if (sortResult.ok && typeof sortResult.value === 'string') {
        var validModes = ['creation', 'alpha', 'status'];
        if (validModes.indexOf(sortResult.value) !== -1) {
          this._sortMode = sortResult.value;
        }
      }

      // Set select to persisted value
      var sortSelect = document.getElementById('todo-sort');
      if (sortSelect) {
        sortSelect.value = this._sortMode;
      }

      this.tasks = this.loadFromStorage();
      this.renderAll();

      var self = this;
      var addBtn = document.getElementById('todo-add-btn');
      var inputEl = document.getElementById('todo-input');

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

      // Wire sort select
      if (sortSelect) {
        sortSelect.addEventListener('change', function () {
          self._sortMode = sortSelect.value;
          StorageService.set('sort_dashboard', self._sortMode);
          self.renderAll();
        });
      }
    },

    addTask: function (rawText) {
      var trimmed = (rawText || '').trim();
      var inputErrorEl = document.getElementById('todo-input-error');

      if (trimmed === '') {
        if (inputErrorEl) {
          inputErrorEl.textContent = 'Task cannot be empty.';
          inputErrorEl.classList.remove('hidden');
        }
        var inputEl = document.getElementById('todo-input');
        if (inputEl) { inputEl.focus(); }
        return;
      }

      // Duplicate check (case-insensitive)
      var lowerTrimmed = trimmed.toLowerCase();
      for (var d = 0; d < this.tasks.length; d++) {
        if (this.tasks[d].text.toLowerCase() === lowerTrimmed) {
          if (inputErrorEl) {
            inputErrorEl.textContent = 'A task with this name already exists.';
            inputErrorEl.classList.remove('hidden');
          }
          var dupInputEl = document.getElementById('todo-input');
          if (dupInputEl) { dupInputEl.focus(); }
          return;
        }
      }

      var id;
      try {
        id = crypto.randomUUID();
      } catch (e) {
        id = Date.now().toString() + Math.random();
      }

      var task = { id: id, text: trimmed, done: false };
      this.tasks.push(task);

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        this.tasks.pop();
        this.showError('Could not save task: ' + saveResult.error);
        return;
      }

      this.renderAll();
      var inputField = document.getElementById('todo-input');
      if (inputField) { inputField.value = ''; }
      this.clearError();
      if (inputErrorEl) {
        inputErrorEl.textContent = '';
        inputErrorEl.classList.add('hidden');
      }
    },

    editTask: function (id, rawText) {
      var trimmed = (rawText || '').trim();
      var inputErrorEl = document.getElementById('todo-input-error');

      if (trimmed === '') {
        var listEl2 = document.getElementById('todo-list');
        var editInputEl = null;
        if (listEl2) {
          var kids = listEl2.children;
          for (var k = 0; k < kids.length; k++) {
            if (kids[k].dataset && kids[k].dataset.taskId === id) {
              editInputEl = kids[k].querySelector('.task-edit-input');
              break;
            }
          }
        }
        if (editInputEl) { editInputEl.focus(); }
        return;
      }

      // Duplicate check excluding self (case-insensitive)
      var lowerTrimmed = trimmed.toLowerCase();
      for (var d = 0; d < this.tasks.length; d++) {
        if (this.tasks[d].id !== id && this.tasks[d].text.toLowerCase() === lowerTrimmed) {
          if (inputErrorEl) {
            inputErrorEl.textContent = 'A task with this name already exists.';
            inputErrorEl.classList.remove('hidden');
          }
          return;
        }
      }

      var task = null;
      for (var i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) {
          task = this.tasks[i];
          break;
        }
      }
      if (!task) { return; }

      var originalText = task.text;
      task.text = trimmed;

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        task.text = originalText;
        this.showError('Could not save task: ' + saveResult.error);
        this.editingId = id;
        return;
      }

      this.setEditMode(null);
      this.renderAll();
    },

    toggleTask: function (id) {
      var task = null;
      for (var i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) {
          task = this.tasks[i];
          break;
        }
      }
      if (!task) { return; }

      var previousDone = task.done;
      task.done = !task.done;

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        task.done = previousDone;
        this.showError('Could not save task: ' + saveResult.error);
      }

      this.renderAll();
    },

    deleteTask: function (id) {
      var index = -1;
      for (var i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) {
          index = i;
          break;
        }
      }
      if (index === -1) { return; }

      var removed = this.tasks.splice(index, 1)[0];

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        this.tasks.splice(index, 0, removed);
        this.renderAll();
        this.showError('Could not delete task: ' + saveResult.error);
        return;
      }

      this.renderAll();
    },

    /**
     * Returns a sorted copy of this.tasks according to _sortMode.
     * The original this.tasks array is never mutated.
     */
    getSortedTasks: function () {
      var copy = this.tasks.slice();
      if (this._sortMode === 'alpha') {
        copy.sort(function (a, b) {
          var aLow = a.text.toLowerCase();
          var bLow = b.text.toLowerCase();
          if (aLow < bLow) { return -1; }
          if (aLow > bLow) { return 1; }
          return 0;
        });
      } else if (this._sortMode === 'status') {
        // Stable sort: incomplete (done===false) before complete (done===true)
        copy.sort(function (a, b) {
          if (a.done === b.done) { return 0; }
          return a.done ? 1 : -1;
        });
      }
      // 'creation': no sort, use original order
      return copy;
    },

    renderAll: function () {
      var listEl = document.getElementById('todo-list');
      if (!listEl) { return; }

      listEl.innerHTML = '';

      if (this.tasks.length === 0) {
        var emptyEl = document.createElement('p');
        emptyEl.className = 'empty-state';
        emptyEl.textContent = 'No tasks yet';
        listEl.appendChild(emptyEl);
        return;
      }

      var sorted = this.getSortedTasks();
      for (var i = 0; i < sorted.length; i++) {
        listEl.appendChild(this.renderTask(sorted[i]));
      }
    },

    renderTask: function (task) {
      var li = document.createElement('li');
      li.className = 'task-item' + (task.done ? ' task-done' : '');
      li.dataset.taskId = task.id;

      var checkboxId = 'task-checkbox-' + task.id;
      var checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = checkboxId;
      checkbox.checked = task.done;
      checkbox.setAttribute('aria-label', 'Mark "' + task.text + '" as ' + (task.done ? 'not done' : 'done'));
      checkbox.addEventListener('change', function () {
        TodoModule.toggleTask(task.id);
      });

      var label = document.createElement('label');
      label.className = 'task-label';
      label.setAttribute('for', checkboxId);
      label.textContent = task.text;

      var actions = document.createElement('div');
      actions.className = 'task-actions';

      var editBtn = document.createElement('button');
      editBtn.className = 'btn-icon';
      editBtn.textContent = 'Edit';
      editBtn.setAttribute('aria-label', 'Edit task: ' + task.text);
      editBtn.addEventListener('click', function () {
        TodoModule.setEditMode(task.id);
      });

      var deleteBtn = document.createElement('button');
      deleteBtn.className = 'btn-icon';
      deleteBtn.textContent = 'Delete';
      deleteBtn.setAttribute('aria-label', 'Delete task: ' + task.text);
      deleteBtn.addEventListener('click', function () {
        TodoModule.deleteTask(task.id);
      });

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      li.appendChild(checkbox);
      li.appendChild(label);
      li.appendChild(actions);

      return li;
    },

    setEditMode: function (id) {
      if (this.editingId !== null && this.editingId !== id) {
        this.renderAll();
      }

      this.editingId = id;
      if (id === null) { return; }

      var task = null;
      for (var i = 0; i < this.tasks.length; i++) {
        if (this.tasks[i].id === id) {
          task = this.tasks[i];
          break;
        }
      }
      if (!task) { return; }

      var listEl = document.getElementById('todo-list');
      if (!listEl) { return; }
      var li = null;
      var children = listEl.children;
      for (var j = 0; j < children.length; j++) {
        if (children[j].dataset && children[j].dataset.taskId === id) {
          li = children[j];
          break;
        }
      }
      if (!li) { return; }

      var labelEl = li.querySelector('.task-label');
      if (!labelEl) { return; }

      var editInput = document.createElement('input');
      editInput.type = 'text';
      editInput.className = 'task-edit-input';
      editInput.value = task.text;
      editInput.setAttribute('aria-label', 'Edit task text');
      editInput.maxLength = 500;

      var confirmBtn = document.createElement('button');
      confirmBtn.className = 'btn-icon btn-confirm';
      confirmBtn.textContent = 'Save';
      confirmBtn.setAttribute('aria-label', 'Save edit for task: ' + task.text);
      confirmBtn.addEventListener('click', function () {
        TodoModule.editTask(id, editInput.value);
      });

      var cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn-icon btn-cancel';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.setAttribute('aria-label', 'Cancel edit for task: ' + task.text);
      cancelBtn.addEventListener('click', function () {
        TodoModule.setEditMode(null);
        TodoModule.renderAll();
      });

      editInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          TodoModule.editTask(id, editInput.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          TodoModule.setEditMode(null);
          TodoModule.renderAll();
        }
      });

      labelEl.parentNode.replaceChild(editInput, labelEl);

      var actionsEl = li.querySelector('.task-actions');
      if (actionsEl) {
        actionsEl.insertBefore(cancelBtn, actionsEl.firstChild);
        actionsEl.insertBefore(confirmBtn, actionsEl.firstChild);
      }

      var editBtn = actionsEl ? actionsEl.querySelector('.btn-icon:not(.btn-confirm):not(.btn-cancel)') : null;
      if (editBtn && editBtn.textContent === 'Edit') {
        editBtn.style.display = 'none';
      }

      editInput.focus();
      var len = editInput.value.length;
      editInput.setSelectionRange(len, len);
    }
  };

  // ==========================================================
  // LinksModule
  // Manages the quick-links collection with CRUD.
  // ==========================================================
  const LinksModule = {
    links: [],

    showError: function (message) {
      var banner = document.getElementById('links-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = message; }
      banner.classList.remove('hidden');
      var dismissBtn = banner.querySelector('.error-dismiss');
      if (dismissBtn) {
        dismissBtn.onclick = function () { LinksModule.clearError(); };
      }
    },

    clearError: function () {
      var banner = document.getElementById('links-error');
      if (!banner) { return; }
      var msgEl = banner.querySelector('.error-message');
      if (msgEl) { msgEl.textContent = ''; }
      banner.classList.add('hidden');
    },

    init: function () {
      this.links = this.loadFromStorage();
      this.renderAll();

      var self = this;
      var addBtn = document.getElementById('links-add-btn');
      var labelInput = document.getElementById('links-label-input');
      var urlInput = document.getElementById('links-url-input');

      if (addBtn) {
        addBtn.addEventListener('click', function () {
          var label = labelInput ? labelInput.value : '';
          var url = urlInput ? urlInput.value : '';
          self.addLink(label, url);
        });
      }
    },

    addLink: function (label, url) {
      var labelValid = this.validateLabel(label);
      var urlValid = this.validateUrl(url);

      var labelErrEl = document.getElementById('links-label-error');
      var urlErrEl = document.getElementById('links-url-error');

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

      if (!labelValid || !urlValid) { return; }

      if (this.links.length >= 20) {
        this.showError('Maximum of 20 links reached. Delete a link before adding a new one.');
        return;
      }

      var id;
      try {
        id = crypto.randomUUID();
      } catch (e) {
        id = Date.now().toString() + Math.random();
      }

      var link = { id: id, label: label, url: url };
      this.links.push(link);

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        this.links.pop();
        this.showError('Could not save link: ' + saveResult.error);
        return;
      }

      this.renderAll();
      var labelInput = document.getElementById('links-label-input');
      var urlInput = document.getElementById('links-url-input');
      if (labelInput) { labelInput.value = ''; }
      if (urlInput) { urlInput.value = ''; }
      this.clearError();
    },

    deleteLink: function (id) {
      var index = -1;
      for (var i = 0; i < this.links.length; i++) {
        if (this.links[i].id === id) {
          index = i;
          break;
        }
      }
      if (index === -1) { return; }

      var removed = this.links.splice(index, 1)[0];

      var saveResult = this.saveToStorage();
      if (!saveResult.ok) {
        this.links.splice(index, 0, removed);
        this.renderAll();
        this.showError('Could not delete link: ' + saveResult.error);
        return;
      }

      this.renderAll();
    },

    renderAll: function () {
      var listEl = document.getElementById('links-list');
      if (!listEl) { return; }

      listEl.innerHTML = '';

      if (this.links.length === 0) {
        var emptyEl = document.createElement('p');
        emptyEl.className = 'empty-state';
        emptyEl.textContent = 'No links yet';
        listEl.appendChild(emptyEl);
        return;
      }

      for (var i = 0; i < this.links.length; i++) {
        listEl.appendChild(this.renderLink(this.links[i]));
      }
    },

    renderLink: function (link) {
      var li = document.createElement('li');
      li.className = 'link-item';
      li.dataset.linkId = link.id;

      var isValid = this.validateUrl(link.url);

      var linkBtn = document.createElement('button');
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

      var deleteBtn = document.createElement('button');
      deleteBtn.className = 'btn-icon';
      deleteBtn.textContent = 'Delete';
      deleteBtn.setAttribute('aria-label', 'Delete link: ' + link.label);
      deleteBtn.addEventListener('click', function () {
        LinksModule.deleteLink(link.id);
      });

      li.appendChild(linkBtn);
      li.appendChild(deleteBtn);

      return li;
    },

    loadFromStorage: function () {
      var result = StorageService.get('links_dashboard');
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
      return StorageService.set('links_dashboard', this.links);
    },

    validateUrl: function (url) {
      if (typeof url !== 'string') { return false; }
      return url.startsWith('http://') || url.startsWith('https://');
    },

    validateLabel: function (label) {
      if (typeof label !== 'string') { return false; }
      var trimmed = label.trim();
      return trimmed.length >= 1 && trimmed.length <= 100;
    }
  };

  // ==========================================================
  // Bootstrap — initialize all modules in sequence
  // ==========================================================
  StorageService.init();

  if (!StorageService.isAvailable) {
    var storageErrorBanner = document.getElementById('storage-error');
    if (storageErrorBanner) {
      var storageErrorMsg = storageErrorBanner.querySelector('.error-message');
      if (storageErrorMsg) {
        storageErrorMsg.textContent =
          'localStorage is unavailable in this browser. ' +
          'Your tasks and links will not be saved between sessions.';
      }
      storageErrorBanner.classList.remove('hidden');
      var storageDismissBtn = storageErrorBanner.querySelector('.error-dismiss');
      if (storageDismissBtn) {
        storageDismissBtn.onclick = function () {
          storageErrorBanner.classList.add('hidden');
        };
      }
    }
  }

  ThemeModule.init();
  GreetingModule.init();
  TimerModule.init();
  TodoModule.init();
  LinksModule.init();

});
