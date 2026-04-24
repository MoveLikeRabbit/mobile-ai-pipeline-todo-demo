/**
 * store.js - Data layer: localStorage CRUD operations
 */

const STORAGE_KEY = 'todo_app_v1';

const store = {
  _todos: [],

  /** Load todos from localStorage into memory, normalizing every record */
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      this._todos = (Array.isArray(raw) ? raw : [])
        .map(normalizeTodo)
        .filter(Boolean);
    } catch (e) {
      this._todos = [];
    }
    return this._todos;
  },

  /** Persist current state to localStorage */
  _save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this._todos));
  },

  /** Return a shallow copy of all todos */
  getAll() {
    return [...this._todos];
  },

  /** Add a new todo to the top of the list */
  add(todo) {
    this._todos.unshift(todo);
    this._save();
  },

  /**
   * Update a todo by id with partial changes
   * @param {string} id
   * @param {object} changes
   * @returns {boolean} success
   */
  update(id, changes) {
    const idx = this._todos.findIndex(t => t.id === id);
    if (idx === -1) return false;
    this._todos[idx] = { ...this._todos[idx], ...changes, updatedAt: Date.now() };
    this._save();
    return true;
  },

  /** Remove a single todo by id */
  remove(id) {
    this._todos = this._todos.filter(t => t.id !== id);
    this._save();
  },

  /** Remove all completed todos */
  clearCompleted() {
    this._todos = this._todos.filter(t => !t.completed);
    this._save();
  },

  /** Export data with metadata for JSON file */
  exportData() {
    return {
      version:    '1.0',
      exportedAt: new Date().toISOString(),
      todos:      this.getAll()
    };
  },

  /**
   * Import data from a parsed JSON object
   * @param {object} data  - must have { version, todos[] }
   * @returns {boolean} success
   */
  importData(data) {
    if (!data || !data.version || !Array.isArray(data.todos)) return false;
    // Normalize every record; reject entries that fail validation
    const normalized = data.todos.map(normalizeTodo).filter(Boolean);
    if (normalized.length === 0 && data.todos.length > 0) return false;
    this._todos = normalized;
    this._save();
    return true;
  },

  /**
   * Update the `order` field for each id in idList (for drag-and-drop).
   * First id → highest order value → appears first in 'order' sort.
   * @param {string[]} idList - ordered array of todo ids
   */
  reorderById(idList) {
    const base = Date.now();
    idList.forEach((id, idx) => {
      const todo = this._todos.find(t => t.id === id);
      if (todo) todo.order = base - idx * 1000;
    });
    this._save();
  }
};
