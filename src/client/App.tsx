// Expanded view: today's spring (with a first-visit tutorial), community
// springs and the spring builder.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { showLoginPrompt, showToast } from '@devvit/web/client';
import type { InitResponse, ResultInfo } from '../shared/api';
import { isHintKind, type HintKind } from '../shared/hints';
import { formatDuration, scoreFor } from '../shared/scoring';
import { analyze } from '../shared/solver';
import { parsePlacement } from '../shared/validate';
import type { Placement } from '../shared/wishes';
import { BackIcon, HelpIcon, OnsenMark, SoundIcon, SpringsIcon, SteamLevel } from './art/icons';
import { SvgDefs } from './art/SvgDefs';
import { PlayView, type SolvedInfo } from './game/PlayView';
import { ResultCard } from './game/ResultCard';
import { api } from './lib/api';
import { useActiveTimer, useSound } from './lib/hooks';
import { journey } from './lib/journey';
import { readJson, readLocal, removeLocal, storageKeys, writeJson, writeLocal } from './lib/storage';
import { Builder } from './screens/Builder';
import { SpringPlay } from './screens/SpringPlay';
import { Springs } from './screens/Springs';
import { Tutorial } from './screens/Tutorial';

type Screen =
  | { name: 'loading' }
  | { name: 'error'; message: string }
  | { name: 'tutorial' }
  | { name: 'daily' }
  | { name: 'springs' }
  | { name: 'spring'; id: string }
  | { name: 'builder' };

type Saved = { placement: Placement; moves: number; activeMs: number; hintsUsed: HintKind[] };

function readSaved(key: string, init: InitResponse): Saved | undefined {
  const raw = readJson(key);
  if (typeof raw !== 'object' || raw === null) return undefined;
  const placement = 'placement' in raw ? parsePlacement(raw.placement, init.puzzle) : undefined;
  if (!placement) return undefined;
  const num = (k: string): number => {
    const v: unknown = k in raw ? Reflect.get(raw, k) : 0;
    return typeof v === 'number' && Number.isFinite(v) ? v : 0;
  };
  const hintsRaw: unknown = 'hintsUsed' in raw ? raw.hintsUsed : [];
  const hintsUsed = Array.isArray(hintsRaw) ? hintsRaw.filter(isHintKind) : [];
  return { placement, moves: num('moves'), activeMs: num('activeMs'), hintsUsed };
}

