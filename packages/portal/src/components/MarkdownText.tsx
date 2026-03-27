/**
 * Lightweight markdown renderer for chat messages.
 *
 * Handles the subset of markdown that the AI typically produces:
 * - **bold** and *italic* inline formatting
 * - Numbered lists (1. item)
 * - Unordered lists (- item / * item)
 * - Line breaks (preserved via block splitting)
 *
 * Intentionally minimal — no dependency on a full markdown parser.
 * For a chat UI, this covers the common cases without bloat.
 */

import { useMemo } from 'react';

interface MarkdownTextProps {
  /** The raw markdown string to render. */
  content: string;
  /** Additional CSS class names for the wrapper. */
  className?: string;
}

/**
 * Parse inline markdown (bold, italic) into React elements.
 *
 * Handles nested patterns: **bold** and *italic*.
 * Bold is matched first so **double asterisks** aren't consumed as italic.
 */
function parseInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match **bold** or *italic* — bold first to avoid greedy italic match
  const inlineRegex = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = inlineRegex.exec(text)) !== null) {
    // Text before this match
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    if (match[1] !== undefined) {
      // **bold**
      nodes.push(
        <strong key={match.index} className="font-black">
          {match[1]}
        </strong>,
      );
    } else if (match[2] !== undefined) {
      // *italic*
      nodes.push(
        <em key={match.index} className="italic">
          {match[2]}
        </em>,
      );
    }

    lastIndex = match.index + match[0].length;
  }

  // Remaining text after last match
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [text];
}

/**
 * Classify a line as a list item or plain paragraph text.
 */
interface ListItem {
  type: 'ol' | 'ul';
  content: string;
}

function parseListItem(line: string): ListItem | null {
  // Ordered list: "1. text", "2. text", etc.
  const olMatch = line.match(/^\d+\.\s+(.+)/);
  if (olMatch) return { type: 'ol', content: olMatch[1] };

  // Unordered list: "- text" or "* text" (but not **bold** starting lines)
  const ulMatch = line.match(/^[-]\s+(.+)/);
  if (ulMatch) return { type: 'ul', content: ulMatch[1] };

  // "* text" but only when not "**bold"
  const ulStarMatch = line.match(/^\*\s+(?!\*)(.+)/);
  if (ulStarMatch) return { type: 'ul', content: ulStarMatch[1] };

  return null;
}

/**
 * Group consecutive lines into blocks: paragraphs and lists.
 */
interface ParagraphBlock {
  type: 'paragraph';
  lines: string[];
}

interface ListBlock {
  type: 'list';
  listType: 'ol' | 'ul';
  items: string[];
}

type Block = ParagraphBlock | ListBlock;

function groupBlocks(text: string): Block[] {
  const lines = text.split('\n');
  const blocks: Block[] = [];
  let currentList: ListBlock | null = null;
  let currentParagraph: ParagraphBlock | null = null;

  for (const line of lines) {
    const listItem = parseListItem(line);

    if (listItem) {
      // Flush any current paragraph
      if (currentParagraph) {
        blocks.push(currentParagraph);
        currentParagraph = null;
      }

      // Continue or start a list
      if (currentList && currentList.listType === listItem.type) {
        currentList.items.push(listItem.content);
      } else {
        if (currentList) blocks.push(currentList);
        currentList = { type: 'list', listType: listItem.type, items: [listItem.content] };
      }
    } else {
      // Flush any current list
      if (currentList) {
        blocks.push(currentList);
        currentList = null;
      }

      // Blank line = paragraph break
      if (line.trim() === '') {
        if (currentParagraph) {
          blocks.push(currentParagraph);
          currentParagraph = null;
        }
      } else {
        if (!currentParagraph) {
          currentParagraph = { type: 'paragraph', lines: [] };
        }
        currentParagraph.lines.push(line);
      }
    }
  }

  // Flush remaining
  if (currentList) blocks.push(currentList);
  if (currentParagraph) blocks.push(currentParagraph);

  return blocks;
}

/**
 * Render a lightweight markdown string as React elements.
 *
 * Supports bold, italic, ordered/unordered lists, and paragraph breaks.
 */
export function MarkdownText({ content, className }: MarkdownTextProps) {
  const rendered = useMemo(() => {
    const blocks = groupBlocks(content);

    return blocks.map((block, i) => {
      if (block.type === 'list') {
        const Tag = block.listType === 'ol' ? 'ol' : 'ul';
        const listClass =
          block.listType === 'ol' ? 'list-decimal pl-6 my-2' : 'list-disc pl-6 my-2';
        return (
          <Tag key={i} className={listClass}>
            {block.items.map((item, j) => (
              <li key={j} className="mb-1">
                {parseInline(item)}
              </li>
            ))}
          </Tag>
        );
      }

      // Paragraph: join lines with line breaks
      return (
        <p key={i} className={i > 0 ? 'mt-3' : undefined}>
          {block.lines.map((line, j) => (
            <span key={j}>
              {j > 0 && <br />}
              {parseInline(line)}
            </span>
          ))}
        </p>
      );
    });
  }, [content]);

  return <div className={className}>{rendered}</div>;
}
