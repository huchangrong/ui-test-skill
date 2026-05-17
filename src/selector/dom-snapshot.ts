import { Page } from 'playwright';

export interface DOMNode {
  tag: string;
  attributes: Record<string, string>;
  children: DOMNode[];
  rect: { x: number; y: number; width: number; height: number };
  text?: string;
}

export interface DOMSnapshot {
  url: string;
  timestamp: string;
  root: DOMNode;
  node_count: number;
}

export async function collectDOMSnapshot(
  page: Page,
  options?: { maxDepth?: number; includeInvisible?: boolean }
): Promise<DOMSnapshot> {
  const maxDepth = options?.maxDepth ?? 15;
  const includeInvisible = options?.includeInvisible ?? false;

  const url = page.url();
  const timestamp = new Date().toISOString();

  const root = await page.evaluate(
    ({ maxDepth, includeInvisible }) => {
      let nodeCount = 0;

      function walkDOM(node: Node, depth: number): any | null {
        if (depth > maxDepth) return null;
        if (node.nodeType !== Node.ELEMENT_NODE) return null;

        const el = node as Element;
        nodeCount++;

        const rect = el.getBoundingClientRect();
        if (!includeInvisible && rect.width === 0 && rect.height === 0) return null;

        const attributes: Record<string, string> = {};
        for (let i = 0; i < el.attributes.length; i++) {
          const attr = el.attributes[i];
          attributes[attr.name] = attr.value;
        }

        const children: any[] = [];
        for (let i = 0; i < el.childNodes.length; i++) {
          const child = walkDOM(el.childNodes[i], depth + 1);
          if (child) children.push(child);
        }

        const childNodes = el.childNodes;
        const textParts: string[] = [];
        for (let i = 0; i < childNodes.length; i++) {
          const n = childNodes[i];
          if (n.nodeType === Node.TEXT_NODE) {
            const t = n.textContent?.trim();
            if (t && t.length > 0) {
              textParts.push(t);
            }
          }
        }
        const directText = textParts.join(' ');

        return {
          tag: el.tagName.toLowerCase(),
          attributes,
          children,
          rect: {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          },
          text: directText.length > 0 ? directText : undefined,
        };
      }

      const root = walkDOM(document.documentElement, 0);

      return { root, nodeCount };
    },
    { maxDepth, includeInvisible }
  );

  return {
    url,
    timestamp,
    root: root.root,
    node_count: root.nodeCount,
  };
}
