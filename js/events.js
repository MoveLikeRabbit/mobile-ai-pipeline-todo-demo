/**
 * events.js - All user interaction event bindings
 */

let searchTimer = null;   // Debounce timer for search
let dragSrcId   = null;   // Id of the item being dragged

/**
 * Attach all event listeners. Call once after DOM is ready.
 * @param {object} state - shared application state
 */
function initEvents(state) {

  // ── Add Task ─────────────────────────────────────────────
  document.getElementById('btn-add-task').addEventListener('click', () => {
    const form = document.getElementById('add-form');
    const isHidden = form.classList.toggle('hidden');
    if (!isHidden) document.getElementById('task-title-input').focus();
  });

  document.getElementById('task-title-input').addEventListener('keydown', e => {
    if (e.key === 'Enter')  confirmAdd(state);
    if (e.key === 'Escape') cancelAdd();
  });

  document.getElementById('btn-confirm-add').addEventListener('click', () => confirmAdd(state));
  document.getElementById('btn-cancel-add').addEventListener('click',  cancelAdd);

  // ── Search (debounced 300ms) ──────────────────────────────
  document.getElementById('search-input').addEventListener('input', e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = e.target.value.trim();
      renderList(state);
    }, 300);
  });

  // ── Status filter tabs ────────────────────────────────────
  document.querySelectorAll('.filter-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.filter = btn.dataset.filter;
      // Sync URL param without page reload
      const url = new URL(location.href);
      url.searchParams.set('filter', state.filter);
      history.replaceState(null, '', url);
      renderList(state);
    });
  });

  // ── Sort ─────────────────────────────────────────────────
  document.getElementById('sort-select').addEventListener('change', e => {
    state.sortBy = e.target.value;
    renderList(state);
  });

  // ── Task list (event delegation) ──────────────────────────
  const listEl = document.getElementById('task-list');

  // Toggle completion
  listEl.addEventListener('change', e => {
    if (!e.target.classList.contains('check-input')) return;
    const id = e.target.closest('.task-item').dataset.id;
    store.update(id, { completed: e.target.checked });
    renderList(state);
  });

  // Edit / Delete button clicks + double-click title to edit
  listEl.addEventListener('click', e => {
    const item = e.target.closest('.task-item');
    if (!item) return;
    const id = item.dataset.id;

    if (e.target.classList.contains('btn-delete')) {
      item.classList.add('task-item--removing');
      setTimeout(() => { store.remove(id); renderList(state); }, 200);
      return;
    }
    if (e.target.classList.contains('btn-edit')) {
      enterEditMode(item, id, state);
    }
  });

  listEl.addEventListener('dblclick', e => {
    const titleEl = e.target.closest('.task-title');
    if (!titleEl) return;
    const item = titleEl.closest('.task-item');
    enterEditMode(item, item.dataset.id, state);
  });

  // ── Footer actions ────────────────────────────────────────
  document.getElementById('btn-clear-completed').addEventListener('click', () => {
    store.clearCompleted();
    renderList(state);
  });

  document.getElementById('btn-export').addEventListener('click', () => {
    const json = JSON.stringify(store.exportData(), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), {
      href: url, download: `todos_${Date.now()}.json`
    });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Defer revoke so the browser has time to start the download
    setTimeout(() => URL.revokeObjectURL(url), 100);
  });

  document.getElementById('btn-import-trigger').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });

  document.getElementById('import-file').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target.result);
        if (store.importData(data)) {
          renderList(state);
          alert('✅ 导入成功！');
        } else {
          alert('❌ 格式错误，请检查 JSON 文件');
        }
      } catch {
        alert('❌ 解析失败，请确认文件是有效的 JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';   // Reset so same file can be re-imported
  });

  // ── Drag-and-drop (manual sort) ───────────────────────────
  listEl.addEventListener('dragstart', e => {
    const item = e.target.closest('.task-item');
    if (!item) return;
    dragSrcId = item.dataset.id;
    item.classList.add('task-item--dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  listEl.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const target = e.target.closest('.task-item');
    if (target && target.dataset.id !== dragSrcId) {
      listEl.querySelectorAll('.task-item--drag-over').forEach(el =>
        el.classList.remove('task-item--drag-over')
      );
      target.classList.add('task-item--drag-over');
    }
  });

  listEl.addEventListener('drop', e => {
    e.preventDefault();
    const target = e.target.closest('.task-item');
    if (!target || !dragSrcId || target.dataset.id === dragSrcId) return;

    const items  = [...listEl.querySelectorAll('.task-item')];
    const srcIdx = items.findIndex(el => el.dataset.id === dragSrcId);
    const tgtIdx = items.findIndex(el => el === target);

    if (srcIdx !== -1 && tgtIdx !== -1) {
      const ids = items.map(el => el.dataset.id);
      ids.splice(srcIdx, 1);
      ids.splice(tgtIdx, 0, dragSrcId);
      store.reorderById(ids);
      // Switch to manual order view automatically
      if (state.sortBy !== 'order') {
        state.sortBy = 'order';
        document.getElementById('sort-select').value = 'order';
      }
      renderList(state);
    }
  });

  listEl.addEventListener('dragend', () => {
    listEl.querySelectorAll('.task-item--dragging, .task-item--drag-over').forEach(el => {
      el.classList.remove('task-item--dragging', 'task-item--drag-over');
    });
    dragSrcId = null;
  });
}

