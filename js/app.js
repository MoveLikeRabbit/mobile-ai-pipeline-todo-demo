/**
 * app.js - Entry point: initialization and module coordination
 *
 * Load order: model.js → store.js → render.js → events.js → app.js
 */

// Shared application state
const state = {
  todos:       [],       // Unused directly (source of truth is store._todos)
  filter:      'all',    // 'all' | 'active' | 'completed'
  sortBy:      'createdAt', // 'createdAt' | 'priority' | 'dueDate' | 'order'
  searchQuery: ''
};

document.addEventListener('DOMContentLoaded', () => {
  // 1. Load persisted data
  store.load();

  // 2. Restore filter from URL (supports bookmarking/sharing)
  const params = new URLSearchParams(location.search);
  const urlFilter = params.get('filter');
  if (['all', 'active', 'completed'].includes(urlFilter)) {
    state.filter = urlFilter;
    document.querySelectorAll('.filter-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === urlFilter);
    });
  }

  // 3. Initial render
  renderList(state);

  // 4. Bind all events
  initEvents(state);
});
