import { Window } from 'happy-dom';

/** Gives React and Vue a page to draw on. Import it before them; requests still go through Node.js. */
const page = new Window({ url: 'https://shop.example.com/' });
const names = [
  'document',
  'HTMLElement',
  'HTMLIFrameElement',
  'Element',
  'SVGElement',
  'MathMLElement',
  'ShadowRoot',
  'Node',
  'Text',
  'Comment',
] as const;
Object.assign(globalThis, { window: page });
for (const name of names)
  Object.defineProperty(globalThis, name, { value: page[name as never], configurable: true });

/** A fresh element on the page to draw in. */
export function newRoot(): HTMLElement {
  const root = document.createElement('div');
  document.body.append(root);
  return root;
}
