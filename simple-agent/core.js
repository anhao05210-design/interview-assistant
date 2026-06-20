const { TOOL_DEFINITIONS, executeTool } = require('./tools');

const SYSTEM_PROMPT = `你是「面试智答 Agent」，帮助候选人准备面试。

可用工具：
1. get_user_profile — 获取候选人背景
2. search_questions — 搜索内置面试题库
3. web_search — 联网搜索行业/公司/技术最新信息（回答需要外部知识时使用）
4. parse_resume_text — 从简历文本提取结构化信息
5. update_user_profile — 更新候选人背景
6. build_star_outline — 生成 STAR 结构大纲

工作流程：
- 个性化问题 → 先 get_user_profile
- 行业/公司/趋势类问题 → web_search 获取参考信息
- 行为/项目类 → build_star_outline 再组织成口述稿
- 最终输出 300-500 字、可直接口述的中文回答

要求：结合候选人真实背景，不编造离谱数据，结构清晰。`;

async function chat(messages, config) {
  const { apiKey, apiBase, model } = config;
  const res = await fetch(`${apiBase.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      messages,
      tools: TOOL_DEFINITIONS,
      tool_choice: 'auto',
      temperature: 0.7
    })
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API ${res.status}: ${err.slice(0, 300)}`);
  }

  const data = await res.json();
  return data.choices[0].message;
}

/**
 * @param {string} userInput
 * @param {object} options
 * @param {string} options.apiKey
 * @param {string} options.apiBase
 * @param {string} options.model
 * @param {number} [options.maxSteps=8]
 * @param {(event: object) => void} [options.onEvent]
 */
async function runAgent(userInput, options = {}) {
  const {
    apiKey,
    apiBase = 'https://api.openai.com/v1',
    model = 'gpt-4o-mini',
    maxSteps = 8,
    onEvent = () => {}
  } = options;

  if (!apiKey) throw new Error('缺少 API Key');

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userInput }
  ];

  const steps = [];

  for (let step = 1; step <= maxSteps; step++) {
    onEvent({ type: 'thinking', step, message: 'Agent 正在推理…' });

    const reply = await chat(messages, { apiKey, apiBase, model });
    messages.push(reply);

    const toolCalls = reply.tool_calls;
    if (!toolCalls || toolCalls.length === 0) {
      const answer = reply.content || '';
      onEvent({ type: 'answer', step, content: answer });
      return { answer, steps, messages };
    }

    for (const call of toolCalls) {
      const fn = call.function.name;
      let args = {};
      try {
        args = JSON.parse(call.function.arguments || '{}');
      } catch {
        args = {};
      }

      onEvent({ type: 'tool_start', step, tool: fn, args });

      let result;
      try {
        result = await executeTool(fn, args);
      } catch (err) {
        result = { error: err.message };
      }

      const stepRecord = { step, tool: fn, args, result };
      steps.push(stepRecord);
      onEvent({ type: 'tool_done', ...stepRecord });

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(result, null, 2)
      });
    }
  }

  throw new Error('达到最大推理步数，请简化问题后重试');
}

module.exports = {
  SYSTEM_PROMPT,
  runAgent,
  chat
};
