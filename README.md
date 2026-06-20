# 面试智答 · Interview Assistant

自动回答面试问题的 Web 应用，支持快速模式与 Agent 多工具模式。

## 在线访问

部署 GitHub Pages 后访问：**https://anhao05210-design.github.io/interview-assistant/**

## 本地使用

### 仅网页（快速模式）

直接打开 `index.html`，或在浏览器访问本地服务。

### Agent 模式（完整功能）

```bash
cd simple-agent
npm install
npm run server
```

浏览器打开 http://localhost:3456 ，在设置中配置 API Key。

## 功能

- 快速模式：模板 / 直连 LLM 一键生成回答
- Agent 模式：联网搜索、简历解析、题库检索、STAR 结构化
- 面试题库、历史记录、简历上传解析
