# Todo Demo 自动化开发流程作业指南

## 整体架构

```
手机 Telegram
      ↓
Claude Code（写代码 + 管理流程）
      ↓
Codex Review（审查代码）
      ↓
Claude Code（根据 Review 修正）
      ↓
Puppeteer/CDP（E2E 测试执行）
      ↓
Comet 浏览器（AI 生成测试报告）
```

---

## 环境准备

| 工具 | 状态 | 说明 |
|------|------|------|
| Claude Code | ✅ 已安装 | 主控 AI |
| Codex | ✅ 已安装 | 代码审查 |
| tmux | ✅ 已安装 | 多面板管理 |
| Telegram Bot | ✅ 已配置 | 手机远程控制 |
| Comet 浏览器 | 需安装 | 生成测试报告，下载地址：perplexity.ai/comet |

---

## 第一步：启动环境

在终端运行，**必须先进入 tmux 再启动 Claude Code**，这样才能后续遥控开新面板：

```bash
tmux
cd ~/todo-demo
CLAUDE_CODE_NO_FLICKER=1 claude --channels plugin:telegram@claude-plugins-official --dangerously-skip-permissions
```

> ✅ 看到 `Listening for channel messages` 表示 Telegram 通道已连接

---

## 第二步：生成项目文档（TG 发送）

```
请为一个 Todo List 网页应用创建以下三个文件：

1. Requirements.md - 包含功能需求、非功能需求、用户故事
2. Design.md - 包含技术架构、页面设计、数据结构
3. Tasks.md - 包含具体开发任务拆解，每个任务标注优先级

项目目录：~/todo-demo
完成后在 Telegram 告诉我结果，并提示我下一步该做什么。
```

> ✅ 等 TG 回复后再进行下一步

---

## 第三步：让 Claude 写代码（TG 发送）

```
根据 ~/todo-demo/Requirements.md 和 Design.md，
在 ~/todo-demo 目录下实现 Todo List 应用。
使用原生 HTML/CSS/JS，不用框架。
完成后在 Telegram 告诉我结果，并提示我下一步该做什么。
```

> ✅ 等 TG 回复后再进行下一步

---

## 第四步：启动 Codex 做 Code Review（TG 发送）

```
请新开一个 tmux 面板，在里面启动 codex，
然后把 ~/todo-demo 的代码交给 Codex 做 code review，
重点检查：代码质量、潜在 bug、最佳实践。
把 review 结果保存到 ~/todo-demo/review.md。
完成后在 Telegram 告诉我。
```

> ✅ 等 TG 回复后再进行下一步

---

## 第五步：根据 Review 修正代码（TG 发送）

```
读取 ~/todo-demo/review.md 的内容，
对代码进行修正，修正完成后更新 Tasks.md 标注已完成项。
完成后在 Telegram 告诉我。
```

> ✅ 等 TG 回复后再进行下一步

---

## 第六步：E2E 测试（TG 发送）

```
请完成以下操作：
1. 安装 @playwright/test
2. 编写测试脚本测试 ~/todo-demo/index.html
   测试用例包括：添加任务、完成任务、删除任务
3. 运行测试，把结果输出为 JSON 和 HTML 保存到 ~/todo-demo/test-results/
完成后在 Telegram 告诉我结果。
```

> ✅ 等 TG 回复后再进行下一步

---

## 第七步：用 Comet 生成测试报告

1. 打开 **Comet 浏览器**
2. 打开 `~/todo-demo/test-results/` 里的测试结果文件
3. 对 Comet AI 说：

```
帮我分析这个测试结果，生成一份完整的测试报告，包括：
- 测试用例通过/失败汇总
- 每个测试用例的详细结果
- 发现的问题和改进建议
- 整体质量评估
```

> ✅ Comet AI 自动生成报告，截图保存即可

---

## 最终产出文件清单

```
~/todo-demo/
├── Requirements.md      # 需求文档
├── Design.md            # 设计文档
├── Tasks.md             # 任务清单（含完成状态）
├── index.html           # Todo 应用主文件
├── style.css            # 样式文件
├── app.js               # 逻辑文件
├── review.md            # Codex Review 结果
└── test-results/        # E2E 测试结果
    ├── results.json     # 测试数据
    └── index.html       # 测试报告页面
```

---

## 注意事项

- 每条 TG 消息**等回复后**再发下一条
- 所有步骤都通过 Telegram 遥控，无需碰电脑
- Claude Code 必须在 **tmux 会话内**启动，才能操控多面板
- 使用 `--dangerously-skip-permissions` 跳过权限确认，保证自动执行不中断
