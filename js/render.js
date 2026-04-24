/**
 * render.js - View layer: DOM rendering functions
 */

const PRIORITY_LABEL = { high: '高', medium: '中', low: '低' };
const PRIORITY_COLOR = { high: '#ef4444', medium: '#f59e0b', low: '#3b82f6' };

// Sort comparators indexed by sortBy value
const SORTERS = {
  createdAt: (a, b) => b.createdAt - a.createdAt,
  priority:  (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
  dueDate:   (a, b) => {
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  },
  order: (a, b) => b.order - a.order
};

/**
 * Apply filter, search, and sort to produce the visible todo list
 * @param {object} state
 * @returns {object[]}
 */
function getVisibleTodos(state) {
  let list = store.getAll();

  // Status filter
  if (state.filter === 'active')    list = list.filter(t => !t.completed);
  if (state.filter === 'completed') list = list.filter(t =>  t.completed);

  // Keyword search (debounced upstream)
  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    list = list.filter(t =>
      t.title.toLowerCase().includes(q) ||
      t.tags.some(tag => tag.toLowerCase().includes(q))
    );
  }

  // Sort
  const sorter = SORTERS[state.sortBy] || SORTERS.createdAt;
  list.sort(sorter);
  return list;
}

/**
 * Build the HTML string for a single task item
 * @param {object} todo
 * @returns {string}
 */
function renderTaskItem(todo) {
  const overdue  = isOverdue(todo);
  const dueSoon  = isDueSoon(todo);

  const cls = [
    'task-item',
    todo.completed ? 'task-item--completed' : '',
    overdue   ? 'task-item--overdue'  : '',
    dueSoon   ? 'task-item--due-soon' : ''
  ].filter(Boolean).join(' ');

  const dueDateHtml = todo.dueDate
    ? `<span class="task-due ${overdue ? 'task-due--overdue' : dueSoon ? 'task-due--soon' : ''}">
         📅 ${escHtml(todo.dueDate)}
       </span>`
    : '';

  const tagsHtml = todo.tags.length
    ? todo.tags.map(t => `<span class="task-tag">${escHtml(t)}</span>`).join('')
    : '';

  return `
    <div class="${cls}" data-id="${escHtml(todo.id)}" draggable="true">
      <label class="task-check">
        <input type="checkbox" class="check-input" ${todo.completed ? 'checked' : ''}>
        <span class="check-box"></span>
      </label>
      <span class="priority-dot"
            style="background:${PRIORITY_COLOR[todo.priority]}"
            title="${PRIORITY_LABEL[todo.priority]}优先级"></span>
      <div class="task-body">
        <span class="task-title">${escHtml(todo.title)}</span>
        <div class="task-meta">${tagsHtml}${dueDateHtml}</div>
      </div>
      <div class="task-actions">
        <button class="btn-icon btn-edit"   title="编辑">✏️</button>
        <button class="btn-icon btn-delete" title="删除">🗑️</button>
      </div>
    </div>`;
}

/**
 * Re-render the full task list and update stats
 * @param {object} state
 */
function renderList(state) {
  const todos  = getVisibleTodos(state);
  const listEl = document.getElementById('task-list');
  const emptyEl = document.getElementById('empty-state');

  if (todos.length === 0) {
    listEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
  } else {
    emptyEl.classList.add('hidden');
    listEl.innerHTML = todos.map(renderTaskItem).join('');
  }

  renderStats();
}

/** Update all stats counters in header + footer */
function renderStats() {
  const all       = store.getAll();
  const total     = all.length;
  const completed = all.filter(t => t.completed).length;
  const rate      = total ? Math.round((completed / total) * 100) : 0;
  const todayStr  = new Date().toDateString();
  const todayCount = all.filter(t => new Date(t.createdAt).toDateString() === todayStr).length;

  document.getElementById('stat-total').textContent     = total;
  document.getElementById('stat-completed').textContent = completed;
  document.getElementById('stat-rate').textContent      = rate + '%';
  document.getElementById('stat-today').textContent     = todayCount;
  document.getElementById('footer-total').textContent     = `共 ${total} 项`;
  document.getElementById('footer-completed').textContent = `已完成 ${completed} 项`;
}

/** Escape HTML entities to prevent XSS */
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
