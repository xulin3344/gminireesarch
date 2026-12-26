import React, { useMemo } from 'react';
import { marked } from 'marked';

export interface HeadingItem {
  id: string;
  level: number;
  text: string;
}

export function extractHeadings(markdown: string): HeadingItem[] {
  const items: HeadingItem[] = [];
  const lines = markdown.split(/\r?\n/);
  let idx = 0;
  for (const line of lines) {
    const match = line.match(/^(#{1,3})\s+(.+)$/);
    if (match) {
      const level = match[1].length;
      const text = match[2].replace(/[*_`[\]]/g, '').trim();
      items.push({ id: `sec-${idx++}`, level, text });
    }
  }
  return items;
}

interface Props {
  content: string;
  className?: string;
}

export const MarkdownView: React.FC<Props> = ({ content, className = '' }) => {
  const html = useMemo(() => {
    let headingIdx = 0;
    const renderer = new marked.Renderer();
    renderer.heading = ({ tokens, depth }) => {
      const text = tokens.map((t) => ('text' in t ? t.text : '')).join('');
      const id = depth <= 3 ? `sec-${headingIdx++}` : '';
      const attr = id ? ` id="${id}"` : '';
      return `<h${depth}${attr}>${text}</h${depth}>\n`;
    };
    renderer.link = ({ href, title, text }) => {
      const t = title ? ` title="${title}"` : '';
      return `<a href="${href}" target="_blank" rel="noopener noreferrer"${t}>${text}</a>`;
    };
    return marked.parse(content || '', {
      gfm: true,
      breaks: true,
      renderer,
    }) as string;
  }, [content]);

  return (
    <div
      className={`rf-prose ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
