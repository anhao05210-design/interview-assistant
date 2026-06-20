const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { runAgent } = require('./core');
const { setRuntimeProfile, saveUserProfile, getUserProfile } = require('./tools');
const { parseResumeFile } = require('./resume-parser');

const app = express();
const PORT = process.env.PORT || 3456;
const ROOT = path.join(__dirname, '..');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

app.use(express.json({ limit: '2mb' }));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'interview-agent',
    tools: ['get_user_profile', 'search_questions', 'web_search', 'parse_resume_text', 'update_user_profile', 'build_star_outline'],
    hasSerper: Boolean(process.env.SERPER_API_KEY)
  });
});

app.get('/api/profile', (_req, res) => {
  res.json(getUserProfile());
});

app.post('/api/profile', (req, res) => {
  try {
    const body = req.body || {};
    const profile = saveUserProfile({
      name: body.name,
      target: body.target,
      highlights: body.highlights || (body.summary || '').split('\n').filter(Boolean),
      projects: body.projects
    });
    res.json({ ok: true, profile });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/resume/parse', upload.single('file'), (req, res) => {
  try {
    if (req.file) {
      const parsed = parseResumeFile(req.file.buffer, req.file.originalname);
      saveUserProfile({
        name: parsed.name,
        target: parsed.target,
        highlights: parsed.highlights,
        projects: parsed.projects
      });
      return res.json({ ok: true, parsed });
    }

    const text = (req.body && req.body.text) || '';
    if (!text.trim()) return res.status(400).json({ error: '请上传文件或粘贴简历文本' });

    const { parseResumeText } = require('./resume-parser');
    const parsed = parseResumeText(text);
    saveUserProfile({
      name: parsed.name,
      target: parsed.target,
      highlights: parsed.highlights,
      projects: parsed.projects
    });
    res.json({ ok: true, parsed });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/agent', async (req, res) => {
  const { question, apiKey, apiBase, model, profile } = req.body || {};

  if (!question || !question.trim()) {
    return res.status(400).json({ error: '缺少 question' });
  }
  if (!apiKey) {
    return res.status(400).json({ error: '缺少 apiKey，请在网页设置中配置' });
  }

  if (profile) setRuntimeProfile(profile);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runAgent(question.trim(), {
      apiKey,
      apiBase: apiBase || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      model: model || process.env.OPENAI_MODEL || 'gpt-4o-mini',
      onEvent: (ev) => send('step', ev)
    });

    send('done', { answer: result.answer, steps: result.steps });
  } catch (err) {
    send('error', { message: err.message });
  } finally {
    res.end();
  }
});

app.use(express.static(ROOT));

app.get('/', (_req, res) => {
  const htmlPath = path.join(ROOT, 'interview-assistant.html');
  if (fs.existsSync(htmlPath)) res.sendFile(htmlPath);
  else res.send('interview-assistant.html not found');
});

app.listen(PORT, () => {
  console.log(`\n🎤 面试 Agent 服务已启动`);
  console.log(`   网页: http://localhost:${PORT}`);
  console.log(`   API:  http://localhost:${PORT}/api/health`);
  console.log(`\n工具: 背景查询 | 题库搜索 | 联网搜索 | 简历解析 | STAR 大纲`);
  if (process.env.SERPER_API_KEY) console.log('   联网: Serper API 已启用');
  else console.log('   联网: DuckDuckGo（可选 SERPER_API_KEY 增强）\n');
});