function useWide(): boolean {
  const query = '(min-width: 760px) and (min-height: 560px)';
  const [wide, setWide] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const fn = (e: MediaQueryListEvent): void => setWide(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return wide;
}

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'loading' });
  const [init, setInit] = useState<InitResponse | null>(null);
  const [result, setResult] = useState<ResultInfo | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [sound, setSound] = useSound();
  const [springTimer, setSpringTimer] = useState<number | null>(null);
  const [skewMs, setSkewMs] = useState(0);
  const [springTitle, setSpringTitle] = useState<{ title: string; author: string } | null>(null);
  const onSpringTitle = useCallback((title: string, author: string) => setSpringTitle({ title, author }), []);
  const wide = useWide();
  const started = useRef(false);
  const hintsUsedRef = useRef<HintKind[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await api.init();
      setInit(data);
      setSkewMs(data.clock.serverNow - Date.now());
      hintsUsedRef.current = data.progress.hintsUsed.length
        ? data.progress.hintsUsed
        : (readSaved(storageKeys.board(data.post.postId, data.me.username), data)?.hintsUsed ?? []);
      journey.ready();
      let solved = data.progress.result;
      const pending = readSaved(storageKeys.pendingResult(data.post.postId), data);
      if (!solved && pending && data.me.loggedIn) {
        try {
          const migrated = await api.migrate(pending.placement, pending.moves, pending.activeMs, pending.hintsUsed);
          solved = migrated.result;
          removeLocal(storageKeys.pendingResult(data.post.postId));
          showToast({ text: 'Your soak was saved to your account.', appearance: 'success' });
        } catch {
          // keep the pending result for another try
        }
      }
      if (solved) {
        setResult(solved);
        setShowResult(true);
      }
      const tutorialDone = data.me.tutorialDone || readLocal(storageKeys.tutorial) === '1';
      setScreen(!tutorialDone && !solved ? { name: 'tutorial' } : { name: 'daily' });
    } catch (e) {
      setScreen({ name: 'error', message: e instanceof Error ? e.message : 'The onsen did not open.' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saved = useMemo(
    () => (init ? readSaved(storageKeys.board(init.post.postId, init.me.username), init) : undefined),
    [init]
  );
  const solution = useMemo(() => (init && result ? analyze(init.puzzle).example : undefined), [init, result]);

  const dailyRunning = screen.name === 'daily' && init !== null && result === null;
  const activeMs = useActiveTimer(dailyRunning, saved?.activeMs ?? 0);
  const activeRef = useRef(activeMs);
  useEffect(() => {
    activeRef.current = activeMs;
  }, [activeMs]);

  useEffect(() => {
    if (!dailyRunning || started.current) return;
    started.current = true;
    api.start().catch(() => undefined);
  }, [dailyRunning]);

  const finishTutorial = useCallback(() => {
    writeLocal(storageKeys.tutorial, '1');
    if (init?.me.loggedIn) api.tutorialDone().catch(() => undefined);
    setScreen({ name: 'daily' });
  }, [init]);

  const onDailyChange = useCallback(
    (placement: Placement, moves: number) => {
      if (!init) return;
      writeJson(storageKeys.board(init.post.postId, init.me.username), {
        placement,
        moves,
        activeMs: activeRef.current,
        hintsUsed: hintsUsedRef.current,
      });
    },
    [init]
  );

  const dailyHints = useCallback(async (kind: HintKind, placement: Placement) => {
    const res = await api.hint(kind, placement);
    const merged = [...new Set([...hintsUsedRef.current, ...res.hintsUsed])];
    hintsUsedRef.current = merged;
    return { hint: res.hint, hintsUsed: merged };
  }, []);

  const onDailySolved = useCallback(
    (info: SolvedInfo) => {
      if (!init) return;
      const activeMs = Math.max(1000, Math.round(activeRef.current));
      const hintsUsed = info.hintsUsed;
      journey.end(true, scoreFor(activeMs, hintsUsed.length));
      api
        .solve(info.placement, info.moves, activeMs, hintsUsed)
        .then((res) => {
          setResult(res.result);
          setShowResult(true);
          removeLocal(storageKeys.board(init.post.postId, init.me.username));
          if (!init.me.loggedIn) {
            writeJson(storageKeys.pendingResult(init.post.postId), {
              placement: info.placement,
              moves: info.moves,
              activeMs,
              hintsUsed,
            });
          }
        })
        .catch((e: unknown) => {
          showToast(e instanceof Error ? e.message : 'Could not save your soak. Try again.');
        });
    },
    [init]
  );

  const timerMs = screen.name === 'daily' ? (result ? result.timeMs : activeMs) : screen.name === 'spring' ? springTimer : null;

  const header = (() => {
    if (!init) return null;
    const back =
      screen.name === 'springs' || screen.name === 'builder' || screen.name === 'spring' ? (
        <button
          type="button"
          className="icon-btn on-dark"
          aria-label={screen.name === 'springs' ? "Back to today's spring" : 'Back to community springs'}
          onClick={() => {
            setSpringTitle(null);
            setScreen(screen.name === 'springs' ? { name: 'daily' } : { name: 'springs' });
          }}
        >
          <BackIcon />
        </button>
      ) : (
        <span className="brand-mark" aria-hidden="true">
          <OnsenMark size={28} />
        </span>
      );
    const daily = init.post.kind === 'daily';
    const title =
      screen.name === 'springs'
        ? 'Community springs'
        : screen.name === 'builder'
          ? 'Build a spring'
          : screen.name === 'spring'
            ? (springTitle?.title ?? 'Community spring')
            : screen.name === 'tutorial'
              ? 'Welcome to the onsen'
              : daily
                ? `#${init.post.number} · ${init.post.weekday}`
                : (init.post.springTitle ?? init.post.label);
    const sub =
      screen.name === 'daily' ? (
        <span className="bar-sub">
          <span className="brand-name">{init.post.builtBy ? `Built by u/${init.post.builtBy}` : 'Capybara Onsen'} · </span>
          <SteamLevel level={init.post.difficulty.level} /> {init.post.difficulty.label}
        </span>
      ) : screen.name === 'tutorial' ? (
        <span className="bar-sub">Capybara Onsen · quick start</span>
      ) : screen.name === 'spring' && springTitle ? (
        <span className="bar-sub">Community spring by u/{springTitle.author}</span>
      ) : (
        <span className="bar-sub">Capybara Onsen</span>
      );
    return (
      <header className="bar">
        {back}
        <div className="bar-title">
          <h1>{title}</h1>
          {sub}
        </div>
        {timerMs !== null && (
          <span className="timer" aria-label={`Time ${formatDuration(timerMs)}`}>
            {formatDuration(timerMs)}
          </span>
        )}
        <button
          type="button"
          className="icon-btn on-dark"
          aria-pressed={sound}
          aria-label={sound ? 'Sound on' : 'Sound off'}
          onClick={() => setSound(!sound)}
        >
          <SoundIcon on={sound} />
        </button>
        {screen.name === 'daily' && (
          <>
            <button type="button" className="icon-btn on-dark" aria-label="How to play" onClick={() => setScreen({ name: 'tutorial' })}>
              <HelpIcon />
            </button>
            <button type="button" className="icon-btn on-dark" aria-label="Community springs" onClick={() => setScreen({ name: 'springs' })}>
              <SpringsIcon />
            </button>
          </>
        )}
      </header>
    );
  })();

  let body: ReactNode = null;
  if (screen.name === 'loading') {
    body = (
      <div className="loading" role="status">
        <OnsenMark size={48} />
        <p>Filling the onsen...</p>
      </div>
    );
  } else if (screen.name === 'error') {
    body = (
      <div className="empty">
        <p>{screen.message}</p>
        <button type="button" className="btn btn-primary" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  } else if (init && screen.name === 'tutorial') {
    body = <Tutorial wide={wide} onDone={finishTutorial} />;
  } else if (init && screen.name === 'daily') {
    body = (
      <>
        <PlayView
          key={result ? 'solved' : 'open'}
          puzzle={init.puzzle}
          wide={wide}
          locked={result !== null}
          initial={
            result && solution
              ? { placement: Object.fromEntries(init.puzzle.guests.map((g, i) => [g, solution[i] ?? 0])), moves: 0 }
              : saved
                ? { placement: saved.placement, moves: saved.moves }
                : undefined
          }
          hintsUsed={init.progress.hintsUsed.length ? init.progress.hintsUsed : (saved?.hintsUsed ?? [])}
          hints={dailyHints}
          onChange={onDailyChange}
          onSolved={onDailySolved}
        />
        {result && !showResult && (
          <button type="button" className="btn btn-primary floating-result" onClick={() => setShowResult(true)}>
            Your result
          </button>
        )}
        {result && showResult && (
          <ResultCard
            post={init.post}
            result={result}
            me={init.me}
            clock={init.clock}
            skewMs={skewMs}
            subredditName={init.subredditName}
            countsForStreak={init.countsForStreak}
            onComment={async () => {
              try {
                const res = await api.comment();
                showToast({ text: 'Your result is in the comments.', appearance: 'success' });
                return res.url;
              } catch (e) {
                showToast(e instanceof Error ? e.message : 'Could not comment right now.');
                throw e;
              }
            }}
            onSubscribe={async () => {
              try {
                await api.subscribe();
                showToast({ text: `Subscribed to r/${init.subredditName}.`, appearance: 'success' });
              } catch (e) {
                showToast(e instanceof Error ? e.message : 'Could not subscribe right now.');
                throw e;
              }
            }}
            onLogin={() => showLoginPrompt()}
            onSprings={() => {
              setShowResult(false);
              setScreen({ name: 'springs' });
            }}
            onBuild={() => {
              setShowResult(false);
              setScreen({ name: 'builder' });
            }}
            onClose={() => setShowResult(false)}
          />
        )}
      </>
    );
  } else if (init && screen.name === 'springs') {
    body = <Springs onPlay={(id) => setScreen({ name: 'spring', id })} onBuild={() => setScreen({ name: 'builder' })} />;
  } else if (init && screen.name === 'spring') {
    body = (
      <SpringPlay
        key={screen.id}
        springId={screen.id}
        me={init.me}
        wide={wide}
        onTimer={setSpringTimer}
        onTitle={onSpringTitle}
        onBack={() => setScreen({ name: 'springs' })}
      />
    );
  } else if (init && screen.name === 'builder') {
    body = <Builder loggedIn={init.me.loggedIn} onShared={() => setScreen({ name: 'springs' })} />;
  }

  return (
    <div className="app">
      <SvgDefs />
      {header}
      <main className="app-main">{body}</main>
    </div>
  );
}
