#!/usr/bin/env node
const { runAgent } = require('./core');
const { getUserProfile, searchQuestions } = require('./tools');

const API_KEY = process.env.OPENAI_API_KEY || '';
const API_BASE = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

function logStep(step, msg) {
  console.log(`\n[Step ${step}] ${msg}`);
}

async function runLocalFallback(userInput) {
  const profile = getUserProfile();
  const related = searchQuestions(userInput.slice(0, 4));

  console.log('\n' + '='.repeat(50));
  console.log('【本地模式 · 未配置 API Key】\n');
  console.log(`你好，我是${profile.name || '候选人'}，目标岗位是${profile.target}。\n`);
  console.log('【核心亮点】');
  (profile.highlights || []).forEach((h, i) => console.log(`${i + 1}. ${h}`));
  console.log('\n【项目素材】');
  console.log(profile.projects);
  if (related.length) {
    console.log('\n【相关题库参考】');
    related.slice(0, 3).forEach((q) => console.log(`- [${q.category}] ${q.question}`));
  }
  console.log('\n💡 启动 Web 服务: npm run server');
  console.log('='.repeat(50));
}

async function main() {
  const input = process.argv.slice(2).join(' ').trim();
  if (!input) {
    console.log(`
简单面试 Agent

用法:
  node agent.js "请帮我回答：介绍一个产品项目"

Web 服务:
  npm run server   → http://localhost:3456

环境变量:
  OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL
  SERPER_API_KEY（可选，增强联网搜索）
`);
    process.exit(0);
  }

  console.log('🤖 面试 Agent 启动');
  console.log('问题:', input);

  if (!API_KEY) {
    await runLocalFallback(input);
    return;
  }

  try {
    await runAgent(input, {
      apiKey: API_KEY,
      apiBase: API_BASE,
      model: MODEL,
      onEvent: (ev) => {
        if (ev.type === 'thinking') logStep(ev.step, ev.message);
        if (ev.type === 'tool_start') logStep(ev.step, `调用工具 → ${ev.tool}(${JSON.stringify(ev.args)})`);
        if (ev.type === 'tool_done') console.log('  结果:', JSON.stringify(ev.result).slice(0, 120) + '…');
        if (ev.type === 'answer') {
          console.log('\n' + '='.repeat(50));
          console.log('【最终回答】\n');
          console.log(ev.content);
          console.log('='.repeat(50));
        }
      }
    });
  } catch (err) {
    console.error('\n❌ Agent 错误:', err.message);
    await runLocalFallback(input);
  }
}

main();
