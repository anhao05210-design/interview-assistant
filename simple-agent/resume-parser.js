const AdmZip = require('adm-zip');

function extractTextFromDocx(buffer) {
  const zip = new AdmZip(buffer);
  const entry = zip.getEntry('word/document.xml');
  if (!entry) throw new Error('无效的 docx 文件：缺少 document.xml');

  const xml = entry.getData().toString('utf8');
  const paragraphs = xml
    .split(/<\/w:p>/)
    .map((block) => {
      const texts = [...block.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]);
      return texts.join('').trim();
    })
    .filter(Boolean);

  return paragraphs.join('\n');
}

function extractTextFromFile(buffer, filename = '') {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.docx')) return extractTextFromDocx(buffer);
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return buffer.toString('utf8');
  throw new Error('暂不支持该格式，请上传 .docx / .txt / .md');
}

function guessName(text) {
  const m = text.match(/^[\s\S]{0,200}?([^\s\d]{2,4})[\s\-—|｜]/);
  if (m) return m[1];
  const head = text.slice(0, 80).match(/([\u4e00-\u9fa5]{2,4})/);
  return head ? head[1] : '';
}

function guessTarget(text) {
  const patterns = [
    /(?:求职意向|目标岗位|应聘岗位)[：:\s]*([^\n\r]{2,30})/,
    /((?:AI\s*)?产品经理|产品运营|产品策划)/i
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1].trim();
  }
  return '';
}

function extractBullets(text, keywords) {
  const lines = text.split(/\n+/).map((l) => l.replace(/^[\s•·\-*\d.)、]+/, '').trim());
  return lines
    .filter((line) => line.length >= 8 && keywords.some((kw) => line.includes(kw)))
    .slice(0, 8);
}

function extractProjects(text) {
  const section = text.match(
    /(?:项目经历|项目经验|工作经历|实习经历)[\s\S]{0,1200}/i
  );
  if (!section) return '';
  const chunk = section[0].slice(0, 600);
  return chunk.replace(/\n{3,}/g, '\n\n').trim();
}

function parseResumeText(rawText) {
  const text = rawText.replace(/\r/g, '').trim();
  if (!text) throw new Error('简历内容为空');

  const highlights = extractBullets(text, [
    '产品', 'AI', '项目', 'PRD', '数据', '用户', '负责', '推动', '分析', '设计'
  ]);

  return {
    name: guessName(text),
    target: guessTarget(text) || '产品经理',
    highlights: highlights.length ? highlights : [text.slice(0, 120) + '…'],
    projects: extractProjects(text) || text.slice(0, 300),
    rawLength: text.length,
    preview: text.slice(0, 500)
  };
}

function parseResumeFile(buffer, filename) {
  const text = extractTextFromFile(buffer, filename);
  return { ...parseResumeText(text), sourceFile: filename };
}

module.exports = {
  extractTextFromFile,
  parseResumeText,
  parseResumeFile
};
