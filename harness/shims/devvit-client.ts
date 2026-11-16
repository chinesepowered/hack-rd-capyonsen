// Stand-in for `@devvit/web/client` in the local harness. The fake post and
// user come from the page URL (?post=t3_...&user=alice&mode=inline). Effects
// that Reddit would show (toasts, navigation, the login prompt) are drawn in
// the page and reported to the harness shell when the page is inside it.

const params = new URLSearchParams(window.location.search);

type HarnessUserInfo = { id: `t2_${string}`; username: string };

const USERS: Record<string, HarnessUserInfo> = {
  alice: { id: 't2_alice', username: 'pebble_friend' },
  bob: { id: 't2_bob', username: 'steam_puff' },
  carol: { id: 't2_carol', username: 'warm_towel' },
  keeper: { id: 't2_keeper', username: 'onsen_keeper' },
};

const userKey = params.get('user') ?? 'alice';
const user: HarnessUserInfo | undefined = USERS[userKey];
const postParam = params.get('post') ?? '';

export const context = {
  postId: postParam.startsWith('t3_') ? postParam : 't3_missing',
  userId: user?.id,
  username: user?.username,
  subredditId: 't5_onsen',
  subredditName: 'CapybaraOnsen',
  appName: 'capybara-onsen',
  appSlug: 'capybara-onsen',
  appVersion: '0.0.0-harness',
  loid: user ? undefined : 'harness-loid',
  commentId: undefined,
  postData: undefined,
  snoovatar: undefined,
  client: undefined,
  postAuthorId: undefined,
};

const inShell = window.parent !== window;

function tellShell(message: Record<string, unknown>): void {
  if (inShell) window.parent.postMessage({ source: 'onsen-harness', ...message }, '*');
}

function harnessLog(kind: string, detail: unknown): void {
  const log = document.documentElement.dataset['harnessLog'] ?? '';
  document.documentElement.dataset['harnessLog'] = `${log}${kind}:${JSON.stringify(detail)}\n`;
}

let toastTimer: number | undefined;

function drawToast(text: string): void {
  let el = document.getElementById('harness-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'harness-toast';
    el.setAttribute('data-testid', 'harness-toast');
    el.setAttribute('role', 'status');
    el.style.cssText =
      'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);max-width:90%;' +
      'background:#1c1c1c;color:#fff;font:600 14px/1.3 system-ui,sans-serif;padding:10px 16px;' +
      'border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:2147483647;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.display = 'block';
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (el) el.style.display = 'none';
  }, 2600);
}

type ToastArg = string | { text: string; appearance?: 'neutral' | 'success' };

export function showToast(toast: ToastArg): void {
  const text = typeof toast === 'string' ? toast : toast.text;
  harnessLog('toast', text);
  drawToast(text);
  tellShell({ type: 'toast', text });
}

export function navigateTo(target: string | { url: string }): void {
  const url = typeof target === 'string' ? target : target.url;
  harnessLog('navigateTo', url);
  tellShell({ type: 'navigate', url });
  drawToast(`navigateTo: ${url}`);
}

function entryUrl(entry: string, mode: 'inline' | 'expanded'): string {
  const page = entry === 'default' ? 'splash.html' : `${entry}.html`;
  const next = new URLSearchParams(params);
  next.set('mode', mode);
  return `/src/client/${page}?${next.toString()}`;
}

export function getWebViewMode(): 'inline' | 'expanded' {
  return params.get('mode') === 'expanded' ? 'expanded' : 'inline';
}

export function requestExpandedMode(_event: MouseEvent, entry: string, options?: { title?: string }): void {
  harnessLog('requestExpandedMode', entry);
  if (inShell) {
    tellShell({ type: 'expand', entry, title: options?.title ?? '' });
    return;
  }
  window.location.href = entryUrl(entry, 'expanded');
}

export function exitExpandedMode(_event: MouseEvent): void {
  harnessLog('exitExpandedMode', '');
  if (inShell) {
    tellShell({ type: 'collapse' });
    return;
  }
  window.location.href = entryUrl('default', 'inline');
}

export function showLoginPrompt(): void {
  harnessLog('showLoginPrompt', '');
  if (inShell) {
    tellShell({ type: 'login' });
    return;
  }
  const next = new URLSearchParams(params);
  next.set('user', 'alice');
  window.location.search = next.toString();
}

export async function showShareSheet(opts: { title?: string; text?: string; data?: string }): Promise<void> {
  harnessLog('share', opts);
  drawToast('Share sheet opened');
  tellShell({ type: 'share', text: opts.text ?? '' });
}

export function getShareData(): string | undefined {
  return undefined;
}

export async function canRunAsUser(_event: Event): Promise<boolean> {
  return true;
}

export async function showForm(): Promise<undefined> {
  return undefined;
}

export function addWebViewModeListener(): void {}
export function removeWebViewModeListener(): void {}
