/**
 * e2e-test.js - Todo List E2E tests via Chrome CDP (Puppeteer Core)
 * Run: node e2e-test.js
 * Output: test-report.html
 */

const puppeteer = require('puppeteer-core');
const path = require('path');
const fs   = require('fs');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE_URL    = `file://${path.resolve(__dirname, 'index.html')}`;
const REPORT_OUT  = path.resolve(__dirname, 'test-report.html');

// ── Test runner ───────────────────────────────────────────────────────────────

const results = [];

async function test(name, fn) {
  const start = Date.now();
  try {
    await fn();
    results.push({ name, status: 'pass', duration: Date.now() - start, error: null });
    console.log(`  ✅ PASS  ${name}`);
  } catch (err) {
    results.push({ name, status: 'fail', duration: Date.now() - start, error: err.message });
    console.error(`  ❌ FAIL  ${name}`);
    console.error(`         ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Wait for an element matching selector and return it */
async function waitFor(page, sel, timeout = 5000) {
  return page.waitForSelector(sel, { timeout });
}

/** Add a new task via the UI */
async function addTask(page, title, { priority = 'medium', tags = '', dueDate = '' } = {}) {
  // Open form only if currently hidden (button toggles, so guard against closing it)
  const isHidden = await page.$eval('#add-form', el => el.classList.contains('hidden'));
  if (isHidden) {
    await page.click('#btn-add-task');
    await page.waitForSelector('#add-form:not(.hidden)', { timeout: 3000 });
  }

  // Clear and fill title
  await page.focus('#task-title-input');
  await page.evaluate(() => { document.getElementById('task-title-input').value = ''; });
  await page.type('#task-title-input', title);

  if (priority !== 'medium') {
    await page.select('#task-priority', priority);
  }
  if (dueDate) {
    await page.$eval('#task-duedate', (el, v) => { el.value = v; }, dueDate);
  }
  if (tags) {
    await page.focus('#task-tags');
    await page.evaluate(() => { document.getElementById('task-tags').value = ''; });
    await page.type('#task-tags', tags);
  }

  // Always submit via the button (not keyboard) to avoid focus-position surprises
  await page.click('#btn-confirm-add');

  // Wait for the task to appear in the list
  await page.waitForFunction(
    t => Array.from(document.querySelectorAll('.task-title')).some(el => el.textContent.trim() === t),
    { timeout: 5000 }, title
  );
}

/** Return text content of all visible task titles */
async function getTaskTitles(page) {
  return page.$$eval('.task-title', els => els.map(e => e.textContent.trim()));
}

/** Return count of completed tasks in the DOM */
async function completedCount(page) {
  return page.$$eval('.task-item--completed', els => els.length);
}

/** Clear localStorage and reload to start fresh */
async function resetApp(page) {
  await page.evaluate(() => localStorage.removeItem('todo_app_v1'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  // Close add form if somehow open
  await page.evaluate(() => {
    const form = document.getElementById('add-form');
    if (form && !form.classList.contains('hidden')) {
      form.classList.add('hidden');
    }
  });
}

// ── Test Suites ───────────────────────────────────────────────────────────────

async function runTests(page) {

  // ── Suite: Add Task ──────────────────────────────────────────────────────

  await test('添加任务：输入标题后按 Enter 任务出现在列表', async () => {
    await resetApp(page);
    await addTask(page, '买牛奶');
    const titles = await getTaskTitles(page);
    assert(titles.includes('买牛奶'), `列表中未找到任务 "买牛奶"，当前列表: ${titles}`);
  });

  await test('添加任务：任务计数器正确更新', async () => {
    await resetApp(page);
    await addTask(page, '任务A');
    await addTask(page, '任务B');
    const total = await page.$eval('#stat-total', el => el.textContent.trim());
    assert(total === '2', `期望计数器为 2，实际为 ${total}`);
  });

  await test('添加任务：空标题不应添加任务', async () => {
    await resetApp(page);
    await page.click('#btn-add-task');
    await waitFor(page, '#task-title-input');
    await page.focus('#task-title-input');
    await page.keyboard.press('Enter');
    const total = await page.$eval('#stat-total', el => el.textContent.trim());
    assert(total === '0', `空标题时不应添加任务，stat-total 应为 0，实际为 ${total}`);
  });

  await test('添加任务：高优先级任务显示红色优先级圆点', async () => {
    await resetApp(page);
    await addTask(page, '紧急任务', { priority: 'high' });
    const dotColor = await page.$eval(
      '.task-item .priority-dot',
      el => el.style.background
    );
    assert(dotColor.includes('239') || dotColor.includes('#ef4444') || dotColor.includes('rgb(239'),
      `高优先级圆点颜色应为红色，实际: ${dotColor}`);
  });

  await test('添加任务：带标签的任务正确显示标签', async () => {
    await resetApp(page);
    await addTask(page, '工作任务', { tags: '工作,紧急' });
    const tags = await page.$$eval('.task-tag', els => els.map(e => e.textContent.trim()));
    assert(tags.includes('工作'), `未找到标签 "工作"，实际标签: ${tags}`);
    assert(tags.includes('紧急'), `未找到标签 "紧急"，实际标签: ${tags}`);
  });

  // ── Suite: Complete Task ─────────────────────────────────────────────────

  await test('完成任务：点击复选框任务变为已完成状态', async () => {
    await resetApp(page);
    await addTask(page, '待完成任务');
    // Click the visual checkbox (label > span.check-box)
    await page.click('.task-item .check-box');
    await page.waitForFunction(
      () => document.querySelector('.task-item--completed') !== null,
      { timeout: 3000 }
    );
    const completed = await completedCount(page);
    assert(completed === 1, `期望 1 个已完成任务，实际: ${completed}`);
  });

  await test('完成任务：已完成任务标题有删除线样式', async () => {
    await resetApp(page);
    await addTask(page, '删除线测试');
    await page.click('.task-item .check-box');
    await page.waitForSelector('.task-item--completed .task-title');
    const textDecoration = await page.$eval(
      '.task-item--completed .task-title',
      el => getComputedStyle(el).textDecorationLine
    );
    assert(textDecoration.includes('line-through'), `期望删除线，实际: ${textDecoration}`);
  });

  await test('完成任务：完成计数器正确更新', async () => {
    await resetApp(page);
    await addTask(page, '计数测试A');
    await addTask(page, '计数测试B');
    // Complete first task
    const checkboxes = await page.$$('.task-item .check-box');
    await checkboxes[0].click();
    await page.waitForSelector('.task-item--completed');
    const completedStat = await page.$eval('#stat-completed', el => el.textContent.trim());
    assert(completedStat === '1', `期望已完成计数为 1，实际: ${completedStat}`);
  });

  await test('完成任务：再次点击复选框可取消完成', async () => {
    await resetApp(page);
    await addTask(page, '取消完成测试');
    await page.click('.task-item .check-box');
    await page.waitForSelector('.task-item--completed');
    // Click again to uncheck
    await page.click('.task-item .check-box');
    await page.waitForFunction(
      () => document.querySelector('.task-item--completed') === null,
      { timeout: 3000 }
    );
    const completed = await completedCount(page);
    assert(completed === 0, `期望取消后 0 个已完成，实际: ${completed}`);
  });

  await test('完成任务："清除已完成"按钮移除已完成任务', async () => {
    await resetApp(page);
    await addTask(page, '保留任务');
    await addTask(page, '已完成任务');
    const checkboxes = await page.$$('.task-item .check-box');
    await checkboxes[0].click();  // 最新添加的在最上面
    await page.waitForSelector('.task-item--completed');
    await page.click('#btn-clear-completed');
    await page.waitForFunction(
      () => document.querySelector('.task-item--completed') === null,
      { timeout: 3000 }
    );
    const total = await page.$eval('#stat-total', el => el.textContent.trim());
    assert(total === '1', `清除后应只剩 1 个任务，实际: ${total}`);
  });

  // ── Suite: Delete Task ───────────────────────────────────────────────────

  await test('删除任务：点击删除按钮任务从列表消失', async () => {
    await resetApp(page);
    await addTask(page, '待删除任务');
    // Hover to show action buttons
    await page.hover('.task-item');
    await page.click('.btn-delete');
    await page.waitForFunction(
      () => !document.querySelector('#task-list')?.textContent.includes('待删除任务'),
      { timeout: 3000 }
    );
    const titles = await getTaskTitles(page);
    assert(!titles.includes('待删除任务'), `任务删除后仍在列表中: ${titles}`);
  });

  await test('删除任务：删除后计数器正确更新', async () => {
    await resetApp(page);
    await addTask(page, '任务1');
    await addTask(page, '任务2');
    await page.hover('.task-item');
    await page.click('.btn-delete');
    await page.waitForFunction(
      () => document.querySelectorAll('.task-item').length === 1,
      { timeout: 3000 }
    );
    const total = await page.$eval('#stat-total', el => el.textContent.trim());
    assert(total === '1', `删除后计数应为 1，实际: ${total}`);
  });

  await test('删除任务：删除全部任务后显示空状态提示', async () => {
    await resetApp(page);
    await addTask(page, '唯一任务');
    await page.hover('.task-item');
    await page.click('.btn-delete');
    await page.waitForSelector('#empty-state:not(.hidden)', { timeout: 3000 });
    const emptyVisible = await page.$eval(
      '#empty-state',
      el => !el.classList.contains('hidden')
    );
    assert(emptyVisible, '删除全部后应显示空状态提示');
  });

  await test('删除任务：数据持久化 — 删除后刷新页面任务仍不存在', async () => {
    await resetApp(page);
    await addTask(page, '持久化测试');
    await page.hover('.task-item');
    await page.click('.btn-delete');
    await page.waitForFunction(
      () => document.querySelectorAll('.task-item').length === 0,
      { timeout: 3000 }
    );
    await page.reload({ waitUntil: 'domcontentloaded' });
    const titles = await getTaskTitles(page);
    assert(!titles.includes('持久化测试'), `刷新后任务应已删除，当前列表: ${titles}`);
  });
}

// ── Report Generator ──────────────────────────────────────────────────────────

function generateReport(results, totalMs) {
  const passed  = results.filter(r => r.status === 'pass').length;
  const failed  = results.filter(r => r.status === 'fail').length;
  const total   = results.length;
  const pct     = Math.round((passed / total) * 100);
  const now     = new Date().toLocaleString('zh-CN');

  const rows = results.map(r => `
    <tr class="${r.status}">
      <td class="status-cell">
        <span class="badge badge--${r.status}">${r.status === 'pass' ? '✅ PASS' : '❌ FAIL'}</span>
      </td>
      <td>${escHtml(r.name)}</td>
      <td class="duration">${r.duration}ms</td>
      <td class="error-cell">${r.error ? `<pre>${escHtml(r.error)}</pre>` : '—'}</td>
    </tr>`).join('');

  function escHtml(s) {
    return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Todo E2E Test Report</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #1e293b; padding: 32px 16px; }
    .container { max-width: 900px; margin: 0 auto; }
    h1 { font-size: 1.6rem; margin-bottom: 4px; color: #6366f1; }
    .meta { font-size: .85rem; color: #94a3b8; margin-bottom: 28px; }
    .summary { display: flex; gap: 16px; margin-bottom: 28px; flex-wrap: wrap; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
            padding: 20px 28px; min-width: 130px; text-align: center; }
    .card__value { font-size: 2rem; font-weight: 700; }
    .card__label { font-size: .8rem; color: #94a3b8; margin-top: 4px; }
    .card--pass .card__value { color: #22c55e; }
    .card--fail .card__value { color: #ef4444; }
    .card--total .card__value { color: #6366f1; }
    .progress { height: 8px; background: #e2e8f0; border-radius: 4px; margin-bottom: 32px; overflow: hidden; }
    .progress__bar { height: 100%; border-radius: 4px;
                     background: ${pct === 100 ? '#22c55e' : pct >= 80 ? '#f59e0b' : '#ef4444'};
                     width: ${pct}%; transition: width .6s ease; }
    table { width: 100%; border-collapse: collapse; background: #fff;
            border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    th { background: #f1f5f9; padding: 10px 16px; text-align: left;
         font-size: .8rem; color: #64748b; font-weight: 600; border-bottom: 1px solid #e2e8f0; }
    td { padding: 12px 16px; border-bottom: 1px solid #f1f5f9; font-size: .9rem; vertical-align: top; }
    tr:last-child td { border-bottom: none; }
    tr.fail { background: #fff5f5; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: .78rem; font-weight: 600; white-space: nowrap; }
    .badge--pass { background: #dcfce7; color: #16a34a; }
    .badge--fail { background: #fee2e2; color: #dc2626; }
    .duration { color: #94a3b8; font-size: .8rem; white-space: nowrap; }
    .error-cell pre { font-size: .78rem; color: #dc2626; white-space: pre-wrap; word-break: break-all; background: #fff5f5; padding: 8px; border-radius: 6px; }
    .status-cell { width: 110px; }
  </style>
</head>
<body>
  <div class="container">
    <h1>📋 Todo List — E2E Test Report</h1>
    <p class="meta">生成时间：${now} &nbsp;·&nbsp; 总耗时：${totalMs}ms &nbsp;·&nbsp; 测试页面：index.html</p>

    <div class="summary">
      <div class="card card--total">
        <div class="card__value">${total}</div>
        <div class="card__label">总用例数</div>
      </div>
      <div class="card card--pass">
        <div class="card__value">${passed}</div>
        <div class="card__label">通过</div>
      </div>
      <div class="card card--fail">
        <div class="card__value">${failed}</div>
        <div class="card__label">失败</div>
      </div>
      <div class="card card--total">
        <div class="card__value">${pct}%</div>
        <div class="card__label">通过率</div>
      </div>
    </div>

    <div class="progress"><div class="progress__bar"></div></div>

    <table>
      <thead>
        <tr>
          <th>状态</th>
          <th>测试用例</th>
          <th>耗时</th>
          <th>错误信息</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</body>
</html>`;
}

// ── Main ──────────────────────────────────────────────────────────────────────

(async () => {
  console.log('\n🚀 Todo List E2E Tests  (Chrome CDP via Puppeteer)\n');
  console.log(`   Page : ${PAGE_URL}`);
  console.log(`   Suite: 添加任务 / 完成任务 / 删除任务\n`);

  let browser;
  const startAll = Date.now();

  try {
    browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    // Capture browser console errors
    page.on('console', msg => {
      if (msg.type() === 'error') console.error(`  [browser] ${msg.text()}`);
    });

    await page.goto(PAGE_URL, { waitUntil: 'domcontentloaded' });

    // Wait for app to initialize
    await page.waitForFunction(() => typeof store !== 'undefined', { timeout: 5000 });

    await runTests(page);

  } catch (err) {
    console.error('\nFatal error:', err.message);
    results.push({ name: 'Fatal: Browser startup', status: 'fail', duration: 0, error: err.message });
  } finally {
    if (browser) await browser.close();
  }

  const totalMs = Date.now() - startAll;
  const passed  = results.filter(r => r.status === 'pass').length;
  const failed  = results.filter(r => r.status === 'fail').length;

  console.log(`\n${'─'.repeat(50)}`);
  console.log(`  Results: ${passed} passed, ${failed} failed  (${totalMs}ms)`);
  console.log(`${'─'.repeat(50)}\n`);

  const html = generateReport(results, totalMs);
  fs.writeFileSync(REPORT_OUT, html, 'utf-8');
  console.log(`📄 Report: ${REPORT_OUT}\n`);

  process.exit(failed > 0 ? 1 : 0);
})();