/**
 * Replace a task item with an inline edit form
 * @param {HTMLElement} itemEl
 * @param {string} id
 * @param {object} state
 */
function enterEditMode(itemEl, id, state) {
  if (itemEl.classList.contains('editing')) return;
  const todo = store.getAll().find(t => t.id === id);
  if (!todo) return;

  itemEl.classList.add('editing');
  itemEl.innerHTML = `
    <div class="edit-form">
      <input class="task-input edit-title" value="${escHtml(todo.title)}" maxlength="200" placeholder="任务标题">
      <div class="edit-meta">
        <select class="select edit-priority">
          <option value="low"    ${todo.priority === 'low'    ? 'selected' : ''}>低优先级</option>
          <option value="medium" ${todo.priority === 'medium' ? 'selected' : ''}>中优先级</option>
          <option value="high"   ${todo.priority === 'high'   ? 'selected' : ''}>高优先级</option>
        </select>
        <input type="date" class="input-date edit-due" value="${escHtml(todo.dueDate || '')}">
        <input class="input-tags edit-tags" placeholder="标签（逗号分隔）" value="${escHtml(todo.tags.join(', '))}">
        <button class="btn btn--primary btn--sm save-edit">保存</button>
        <button class="btn btn--ghost   btn--sm cancel-edit">取消</button>
      </div>
    </div>`;

  const titleInput = itemEl.querySelector('.edit-title');
  titleInput.focus();
  titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);

  const save = () => {
    const title = titleInput.value.trim();
    if (!title) { titleInput.focus(); return; }
    store.update(id, {
      title,
      priority: itemEl.querySelector('.edit-priority').value,
      dueDate:  itemEl.querySelector('.edit-due').value || null,
      tags:     itemEl.querySelector('.edit-tags').value
                  .split(',').map(t => t.trim()).filter(Boolean)
    });
    renderList(state);
  };

  titleInput.addEventListener('keydown', e => {
    if (e.key === 'Enter')  save();
    if (e.key === 'Escape') renderList(state);
  });

  itemEl.querySelector('.save-edit').addEventListener('click',   save);
  itemEl.querySelector('.cancel-edit').addEventListener('click', () => renderList(state));
}

/** Validate and submit the new-task form */
function confirmAdd(state) {
  const titleEl = document.getElementById('task-title-input');
  const title   = titleEl.value.trim();
  if (!title) { titleEl.focus(); return; }

  const priority = document.getElementById('task-priority').value;
  const dueDate  = document.getElementById('task-duedate').value || null;
  const tags     = document.getElementById('task-tags').value
                     .split(',').map(t => t.trim()).filter(Boolean);

  store.add(createTodo(title, { priority, dueDate, tags }));
  renderList(state);

  // Reset input fields; keep form open and focus title for rapid entry
  titleEl.value = '';
  document.getElementById('task-duedate').value = '';
  document.getElementById('task-tags').value = '';
  titleEl.focus();
}

/** Hide the add form and reset ALL its fields */
function cancelAdd() {
  document.getElementById('add-form').classList.add('hidden');
  document.getElementById('task-title-input').value = '';
  document.getElementById('task-priority').value    = 'medium';
  document.getElementById('task-duedate').value     = '';
  document.getElementById('task-tags').value        = '';
}
