// Harness control panel: drives the fake platform and shows a post the way a
// feed would, with the expanded view in a modal.

type Post = { id: string; title: string; createdAt: number };
type ShellComment = { id: string; parentId: string; postId: string; text: string; author: string; stickied: boolean };
type HarnessEvent = { at: number; kind: string; detail: Record<string, unknown> };
type State = {
  now: number;
  today: string;
  posts: Post[];
  comments: ShellComment[];
  events: HarnessEvent[];
  flairs: Record<string, string>;
};

function byId<T extends HTMLElement>(id: string, ctor: { new (): T }): T {
  const el = document.getElementById(id);
  if (!(el instanceof ctor)) throw new Error(`missing #${id}`);
  return el;
}

const userSelect = byId('user', HTMLSelectElement);
const deviceSelect = byId('device', HTMLSelectElement);
const inline = byId('inline', HTMLIFrameElement);
const expanded = byId('expanded', HTMLIFrameElement);
const modal = byId('modal', HTMLDivElement);
const modalBox = byId('modal-box', HTMLDivElement);
const toastEl = byId('toast', HTMLDivElement);

let selectedPost = sessionStorage.getItem('harness:post') ?? '';
userSelect.value = sessionStorage.getItem('harness:user') ?? 'alice';
deviceSelect.value = sessionStorage.getItem('harness:device') ?? 'phone';

function isState(value: unknown): value is State {
  return typeof value === 'object' && value !== null && 'posts' in value && 'events' in value;
}

async function call(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<unknown> {
  const init: RequestInit = { method, headers: { 'content-type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await fetch(path, init);
  return res.json();
}

function toast(text: string): void {
  toastEl.textContent = text;
  toastEl.hidden = false;
  window.setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function pageUrl(page: 'splash' | 'game', mode: 'inline' | 'expanded'): string {
  const params = new URLSearchParams({ post: selectedPost, user: userSelect.value, mode });
  return `/src/client/${page}.html?${params.toString()}`;
}

function loadInline(): void {
  inline.src = selectedPost ? pageUrl('splash', 'inline') : 'about:blank';
}

function render(state: State): void {
  byId('clock', HTMLParagraphElement).textContent = `${new Date(state.now).toISOString().replace('T', ' ').slice(0, 19)} (${state.today})`;
  if (!selectedPost && state.posts[0]) {
    selectedPost = state.posts[0].id;
    sessionStorage.setItem('harness:post', selectedPost);
    loadInline();
  }
  const current = state.posts.find((p) => p.id === selectedPost);
  byId('post-title', HTMLHeadingElement).textContent = current ? current.title : 'No post yet. Run the midnight scheduler.';

  const posts = byId('posts', HTMLOListElement);
  posts.replaceChildren(
    ...state.posts.map((p) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.textContent = `${p.id === selectedPost ? '> ' : ''}${p.title}`;
      b.addEventListener('click', () => {
        selectedPost = p.id;
        sessionStorage.setItem('harness:post', p.id);
        loadInline();
        void refresh();
      });
      li.append(b);
      return li;
    })
  );

  const comments = byId('comments', HTMLOListElement);
  const forPost = state.comments.filter((c) => c.postId === selectedPost).reverse();
  comments.replaceChildren(
    ...forPost.map((c) => {
      const li = document.createElement('li');
      if (c.parentId.startsWith('t1_')) li.className = 'reply';
      const who = document.createElement('div');
      who.className = 'author';
      who.textContent = `u/${c.author}${c.stickied ? ' (pinned)' : ''}`;
      const text = document.createElement('div');
      text.textContent = c.text;
      li.append(who, text);
      return li;
    })
  );

  const events = byId('events', HTMLOListElement);
  events.replaceChildren(
    ...state.events.slice(0, 30).map((e) => {
      const li = document.createElement('li');
      li.textContent = `${e.kind} ${JSON.stringify(e.detail).slice(0, 90)}`;
      return li;
    })
  );
}

async function refresh(): Promise<void> {
  const state = await call('/__harness/state');
  if (isState(state)) render(state);
}

async function action(path: string, label: string): Promise<void> {
  await call(path, 'POST', {});
  toast(label);
  await refresh();
  loadInline();
}

byId('scheduler', HTMLButtonElement).addEventListener('click', () => void action('/__harness/scheduler', 'Scheduler ran'));
byId('menu-daily', HTMLButtonElement).addEventListener('click', () => void action('/__harness/menu/post-daily', 'Menu: post-daily'));
byId('menu-community', HTMLButtonElement).addEventListener('click', () => void action('/__harness/menu/post-community', 'Menu: post-community'));
byId('seed', HTMLButtonElement).addEventListener('click', () => void action('/__harness/seed-springs', 'Seeded community springs'));
byId('reset', HTMLButtonElement).addEventListener('click', () => {
  selectedPost = '';
  sessionStorage.removeItem('harness:post');
  void action('/__harness/reset', 'Reset');
});
byId('hour', HTMLButtonElement).addEventListener('click', () => void action('/__harness/clock?advanceMs=3600000', '+1 hour'));
byId('nextday', HTMLButtonElement).addEventListener('click', () => {
  const next = new Date(Date.now());
  void (async () => {
    const res = await call('/__harness/clock');
    const now = typeof res === 'object' && res !== null && 'now' in res && typeof res.now === 'number' ? res.now : next.getTime();
    const midnight = (Math.floor(now / 86_400_000) + 1) * 86_400_000 + 5000;
    await call(`/__harness/clock?set=${new Date(midnight).toISOString()}`, 'POST', {});
    toast('Clock moved to the next day');
    await refresh();
  })();
});

userSelect.addEventListener('change', () => {
  sessionStorage.setItem('harness:user', userSelect.value);
  loadInline();
});
deviceSelect.addEventListener('change', () => {
  sessionStorage.setItem('harness:device', deviceSelect.value);
});

function openExpanded(entry: string): void {
  modalBox.classList.toggle('desktop', deviceSelect.value === 'desktop');
  expanded.src = pageUrl(entry === 'default' ? 'splash' : 'game', 'expanded');
  modal.hidden = false;
}

function closeExpanded(): void {
  modal.hidden = true;
  expanded.src = 'about:blank';
  loadInline();
  void refresh();
}

byId('close', HTMLButtonElement).addEventListener('click', closeExpanded);

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const data = event.data;
  if (typeof data !== 'object' || data === null || !('source' in data) || data.source !== 'onsen-harness') return;
  const type = 'type' in data ? data.type : '';
  if (type === 'expand') openExpanded('entry' in data && typeof data.entry === 'string' ? data.entry : 'game');
  if (type === 'collapse') closeExpanded();
  if (type === 'toast' && 'text' in data && typeof data.text === 'string') toast(data.text);
  if (type === 'navigate' && 'url' in data && typeof data.url === 'string') toast(`navigateTo ${data.url}`);
  if (type === 'login') {
    userSelect.value = 'alice';
    sessionStorage.setItem('harness:user', 'alice');
    if (!modal.hidden) openExpanded('game');
    loadInline();
  }
  void refresh();
});

loadInline();
void refresh();
window.setInterval(() => void refresh(), 4000);

export {};
