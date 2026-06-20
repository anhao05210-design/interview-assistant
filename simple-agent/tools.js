const fs = require('fs');
const path = require('path');
const { parseResumeText } = require('./resume-parser');

const PROFILE_PATH = path.join(__dirname, 'profile.json');

const QUESTION_BANK = [
  { category: '自我介绍', question: '请做一个 1-2 分钟的自我介绍' },
  { category: '自我介绍', question: '你为什么适合这个岗位？' },
  { category: '项目经历', question: '介绍一个你负责或深度参与的产品项目' },
  { category: '项目经历', question: '项目中遇到的最大挑战是什么？如何解决的？' },
  { category: '行为面试', question: '说一个你与研发产生分歧的经历，最后怎么处理的？' },
  { category: '行为面试', question: '描述一次你在 deadline 压力下交付的经历' },
  { category: '产品思维', question: '如何定义一个产品的 MVP？' },
  { category: '产品思维', question: '你如何做竞品分析？' },
  { category: '产品思维', question: '谈谈你对 AI 产品的理解' },
  { category: '产品思维', question: 'RAG 和 Fine-tuning 分别适合什么场景？' },
  { category: '职业规划', question: '你的 3-5 年职业规划是什么？' },
  { category: '反问环节', question: '你有什么想问我们的？' }
];

const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'get_user_profile',
      description: '获取候选人的个人背景（姓名、目标岗位、亮点、项目），生成个性化回答前应先调用',
      parameters: { type: 'object', properties: {}, required: [] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_questions',
      description: '从内置面试题库搜索相关问题',
      parameters: {
        type: 'object',
        properties: {
          keyword: { type: 'string', description: '搜索关键词，如「项目」「AI」「规划」' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: '联网搜索最新行业信息、公司动态、产品趋势，用于回答需要外部知识的问题',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '搜索关键词，建议中文或英文' },
          max_results: { type: 'number', description: '返回条数，默认 5' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'parse_resume_text',
      description: '从简历纯文本中提取结构化信息（姓名、岗位、亮点、项目），用户上传简历后可用',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: '简历全文或片段' }
        },
        required: ['text']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_user_profile',
      description: '更新候选人背景信息到系统，parse_resume 后或用户补充信息时使用',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          target: { type: 'string' },
          highlights: { type: 'array', items: { type: 'string' } },
          projects: { type: 'string' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'build_star_outline',
      description: '根据要点生成 STAR 回答大纲（情境、任务、行动、结果）',
      parameters: {
        type: 'object',
        properties: {
          situation: { type: 'string', description: '情境描述' },
          task: { type: 'string', description: '你的任务/目标' },
          action: { type: 'string', description: '你采取的关键行动' },
          result: { type: 'string', description: '可量化的结果或收获' }
        },
        required: ['situation', 'task', 'action', 'result']
      }
    }
  }
];

let runtimeProfile = null;

