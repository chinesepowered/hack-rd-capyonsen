// Stage for the demo video and the Devpost stills: a phone showing the post
// in a feed, switching to the expanded game, plus a caption. The recording
// script drives it through `window.stage`.

function el<T extends HTMLElement>(id: string, ctor: { new (): T }): T {
  const found = document.getElementById(id);
  if (!(found instanceof ctor)) throw new Error(`missing #${id}`);
  return found;
}

const inline = el('inline', HTMLIFrameElement);
const game = el('game', HTMLIFrameElement);
const feed = el('feed', HTMLDivElement);
const expanded = el('expanded', HTMLDivElement);
const caption = el('caption', HTMLParagraphElement);
const kicker = el('kicker', HTMLParagraphElement);
const finger = el('finger', HTMLDivElement);
const cover = el('cover', HTMLDivElement);

let post = '';
let user = 'alice';

function url(page: 'splash' | 'game', mode: 'inline' | 'expanded'): string {
  return `/src/client/${page}.html?${new URLSearchParams({ post, user, mode }).toString()}`;
}

const stage = {
  setPost(id: string, title: string, who: string): void {
    post = id;
    user = who;
    el('post-title', HTMLHeadingElement).textContent = title;
    el('chrome-title', HTMLSpanElement).textContent = title;
  },
  feed(): void {
    expanded.hidden = true;
    feed.hidden = false;
    game.src = 'about:blank';
    inline.src = url('splash', 'inline');
  },
  expand(): void {
    game.src = url('game', 'expanded');
    expanded.hidden = false;
  },
  caption(kick: string, text: string): void {
    caption.classList.add('fade');
    window.setTimeout(() => {
      kicker.textContent = kick;
      caption.textContent = text;
      caption.classList.remove('fade');
    }, 300);
  },
  finger(x: number, y: number, down: boolean): void {
    finger.hidden = false;
    finger.style.left = `${x}px`;
    finger.style.top = `${y}px`;
    finger.classList.toggle('down', down);
  },
  hideFinger(): void {
    finger.hidden = true;
  },
  cover(on: boolean): void {
    cover.classList.toggle('on', on);
  },
};

declare global {
  interface Window {
    stage: typeof stage;
  }
}
window.stage = stage;

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const data = event.data;
  if (typeof data !== 'object' || data === null || !('type' in data)) return;
  if (data.type === 'expand') stage.expand();
  if (data.type === 'collapse') stage.feed();
});

export {};
