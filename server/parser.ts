import path from 'node:path';
import mammoth from 'mammoth';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { extractText } from 'unpdf';

function createTurndown(): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
  });
  td.use(gfm);
  td.remove(['script', 'style', 'noscript']);
  return td;
}

export interface ParsedDocument {
  title: string;
  markdown: string;
  fileName?: string;
}

function stripFrontmatter(md: string): { body: string; fmTitle?: string } {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { body: md };
  const fm = match[1];
  const titleMatch = fm.match(/^title:\s*['"]?(.+?)['"]?\s*$/m);
  return {
    body: md.slice(match[0].length),
    fmTitle: titleMatch ? titleMatch[1].trim() : undefined,
  };
}

function inferTitle(markdown: string, fileName?: string): string {
  const h1 = markdown.match(/^#\s+(.+)$/m);
  if (h1 && h1[1].trim().length > 1) {
    return h1[1].replace(/[*_`#[\]]/g, '').trim().slice(0, 120);
  }
  const h2 = markdown.match(/^##\s+(.+)$/m);
  if (h2 && h2[1].trim().length > 1) {
    return h2[1].replace(/[*_`#[\]]/g, '').trim().slice(0, 120);
  }
  if (fileName) {
    const base = path.basename(fileName, path.extname(fileName));
    if (base && base.trim().length > 1) return base.trim();
  }
  const firstLine = markdown
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 4);
  return (firstLine ?? '未命名研究报告').replace(/[*_`#[\]]/g, '').slice(0, 80);
}

function cleanMarkdown(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function parseDocumentBuffer(
  buffer: Buffer,
  fileName: string
): Promise<ParsedDocument> {
  const ext = path.extname(fileName).toLowerCase();

  if (ext === '.docx') {
    const result = await mammoth.convertToHtml(
      { buffer },
      {
        styleMap: [
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Subtitle'] => p.subtitle:fresh",
        ],
      }
    );
    const td = createTurndown();
    const md = cleanMarkdown(td.turndown(result.value));
    return {
      title: inferTitle(md, fileName),
      markdown: md,
      fileName,
    };
  }

  if (ext === '.pdf') {
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    const rawText = typeof text === 'string' ? text : '';
    const md = cleanMarkdown(
      rawText.replace(/([。！？.!?])\n([^\n#-*])/g, '$1\n\n$2')
    );
    return {
      title: inferTitle(md, fileName),
      markdown: md,
      fileName,
    };
  }

  if (ext === '.html' || ext === '.htm') {
    const html = buffer.toString('utf-8');
    const td = createTurndown();
    const md = cleanMarkdown(td.turndown(html));
    return {
      title: inferTitle(md, fileName),
      markdown: md,
      fileName,
    };
  }

  // .md, .markdown, .txt
  const text = buffer.toString('utf-8');
  const { body, fmTitle } = stripFrontmatter(text);
  const md = cleanMarkdown(body);
  return {
    title: fmTitle || inferTitle(md, fileName),
    markdown: md,
    fileName,
  };
}

export function parsePastedContent(input: {
  text: string;
  html?: string;
  title?: string;
}): ParsedDocument {
  let md: string;
  if (input.html && /<(h[1-6]|table|ul|ol|p|strong|a)\b/i.test(input.html)) {
    const td = createTurndown();
    md = cleanMarkdown(td.turndown(input.html));
  } else {
    const { body } = stripFrontmatter(input.text);
    md = cleanMarkdown(body);
  }
  return {
    title: input.title?.trim() || inferTitle(md),
    markdown: md,
  };
}
