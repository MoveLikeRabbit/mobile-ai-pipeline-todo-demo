# Todo List 应用 - 设计文档

## 一、技术架构

### 1.1 技术选型

| 层次 | 技术 | 理由 |
|------|------|------|
| 视图层 | 原生 HTML5 + CSS3 | 无构建依赖，轻量快速 |
| 逻辑层 | Vanilla JavaScript (ES6+) | 模块化支持，无框架开销 |
| 样式方案 | CSS Variables + Flexbox/Grid | 主题切换，响应式布局 |
| 数据存储 | localStorage | 免服务器，离线可用 |
| 构建工具 | 无（直接运行） | 降低上手门槛 |

### 1.2 文件结构

```
todo-demo/
├── index.html          # 入口页面
├── css/
│   ├── reset.css       # 样式重置
│   ├── variables.css   # CSS 变量（主题色等）
│   └── main.css        # 主样式
├── js/
│   ├── store.js        # 数据层：localStorage 读写
│   ├── model.js        # 数据模型：Todo 类定义
│   ├── render.js       # 视图层：DOM 渲染函数
│   ├── events.js       # 事件绑定
│   └── app.js          # 入口：初始化与模块协调
├── Requirements.md
├── Design.md
└── Tasks.md
```

### 1.3 模块职责

```
app.js
  └── 初始化 → 加载 store → render → 绑定 events

store.js        ← 纯数据操作（增删改查 + localStorage）
model.js        ← Todo 数据结构定义与工厂函数
render.js       ← 接收数据数组，输出 DOM 字符串/节点
events.js       ← 所有用户交互事件，调用 store + render
```

---

## 二、页面设计

### 2.1 整体布局

```
┌─────────────────────────────────────────┐
│              页面标题 + 统计栏           │  ← Header
├─────────────────────────────────────────┤
│  [搜索框]                [+ 新增按钮]   │  ← Toolbar
├─────────────────────────────────────────┤
│  [全部] [进行中] [已完成]   排序▼        │  ← Filter Bar
├─────────────────────────────────────────┤
│  ☐ ★ 任务标题          标签  日期  ✏️🗑️  │  ← Task Item
│  ☐   任务标题          标签  日期  ✏️🗑️  │
│  ☑ ✓ 任务标题（删除线）                  │
│  ...                                    │
├─────────────────────────────────────────┤
│  共 N 项  |  已完成 M 项  |  清除已完成  │  ← Footer
└─────────────────────────────────────────┘
```

### 2.2 任务条目设计

```
┌──────────────────────────────────────────────────────┐
│ [☐] [●优先级] 任务标题文字              [标签] [日期] │
│                                          [编辑] [删除]│
└──────────────────────────────────────────────────────┘
```

- 优先级颜色：高=红色 `#ef4444`，中=橙色 `#f59e0b`，低=蓝色 `#3b82f6`
- 已完成：背景变灰，文字加删除线，透明度 0.6
- 悬停：显示操作按钮，轻微上浮阴影

### 2.3 配色方案

```css
:root {
  --color-primary:    #6366f1;  /* 主色：靛蓝 */
  --color-success:    #22c55e;  /* 完成：绿色 */
  --color-warning:    #f59e0b;  /* 警告：橙色 */
  --color-danger:     #ef4444;  /* 危险：红色 */
  --color-bg:         #f8fafc;  /* 页面背景 */
  --color-card:       #ffffff;  /* 卡片背景 */
  --color-text:       #1e293b;  /* 主文字 */
  --color-text-muted: #94a3b8;  /* 次要文字 */
  --color-border:     #e2e8f0;  /* 边框 */
  --radius-card:      12px;
  --shadow-card:      0 1px 3px rgba(0,0,0,0.1);
}
```

### 2.4 响应式断点

| 断点 | 布局调整 |
|------|----------|
| ≥768px（桌面） | 最大宽度 720px，居中显示 |
| <768px（移动） | 全宽，底部固定输入栏 |

---

## 三、数据结构

### 3.1 Todo 对象

```javascript
{
  id:          String,    // UUID，唯一标识，e.g. "t_1714000000000_abc"
  title:       String,    // 任务标题，必填，最长 200 字符
  completed:   Boolean,   // 是否完成，默认 false
  priority:    String,    // 'high' | 'medium' | 'low'，默认 'medium'
  tags:        String[],  // 标签数组，e.g. ["工作", "紧急"]
  dueDate:     String|null, // ISO 日期字符串 "2026-04-30" 或 null
  createdAt:   Number,    // 时间戳 ms，Date.now()
  updatedAt:   Number,    // 最后更新时间戳 ms
  order:       Number     // 手动排序权重，默认等于 createdAt
}
```

### 3.2 应用状态

```javascript
const state = {
  todos:       Todo[],      // 全量任务列表
  filter:      String,      // 'all' | 'active' | 'completed'
  sortBy:      String,      // 'createdAt' | 'priority' | 'dueDate' | 'order'
  searchQuery: String,      // 搜索关键词
};
```

### 3.3 localStorage Schema

```javascript
// key: "todo_app_v1"
// value: JSON.stringify(Todo[])

// 读取
const todos = JSON.parse(localStorage.getItem('todo_app_v1') ?? '[]');

// 写入（每次 state 变更后调用）
localStorage.setItem('todo_app_v1', JSON.stringify(state.todos));
```

### 3.4 导入/导出格式

```json
{
  "version": "1.0",
  "exportedAt": "2026-04-24T05:37:22.000Z",
  "todos": [ /* Todo[] */ ]
}
```

---

## 四、关键交互流程

### 4.1 添加任务

```
用户输入 → 按 Enter/点击添加
  → 校验非空
  → model.createTodo(title) → 生成 Todo 对象
  → store.add(todo) → 写入 localStorage
  → render.list() → 重新渲染列表
  → 清空输入框，保持焦点
```

### 4.2 编辑任务

```
双击任务文字
  → 该条目切换为编辑模式（input 替换 span）
  → 失焦 / 按 Enter → store.update(id, {title}) → render
  → 按 Escape → 丢弃修改，恢复显示模式
```

### 4.3 搜索过滤

```
输入框 keyup（防抖 300ms）
  → state.searchQuery = value
  → render.list() 内部过滤：title.includes(query)
  → 无需修改 store 数据
```