function loadProfileFromDisk() {
  try {
    const raw = fs.readFileSync(PROFILE_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {
      name: '',
      target: '产品经理',
      highlights: [],
      projects: ''
    };
  }
}

function getUserProfile() {
  return runtimeProfile || loadProfileFromDisk();
}

function saveUserProfile(profile) {
  const current = getUserProfile();
  const merged = {
    ...current,
    ...profile,
    highlights: profile.highlights || current.highlights || []
  };
  runtimeProfile = merged;
  fs.writeFileSync(PROFILE_PATH, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

function setRuntimeProfile(profile) {
  if (profile && typeof profile === 'object') {
    runtimeProfile = {
      name: profile.name || '',
      target: profile.target || '产品经理',
      highlights: Array.isArray(profile.highlights)
        ? profile.highlights
        : (profile.summary || '').split('\n').filter(Boolean),
      projects: profile.projects || ''
    };
  }
}

function searchQuestions(keyword = '') {
  const kw = keyword.trim();
  if (!kw) return QUESTION_BANK;
  return QUESTION_BANK.filter(
    (item) =>
      item.question.includes(kw) ||
      item.category.includes(kw) ||
      item.category.toLowerCase().includes(kw.toLowerCase())
  );
}

async function webSearch(query, maxResults = 5) {
  const q = query.trim();
  if (!q) return { error: '搜索关键词不能为空' };

  const serperKey = process.env.SERPER_API_KEY;
  if (serperKey) {
    return searchViaSerper(q, maxResults, serperKey);
  }

  return searchViaDuckDuckGo(q, maxResults);
}

async function searchViaSerper(query, maxResults, apiKey) {
  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-KEY': apiKey
    },
    body: JSON.stringify({ q: query, num: maxResults })
  });

  if (!res.ok) {
    return { error: `Serper API 失败: HTTP ${res.status}` };
  }

  const data = await res.json();
  const results = (data.organic || []).slice(0, maxResults).map((item) => ({
    title: item.title,
    snippet: item.snippet,
    url: item.link
  }));

  return { query, source: 'serper', results };
}

async function searchViaDuckDuckGo(query, maxResults) {
  const results = [];

  try {
    const instantUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`;
    const instantRes = await fetch(instantUrl);
    if (instantRes.ok) {
      const data = await instantRes.json();
      if (data.AbstractText) {
        results.push({
          title: data.Heading || '摘要',
          snippet: data.AbstractText,
          url: data.AbstractURL || ''
        });
      }
      for (const topic of (data.RelatedTopics || []).slice(0, maxResults - results.length)) {
        if (topic.Text) {
          results.push({ title: topic.Text.slice(0, 40), snippet: topic.Text, url: topic.FirstURL || '' });
        }
      }
    }
  } catch {
    /* fallback to HTML search */
  }

  if (results.length < maxResults) {
    try {
      const htmlRes = await fetch('https://html.duckduckgo.com/html/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `q=${encodeURIComponent(query)}`
      });
      if (htmlRes.ok) {
        const html = await htmlRes.text();
        const blocks = [...html.matchAll(/class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)];
        for (const m of blocks) {
          if (results.length >= maxResults) break;
          const title = m[2].replace(/<[^>]+>/g, '').trim();
          const snippet = m[3].replace(/<[^>]+>/g, '').trim();
          const url = m[1];
          if (title && snippet) results.push({ title, snippet, url });
        }
      }
    } catch (err) {
      if (!results.length) return { error: `联网搜索失败: ${err.message}` };
    }
  }

  return {
    query,
    source: 'duckduckgo',
    results: results.slice(0, maxResults),
    tip: results.length ? undefined : '未找到结果，可换关键词或配置 SERPER_API_KEY 获得更好效果'
  };
}

function buildStarOutline({ situation, task, action, result }) {
  return {
    format: 'STAR',
    outline: [
      { section: 'Situation 情境', content: situation },
      { section: 'Task 任务', content: task },
      { section: 'Action 行动', content: action },
      { section: 'Result 结果', content: result }
    ],
    tip: '口述时控制在 1.5-2 分钟，先结论后展开'
  };
}

async function executeTool(name, args) {
  switch (name) {
    case 'get_user_profile':
      return getUserProfile();
    case 'search_questions':
      return searchQuestions(args.keyword || '');
    case 'web_search':
      return webSearch(args.query, args.max_results || 5);
    case 'parse_resume_text':
      return parseResumeText(args.text || '');
    case 'update_user_profile':
      return saveUserProfile(args);
    case 'build_star_outline':
      return buildStarOutline(args);
    default:
      throw new Error(`未知工具: ${name}`);
  }
}

module.exports = {
  TOOL_DEFINITIONS,
  executeTool,
  getUserProfile,
  saveUserProfile,
  setRuntimeProfile,
  searchQuestions,
  webSearch,
  QUESTION_BANK
};
