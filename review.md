# Todo Demo Code Review Report

## Review Scope

- `index.html`
- `css/reset.css`
- `css/variables.css`
- `css/main.css`
- `js/app.js`
- `js/model.js`
- `js/render.js`
- `js/store.js`
- `js/events.js`

## Overall Assessment

代码结构总体比较清晰，模块划分也基本合理：`model / store / render / events / app` 的职责边界直观，小型项目可维护性尚可。主要风险集中在两类：

- 导入/持久化数据完全信任，导致多处可被恶意 JSON 或篡改的 `localStorage` 触发的 XSS 与运行时崩溃。
- 若干边界条件未处理，尤其是日期解析、拖拽排序与表单状态恢复，容易导致行为不一致。

---

## 严重

### 1. 导入数据可直接触发 DOM XSS

- 位置:
  - `js/store.js:76-80`
  - `js/render.js:64-67`
  - `js/render.js:75`
  - `js/events.js:200-214`
- 问题:
  - `store.importData()` 仅检查 `data.version` 和 `data.todos` 是否存在/为数组，随后直接信任并落盘。
  - 后续渲染时，`todo.dueDate`、`todo.id`、`todo.tags.join(', ')` 被直接拼进 `innerHTML`。
  - 这意味着只要导入一个恶意 JSON，或浏览器中的 `localStorage` 被污染，页面就可能执行注入脚本。
- 触发示例:
  - `dueDate: "<img src=x onerror=alert(1)>"` 会进入 `renderTaskItem()` 的模板字符串。
  - `tags: ["x\" autofocus onfocus=alert(1) x=\""]` 会进入编辑态 `<input value="...">`。
  - `id: "\" onclick=\"alert(1)` 会进入 `data-id="..."`。
- 影响:
  - 本地应用也不能忽略该问题。导入功能本身就是外部输入入口，属于明确的攻击面。
- 建议:
  - 对导入数据做严格 schema 校验和字段归一化。
  - 禁止将未转义内容直接拼进 `innerHTML`。
  - 编辑表单优先使用 `createElement()` + `element.value = ...` 赋值，而不是字符串模板。

### 2. 持久化/导入数据缺乏 schema 校验，容易导致应用直接崩溃

- 位置:
  - `js/store.js:11-17`
  - `js/store.js:76-80`
  - `js/render.js:36-39`
  - `js/render.js:70-71`
  - `js/events.js:210`
- 问题:
  - `load()` 和 `importData()` 没有校验每个 todo 的字段类型。
  - 代码默认假设:
    - `t.title` 一定是字符串
    - `t.tags` 一定是数组
    - `todo.tags.join` 一定存在
  - 一旦数据结构不符，会出现 `toLowerCase is not a function`、`some is not a function`、`join is not a function` 等异常，整个渲染链直接中断。
- 影响:
  - 用户导入“格式看起来合法但字段类型不合法”的 JSON 后，页面可能立即白屏或功能瘫痪。
- 建议:
  - 为 todo 建立统一的 `normalizeTodo(raw)`。
  - 对 `title/priority/tags/dueDate/createdAt/order/completed` 做类型检查、默认值回填和非法值丢弃。
  - `store.load()` 也应走同一套清洗逻辑，而不是只做 `JSON.parse()`。

---

## 中等

### 3. 日期使用 `new Date('YYYY-MM-DD')`，存在时区偏移导致的截止状态错误

- 位置:
  - `js/model.js:32-47`
- 问题:
  - `new Date('2026-04-24')` 在浏览器中通常按 UTC 解析，不是用户本地时区的当天零点。
  - 这里再简单加 `86400000`，会让“即将到期/已逾期”的判断在非 UTC 时区出现偏移，尤其在当天临界时刻更明显。
- 影响:
  - 用户看到的“今天是否逾期”可能提前或延后数小时。
- 建议:
  - 手动解析 `YYYY-MM-DD` 为本地日期，例如 `const [y, m, d] = ...; new Date(y, m - 1, d, 23, 59, 59, 999)`。

### 4. 拖拽排序只重排当前可见列表，筛选/搜索状态下会产生隐藏项顺序错乱

- 位置:
  - `js/events.js:157-177`
  - `js/store.js:90-97`
- 问题:
  - `drop` 时取的是当前 DOM 中可见的 `.task-item`。
  - 当用户处于 `active/completed` 筛选或搜索结果中拖拽时，只会更新可见子集的 `order`。
  - 隐藏任务保留旧顺序，回到“全部”视图后整体排序可能和用户预期不一致。
- 影响:
  - 手动排序的语义被破坏，出现“当前看着对，切回全部就乱了”的问题。
- 建议:
  - 仅在 `filter=all && searchQuery='' && sortBy='order'` 下允许拖拽，或重排时以完整数据集为基准计算顺序。

### 5. 删除操作依赖 `setTimeout`，存在短时间内状态竞争和 UI 不一致

- 位置:
  - `js/events.js:75-78`
- 问题:
  - 点击删除后并不立即更新 store，而是 200ms 后再 `store.remove(id)`。
  - 这 200ms 内如果用户执行导入、清空已完成、再次触发渲染，UI 和内存状态可能短暂不一致。
