/**
 * model.js - Todo data model & helper functions
 */

// Priority weight for sorting (lower = higher priority)
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

/**
 * Factory function: creates a new Todo object
 * @param {string} title
 * @param {{ priority?, tags?, dueDate? }} options
 * @returns {object} Todo
 */
function createTodo(title, options = {}) {
  const now = Date.now();
  return {
    id:        `t_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title:     title.trim().slice(0, 200),
    completed: false,
    priority:  options.priority || 'medium',
    tags:      Array.isArray(options.tags) ? options.tags : [],
    dueDate:   options.dueDate || null,
    createdAt: now,
    updatedAt: now,
    order:     now
  };
}

/**
 * Parse a YYYY-MM-DD string as end-of-day in LOCAL time (23:59:59.999).
 * Avoids UTC-offset bugs from new Date('YYYY-MM-DD') which parses as UTC midnight.
 * @param {string} dateStr
 * @returns {number} timestamp ms, or NaN on invalid input
 */
function parseDueDateLocal(dateStr) {
  const parts = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return NaN;
  return new Date(+parts[1], +parts[2] - 1, +parts[3], 23, 59, 59, 999).getTime();
}

/**
 * Returns true if the todo is due within the next 24 hours
 */
function isDueSoon(todo) {
  if (!todo.dueDate || todo.completed) return false;
  const due = parseDueDateLocal(todo.dueDate);
  if (isNaN(due)) return false;
  const now = Date.now();
  return due > now && (due - now) < 86400000;
}

/**
 * Returns true if the todo's due date has passed
 */
function isOverdue(todo) {
  if (!todo.dueDate || todo.completed) return false;
  const due = parseDueDateLocal(todo.dueDate);
  if (isNaN(due)) return false;
  return due < Date.now();
}

const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);

/**
 * Sanitize and normalize a raw todo object from untrusted sources
 * (localStorage, JSON import). Ensures all fields have correct types
 * and safe values; unknown fields are discarded.
 * @param {*} raw
 * @returns {object|null} normalized Todo, or null if fundamentally invalid
 */
function normalizeTodo(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const now = Date.now();
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
  if (!title) return null;   // Title is mandatory

  // Validate dueDate: must match YYYY-MM-DD or be absent
  const dueDateRaw = typeof raw.dueDate === 'string' ? raw.dueDate : '';
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDateRaw) ? dueDateRaw : null;

  // Ensure tags is an array of plain strings, strip non-string entries
  const rawTags = Array.isArray(raw.tags) ? raw.tags : [];
  const tags = rawTags
    .filter(t => typeof t === 'string')
    .map(t => t.trim().slice(0, 50))
    .filter(Boolean);

  return {
    id:        typeof raw.id === 'string' && /^[\w-]{1,64}$/.test(raw.id)
                 ? raw.id
                 : `t_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    completed: raw.completed === true,
    priority:  VALID_PRIORITIES.has(raw.priority) ? raw.priority : 'medium',
    tags,
    dueDate,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
    order:     Number.isFinite(raw.order)     ? raw.order     : now,
  };
}
