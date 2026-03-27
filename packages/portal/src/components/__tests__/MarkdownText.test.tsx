import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MarkdownText } from '../MarkdownText';

describe('MarkdownText', () => {
  it('renders plain text as a paragraph', () => {
    const { container } = render(<MarkdownText content="Hello world" />);
    expect(container.textContent).toBe('Hello world');
    expect(container.querySelector('p')).not.toBeNull();
  });

  it('renders **bold** text with <strong> tags', () => {
    const { container } = render(<MarkdownText content="This is **bold** text" />);
    const strong = container.querySelector('strong');
    expect(strong).not.toBeNull();
    expect(strong?.textContent).toBe('bold');
  });

  it('renders *italic* text with <em> tags', () => {
    const { container } = render(<MarkdownText content="This is *italic* text" />);
    const em = container.querySelector('em');
    expect(em).not.toBeNull();
    expect(em?.textContent).toBe('italic');
  });

  it('renders both bold and italic in the same line', () => {
    const { container } = render(
      <MarkdownText content="**bold** and *italic* together" />,
    );
    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.querySelector('em')?.textContent).toBe('italic');
  });

  it('renders ordered lists', () => {
    const { container } = render(
      <MarkdownText content={'1. First item\n2. Second item\n3. Third item'} />,
    );
    const ol = container.querySelector('ol');
    expect(ol).not.toBeNull();
    const items = ol!.querySelectorAll('li');
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toBe('First item');
    expect(items[2].textContent).toBe('Third item');
  });

  it('renders unordered lists with dashes', () => {
    const { container } = render(
      <MarkdownText content={'- Item A\n- Item B'} />,
    );
    const ul = container.querySelector('ul');
    expect(ul).not.toBeNull();
    expect(ul!.querySelectorAll('li')).toHaveLength(2);
  });

  it('renders multiple paragraphs separated by blank lines', () => {
    const { container } = render(
      <MarkdownText content={'First paragraph.\n\nSecond paragraph.'} />,
    );
    const paragraphs = container.querySelectorAll('p');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].textContent).toBe('First paragraph.');
    expect(paragraphs[1].textContent).toBe('Second paragraph.');
  });

  it('applies className to the wrapper div', () => {
    const { container } = render(
      <MarkdownText content="text" className="text-lg font-bold" />,
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain('text-lg');
    expect(wrapper.className).toContain('font-bold');
  });

  it('handles inline formatting inside list items', () => {
    const { container } = render(
      <MarkdownText content={'1. **Bold** item\n2. *Italic* item'} />,
    );
    const items = container.querySelectorAll('li');
    expect(items[0].querySelector('strong')?.textContent).toBe('Bold');
    expect(items[1].querySelector('em')?.textContent).toBe('Italic');
  });

  it('does not treat ** at line start as unordered list', () => {
    const { container } = render(
      <MarkdownText content="**How specifically** do you plan to fund this?" />,
    );
    expect(container.querySelector('ul')).toBeNull();
    expect(container.querySelector('strong')?.textContent).toBe('How specifically');
  });

  it('handles mixed content: paragraphs and lists', () => {
    const content = 'Intro paragraph.\n\n1. First\n2. Second\n\nClosing paragraph.';
    const { container } = render(<MarkdownText content={content} />);
    const paragraphs = container.querySelectorAll('p');
    expect(paragraphs).toHaveLength(2);
    expect(container.querySelector('ol')).not.toBeNull();
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });
});