- 影响:
  - 小概率出现“刚刚还在、突然消失”之类状态跳变，给后续逻辑增加隐性复杂度。
- 建议:
  - 先更新 store，再用 CSS 动画控制离场效果，或至少在删除期间禁用重复操作。

### 6. `cancelAdd()` 只清空标题，不清空标签/日期/优先级，导致表单状态残留

- 位置:
  - `js/events.js:264-267`
- 问题:
  - 点击“取消”后，仅清空了标题。
  - 再次打开表单时，旧的 `dueDate/tags/priority` 仍然保留。
- 影响:
  - 用户容易误提交旧元数据，属于典型边界状态问题。
- 建议:
  - 取消时同时重置所有字段，并恢复默认优先级。

### 7. 导出下载的 `ObjectURL` 过早释放，存在兼容性风险

- 位置:
  - `js/events.js:98-108`
- 问题:
  - `a.click()` 后立即 `URL.revokeObjectURL(url)`。
  - 大多数现代浏览器没问题，但部分环境下下载尚未真正开始时 URL 就被撤销，可能导致下载失败。
- 建议:
  - 使用 `setTimeout(() => URL.revokeObjectURL(url), 0)` 或在下一轮事件循环再释放。

---

## 轻微

### 8. 全局移除 `outline`，但没有为所有可交互元素补回等效焦点样式

- 位置:
  - `css/reset.css:18-23`
  - `css/main.css:127-135`
  - `css/main.css:268-276`
- 问题:
  - reset 中对 `input, button, select, textarea` 全局 `outline: none`。
  - 虽然部分输入框补了 `:focus` 样式，但按钮、筛选 tab、图标按钮并不完整。
- 影响:
  - 键盘用户难以确认当前焦点位置，违反可访问性最佳实践。
- 建议:
  - 不要全局移除 outline；或统一补充 `:focus-visible` 样式。

### 9. 原生复选框被 `display: none` 隐藏，键盘与辅助技术可用性变差

- 位置:
  - `css/main.css:187-205`
- 问题:
  - `.check-input { display: none; }` 会让原生控件失去可聚焦性，影响键盘切换和读屏行为。
- 建议:
  - 使用 visually-hidden 技术替代 `display: none`，保留语义和可操作性。

### 10. `state.todos` 是无效状态，容易误导维护者

- 位置:
  - `js/app.js:8-13`
- 问题:
  - 注释已经说明它未被使用，但字段仍然保留。
- 影响:
  - 增加“状态源到底在哪”的认知负担，后续维护容易出现双数据源误判。
- 建议:
  - 删除该字段，或真正将其作为唯一状态源。

### 11. 颜色 token 已抽离，但关键优先级颜色仍写死在 JS 中

- 位置:
  - `js/render.js:5-6`
  - `css/variables.css:2-18`
- 问题:
  - `PRIORITY_COLOR` 和 `PRIORITY_LABEL` 仍在 JS 中硬编码，和 CSS token 体系割裂。
- 影响:
  - 主题扩展、设计统一性和可维护性下降。
- 建议:
  - 使用语义 class 或 CSS 变量，而不是内联样式。

---

## 建议

### 12. 渲染层大量使用 `innerHTML` 全量重绘，可维护性和性能都一般

- 位置:
  - `js/render.js:98-109`
  - `js/events.js:200-214`
- 说明:
  - 当前项目规模小，暂时能接受。
  - 但每次搜索、勾选、拖拽、编辑后都整段 `innerHTML` 重建，会丢失局部 DOM 状态，也放大 XSS 风险面。
- 建议:
  - 中长期可改为基于 DOM 节点的增量更新，至少把编辑态表单构建改成 DOM API。

### 13. 缺少最基本的数据约束与错误反馈策略

- 位置:
  - `js/store.js`
  - `js/events.js`
- 说明:
  - 目前错误处理主要靠 `alert()` 和 `try/catch`，没有区分“数据非法”“字段缺失”“版本不兼容”等场景。
- 建议:
  - 增加导入版本校验、字段校验失败明细，以及用户可理解的错误提示。

### 14. 脚本以全局变量和加载顺序耦合，不利于扩展和测试

- 位置:
  - `index.html:101-106`
  - `js/app.js:1-33`
- 说明:
  - 当前模块通过 script 顺序共享全局符号，适合 demo，但不适合功能继续增长。
- 建议:
  - 后续可迁移到 ES Modules，显式 import/export，减少隐式依赖。

---

## Positive Notes

- 文件职责划分清楚，入口初始化顺序易懂。
- 基础注释质量尚可，变量命名整体清晰。
- 搜索防抖、事件委托、导入导出、拖拽排序等功能点覆盖比较完整。
- `render.js` 中对标题和标签做了基础 HTML 转义，说明已有安全意识，只是还没有覆盖所有输入路径。

## Priority Fix Order

1. 先修复导入与本地数据的 schema 校验。
2. 移除所有未转义 `innerHTML` 拼接点，尤其是编辑态表单和 `dueDate/id`。
3. 修正日期解析逻辑，避免时区问题。
4. 收敛拖拽排序与取消表单的边界行为。
5. 最后再处理可访问性和渲染层重构。
