import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';

describe('@hyperlink-experiments/select-text-links getLinksInSelection', () => {
  let getLinksInSelection: () => string[];

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: vi.fn() },
      },
      contextMenus: {
        create: vi.fn(),
        onClicked: { addListener: vi.fn() },
      },
      scripting: {
        executeScript: vi.fn(),
      },
      tabs: {
        create: vi.fn(),
      },
    });

    const mod = await import('../packages/select-text-links/src/background');
    getLinksInSelection = mod.getLinksInSelection;
  });

  it('returns an empty array when there is no active selection', () => {
    vi.stubGlobal('window', { getSelection: () => null });
    expect(getLinksInSelection()).toEqual([]);

    vi.stubGlobal('window', { getSelection: () => ({ rangeCount: 0 }) });
    expect(getLinksInSelection()).toEqual([]);
  });

  it('extracts deduplicated hrefs from anchors inside the selected range', () => {
    const { document, Node } = parseHTML(`
      <div id="container">
        <a href="https://example.com/one">One</a>
        <a href="https://example.com/two">Two</a>
        <a href="https://example.com/one">Duplicate</a>
        <a>No href</a>
      </div>
    `);
    const container = document.getElementById('container')!;
    const fragment = container.cloneNode(true);

    vi.stubGlobal('Node', Node);
    vi.stubGlobal('window', {
      getSelection: () => ({
        rangeCount: 1,
        getRangeAt: () => ({
          cloneContents: () => fragment,
          commonAncestorContainer: container,
        }),
        containsNode: () => true,
      }),
    });

    expect(getLinksInSelection()).toEqual([
      'https://example.com/one',
      'https://example.com/two',
    ]);
  });

  it('finds the enclosing anchor when selection is inside a single link text node', () => {
    const { document, Node } = parseHTML(
      '<p><a id="link" href="https://web.dev/articles">Web Dev</a></p>',
    );
    const link = document.getElementById('link')!;
    const textNode = link.firstChild!;
    const emptyFragment = document.createDocumentFragment();

    vi.stubGlobal('Node', Node);
    vi.stubGlobal('window', {
      getSelection: () => ({
        rangeCount: 1,
        getRangeAt: () => ({
          cloneContents: () => emptyFragment,
          commonAncestorContainer: textNode,
        }),
        containsNode: () => false,
      }),
    });

    expect(getLinksInSelection()).toEqual(['https://web.dev/articles']);
  });
});
