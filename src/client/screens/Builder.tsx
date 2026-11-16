// Build a spring from the same curated lists the daily spring uses. The solver
// says live whether it has no solution, several, or exactly one, and how hard
// it is. Only springs with exactly one solution can be shared.

import { useEffect, useMemo, useState } from 'react';
import { showToast } from '@devvit/web/client';
import { CAST, guestById, type GuestId } from '../../shared/cast';
import { trueWishes } from '../../shared/generator';
import { buildBoard, LAYOUT_PRESETS, POOL_NAME, seatCount, type PoolId, type PoolSpec, type SeatKind } from '../../shared/layout';
import { createRng } from '../../shared/rng';
import { difficultyFor } from '../../shared/scoring';
import { analyze, seatsToPlacement, type Analysis, type Puzzle } from '../../shared/solver';
import { TITLE_ADJECTIVES, TITLE_NOUNS, titleText } from '../../shared/titles';
import {
  allGroups,
  groupKey,
  groupLabel,
  groupMembers,
  wishFitsPuzzle,
  wishKey,
  wishStatus,
  wishText,
  type GroupRef,
  type Wish,
  type WishType,
} from '../../shared/wishes';
import { Capybara } from '../art/Capybara';
import { CheckIcon, CloseIcon, PlusIcon, ShuffleIcon, SteamLevel, WishIcon } from '../art/icons';
import { PoolTub } from '../art/PoolTub';
import { api } from '../lib/api';
import { readJson, storageKeys, writeJson } from '../lib/storage';
import { Board } from '../game/Board';
import { poolBox } from '../game/geometry';
import { useBoard } from '../game/useBoard';
import { useElementSize } from '../lib/hooks';

type Props = { loggedIn: boolean; onShared: () => void };

type Draft = { layout: number; guests: GuestId[]; wishes: Wish[]; adj: number; noun: number };

const MAX_WISHES = 9;

const TYPE_LABEL: Record<WishType, string> = {
  next: 'Next to',
  notNext: 'Not next to',
  across: 'Across from',
  samePool: 'Same pool',
  diffPool: 'Different pools',
  inPool: 'In a pool',
  notInPool: 'Out of a pool',
  seat: 'Seat type',
  alone: 'Pool to themself',
  neighbor: 'Has a neighbor',
  groupNotInPool: 'Group out of a pool',
  groupAlone: 'Group alone',
  groupShare: 'Group shares a pool',
  groupNotNext: 'Moods apart',
  count: 'Exact count',
};

const TYPE_ORDER: WishType[] = [
  'next',
  'notNext',
  'across',
  'samePool',
  'diffPool',
  'inPool',
  'notInPool',
  'seat',
  'alone',
  'neighbor',
  'groupNotInPool',
  'groupShare',
  'groupAlone',
  'groupNotNext',
  'count',
];

function loadDraft(): Draft {
  const raw = readJson(storageKeys.draft);
  const fallback: Draft = { layout: 5, guests: [], wishes: [], adj: 0, noun: 0 };
  if (typeof raw !== 'object' || raw === null) return fallback;
  const layout = 'layout' in raw && typeof raw.layout === 'number' && LAYOUT_PRESETS[raw.layout] ? raw.layout : 5;
  const guests: GuestId[] = [];
  if ('guests' in raw && Array.isArray(raw.guests)) {
    for (const g of raw.guests) {
      const found = CAST.find((c) => c.id === g);
      if (found && !guests.includes(found.id)) guests.push(found.id);
    }
  }
  return { ...fallback, layout, guests };
}

function groupValue(g: GroupRef): string {
  return groupKey(g);
}

function parseGroupValue(value: string): GroupRef | undefined {
  return allGroups().find((g) => groupKey(g) === value);
}

type Composer = {
  type: WishType;
  a: GuestId | '';
  b: GuestId | '';
  pool: PoolId | '';
  kind: SeatKind;
  g: string;
  h: string;
  n: number;
};

function composeWish(c: Composer): Wish | undefined {
  const g = parseGroupValue(c.g);
  const h = parseGroupValue(c.h);
  switch (c.type) {
    case 'next':
    case 'notNext':
    case 'across':
    case 'samePool':
    case 'diffPool':
      return c.a && c.b && c.a !== c.b ? { t: c.type, a: c.a, b: c.b } : undefined;
    case 'inPool':
    case 'notInPool':
      return c.a && c.pool ? { t: c.type, a: c.a, pool: c.pool } : undefined;
    case 'seat':
      return c.a ? { t: 'seat', a: c.a, kind: c.kind } : undefined;
    case 'alone':
    case 'neighbor':
      return c.a ? { t: c.type, a: c.a } : undefined;
    case 'groupNotInPool':
      return g && c.pool ? { t: 'groupNotInPool', g, pool: c.pool } : undefined;
    case 'groupAlone':
    case 'groupShare':
      return g ? { t: c.type, g } : undefined;
    case 'groupNotNext':
      return g && h ? { t: 'groupNotNext', g, h } : undefined;
    case 'count':
      return g && c.pool ? { t: 'count', g, pool: c.pool, n: c.n } : undefined;
  }
}

function LayoutPicture({ layout }: { layout: PoolSpec[] }) {
  const s = 16;
  const starts = layout.map((_, i) => layout.slice(0, i).reduce((sum, p) => sum + p.size, 0));
  return (
    <span className="layout-pic" aria-hidden="true">
      {layout.map((spec, i) => {
        const box = poolBox(spec, i, starts[i] ?? 0, s);
        return (
          <span key={spec.id} className="layout-pool" style={{ width: box.width, height: box.height }}>
            <PoolTub id={spec.id} width={box.width} height={box.height} rim={box.rim} steam={false} />
          </span>
        );
      })}
    </span>
  );
}

function Preview({ puzzle, seats }: { puzzle: Puzzle; seats: number[] | undefined }) {
  const placement = seats ? seatsToPlacement(puzzle, seats) : {};
  const board = useBoard(puzzle, { placement, moves: 0 });
  const [ref, size] = useElementSize<HTMLDivElement>();
  const key = JSON.stringify(placement);
  useEffect(() => {
    board.set(placement, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <div className="builder-preview" ref={ref}>
      {size.width > 0 && (
        <Board
          puzzle={puzzle}
          api={board}
          width={size.width}
          height={220}
          interactive={false}
          minSeat={30}
          maxSeat={46}
          showDeck={false}
        />
      )}
    </div>
  );
}

export function Builder({ loggedIn, onShared }: Props) {
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [step, setStep] = useState(1);
  const [composer, setComposer] = useState<Composer>({ type: 'next', a: '', b: '', pool: '', kind: 'corner', g: '', h: '', n: 1 });
  const [sharing, setSharing] = useState(false);
  const layout = useMemo(() => LAYOUT_PRESETS[draft.layout] ?? LAYOUT_PRESETS[0] ?? [], [draft.layout]);
  const seats = seatCount(layout);
  const maxGuests = Math.min(9, seats);
  const puzzle: Puzzle = useMemo(
    () => ({ layout: layout.slice(), guests: draft.guests, wishes: draft.wishes }),
    [layout, draft.guests, draft.wishes]
  );
  const ready = draft.guests.length >= 5 && draft.guests.length <= maxGuests;
  const analysis: Analysis | null = useMemo(
    () => (ready && draft.wishes.length > 0 ? analyze(puzzle) : null),
    [ready, puzzle, draft.wishes.length]
  );

  useEffect(() => {
    writeJson(storageKeys.draft, { layout: draft.layout, guests: draft.guests });
  }, [draft.layout, draft.guests]);

  const setLayout = (i: number): void => {
    const next = LAYOUT_PRESETS[i];
    if (!next) return;
    const max = Math.min(9, seatCount(next));
    setDraft((d) => ({ ...d, layout: i, guests: d.guests.slice(0, max), wishes: [] }));
  };

  const toggleGuest = (id: GuestId): void => {
    setDraft((d) => {
      if (d.guests.includes(id)) {
        return { ...d, guests: d.guests.filter((g) => g !== id), wishes: d.wishes.filter((w) => wishFitsPuzzle(w, d.guests.filter((g) => g !== id), layout.map((p) => p.id))) };
      }
      if (d.guests.length >= maxGuests) {
        showToast(`These pools seat ${seats}. Pick up to ${maxGuests} guests.`);
        return d;
      }
      return { ...d, guests: [...d.guests, id] };
    });
  };

  const groups = allGroups().filter((g) => groupMembers(g, draft.guests).length > 0);
  const moodGroups = groups.filter((g) => g.kind === 'mood');
  const hasMiddle = buildBoard(layout).kindMask.middle !== 0;
  const composed = composeWish(composer);
  const fits = composed ? wishFitsPuzzle(composed, draft.guests, layout.map((p) => p.id)) : false;
  const duplicate = composed ? draft.wishes.some((w) => wishKey(w) === wishKey(composed)) : false;

  const addWish = (w: Wish): void => {
    if (draft.wishes.length >= MAX_WISHES) {
      showToast('Nine wishes is the most a spring can hold.');
      return;
    }
    setDraft((d) => ({ ...d, wishes: [...d.wishes, w] }));
  };

  const suggest = (): void => {
    const current = analysis ?? analyze({ ...puzzle, wishes: draft.wishes });
    if (current.verdict === 'none' || !current.example) {
      showToast('Remove a wish first: right now nobody can be seated.');
      return;
    }
    const placement = seatsToPlacement(puzzle, current.example);
    const other = current.other ? seatsToPlacement(puzzle, current.other) : undefined;
    const board = buildBoard(layout);
    const rng = createRng(`suggest:${Date.now()}`);
    const fresh = trueWishes(layout, draft.guests, placement, rng).filter(
      (w) =>
        !draft.wishes.some((x) => wishKey(x) === wishKey(w)) &&
        (w.t !== 'groupNotNext' || (w.g.kind === 'mood' && w.h.kind === 'mood'))
    );
    // Prefer a wish that rules out the other seating the solver found.
    const killers = other
      ? fresh.filter((w) => wishStatus(w, { board, guests: draft.guests, placement: other }) !== 'ok')
      : fresh;
    const options = killers.length ? killers : fresh;
    if (!options.length) {
      showToast('No more wishes to suggest.');
      return;
    }
    addWish(rng.pick(options));
  };

  const share = async (): Promise<void> => {
    setSharing(true);
    try {
      await api.submitSpring(puzzle, { adj: draft.adj, noun: draft.noun });
      showToast({ text: `${titleText({ adj: draft.adj, noun: draft.noun })} is open in Community springs!`, appearance: 'success' });
      setDraft((d) => ({ ...d, wishes: [] }));
      setStep(1);
      onShared();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not share the spring.');
    } finally {
      setSharing(false);
    }
  };

  const verdict = (() => {
    if (!ready) return { tone: 'neutral', text: 'Pick 5 to 9 guests first.' };
    if (draft.wishes.length === 0) return { tone: 'neutral', text: 'Add wishes until there is exactly one way to seat everyone.' };
    if (!analysis) return { tone: 'neutral', text: 'Checking...' };
    if (analysis.verdict === 'none') return { tone: 'bad', text: 'No way to seat everyone. Remove or change a wish.' };
    if (analysis.verdict === 'several') return { tone: 'warn', text: 'Several ways to seat them. Add a wish to narrow it down.' };
    if (!analysis.rating?.deducible) {
      return { tone: 'warn', text: 'Exactly one way, but it takes a lucky guess. Add a wish so it can be reasoned out.' };
    }
    return { tone: 'good', text: `Exactly one way! Difficulty: ${difficultyFor(analysis.rating).label}.` };
  })();
  const shareable = verdict.tone === 'good' && loggedIn;

  return (
    <div className="builder screen-scroll">
      <ol className="steps" aria-label="Builder steps">
        {['Pools', 'Guests', 'Wishes', 'Share'].map((label, i) => (
          <li key={label}>
            <button
              type="button"
              className={step === i + 1 ? 'is-current' : ''}
              aria-current={step === i + 1 ? 'step' : undefined}
              disabled={(i >= 2 && !ready) || (i === 3 && verdict.tone !== 'good')}
              onClick={() => setStep(i + 1)}
            >
              <span>{i + 1}</span> {label}
            </button>
          </li>
        ))}
      </ol>

      {step === 1 && (
        <section aria-label="Choose pools">
          <p className="lede">Choose a pool layout. Seats sit along each rim.</p>
          <div className="layout-grid">
            {LAYOUT_PRESETS.map((l, i) => (
              <button
                key={i}
                type="button"
                className={`layout-card${draft.layout === i ? ' is-picked' : ''}`}
                aria-pressed={draft.layout === i}
                aria-label={`${l.map((p) => `${POOL_NAME[p.id]} with ${p.size} seats`).join(', ')}`}
                onClick={() => setLayout(i)}
              >
                <LayoutPicture layout={l} />
                <span>{seatCount(l)} seats</span>
                <span className="layout-detail">{l.map((p) => `${p.id} ${p.size}`).join(' · ')}</span>
              </button>
            ))}
          </div>
          <div className="builder-nav">
            <button type="button" className="btn btn-primary" onClick={() => setStep(2)}>
              Next: guests
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section aria-label="Choose guests">
          <p className="lede">
            Invite 5 to {maxGuests} guests ({draft.guests.length} chosen).
          </p>
          <div className="guest-grid">
            {CAST.map((g) => {
              const picked = draft.guests.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  className={`guest-pick${picked ? ' is-picked' : ''}`}
                  aria-pressed={picked}
                  onClick={() => toggleGuest(g.id)}
                >
                  <Capybara guest={g} />
                  <span>{g.name}</span>
                  {picked && (
                    <span className="picked-mark" aria-hidden="true">
                      <CheckIcon size={14} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="builder-nav">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
              Back
            </button>
            <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => setStep(3)}>
              Next: wishes
            </button>
          </div>
        </section>
      )}

      {step === 3 && ready && (
        <section aria-label="Add wishes">
          <div className={`verdict verdict-${verdict.tone}`} role="status" aria-live="polite">
            {verdict.tone === 'good' && analysis?.rating && <SteamLevel level={difficultyFor(analysis.rating).level} />}
            <span>{verdict.text}</span>
          </div>
          <Preview puzzle={puzzle} seats={analysis?.example} />
          <p className="fine center">{analysis?.example ? 'One way to seat everyone with these wishes.' : 'Guests appear once a seating works.'}</p>

          <ul className="draft-wishes">
            {draft.wishes.map((w, i) => (
              <li key={wishKey(w)}>
                <WishIcon type={w.t} size={18} />
                <span>{wishText(w)}</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remove wish: ${wishText(w)}`}
                  onClick={() => setDraft((d) => ({ ...d, wishes: d.wishes.filter((_, j) => j !== i) }))}
                >
                  <CloseIcon size={16} />
                </button>
              </li>
            ))}
          </ul>

          <div className="composer">
            <label className="field">
              <span>Wish</span>
              <select aria-label="Wish"
                value={composer.type}
                onChange={(e) => {
                  const t = TYPE_ORDER.find((x) => x === e.target.value);
                  if (t) setComposer((c) => ({ ...c, type: t }));
                }}
              >
                {TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </label>
            {['next', 'notNext', 'across', 'samePool', 'diffPool', 'inPool', 'notInPool', 'seat', 'alone', 'neighbor'].includes(composer.type) && (
              <label className="field">
                <span>Guest</span>
                <select aria-label="Guest" value={composer.a} onChange={(e) => setComposer((c) => ({ ...c, a: draft.guests.find((g) => g === e.target.value) ?? '' }))}>
                  <option value="">Choose</option>
                  {draft.guests.map((g) => (
                    <option key={g} value={g}>
                      {guestById(g).name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {['next', 'notNext', 'across', 'samePool', 'diffPool'].includes(composer.type) && (
              <label className="field">
                <span>Other guest</span>
                <select aria-label="Other guest" value={composer.b} onChange={(e) => setComposer((c) => ({ ...c, b: draft.guests.find((g) => g === e.target.value) ?? '' }))}>
                  <option value="">Choose</option>
                  {draft.guests
                    .filter((g) => g !== composer.a)
                    .map((g) => (
                      <option key={g} value={g}>
                        {guestById(g).name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {composer.type === 'seat' && (
              <label className="field">
                <span>Seat</span>
                <select aria-label="Seat"
                  value={composer.kind}
                  onChange={(e) => setComposer((c) => ({ ...c, kind: e.target.value === 'middle' ? 'middle' : 'corner' }))}
                >
                  <option value="corner">corner seat</option>
                  {hasMiddle && <option value="middle">middle seat</option>}
                </select>
              </label>
            )}
            {['groupNotInPool', 'groupAlone', 'groupShare', 'count', 'groupNotNext'].includes(composer.type) && (
              <label className="field">
                <span>{composer.type === 'groupNotNext' ? 'Mood' : 'Group'}</span>
                <select aria-label={composer.type === 'groupNotNext' ? 'Mood' : 'Group'} value={composer.g} onChange={(e) => setComposer((c) => ({ ...c, g: e.target.value }))}>
                  <option value="">Choose</option>
                  {(composer.type === 'groupNotNext' ? moodGroups : groups).map((g) => (
                    <option key={groupValue(g)} value={groupValue(g)}>
                      {groupLabel(g)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {composer.type === 'groupNotNext' && (
              <label className="field">
                <span>Other mood</span>
                <select aria-label="Other mood" value={composer.h} onChange={(e) => setComposer((c) => ({ ...c, h: e.target.value }))}>
                  <option value="">Choose</option>
                  {moodGroups.map((g) => (
                    <option key={groupValue(g)} value={groupValue(g)}>
                      {groupLabel(g)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {['inPool', 'notInPool', 'groupNotInPool', 'count'].includes(composer.type) && (
              <label className="field">
                <span>Pool</span>
                <select aria-label="Pool" value={composer.pool} onChange={(e) => setComposer((c) => ({ ...c, pool: layout.find((p) => p.id === e.target.value)?.id ?? '' }))}>
                  <option value="">Choose</option>
                  {layout.map((p) => (
                    <option key={p.id} value={p.id}>
                      {POOL_NAME[p.id]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {composer.type === 'count' && (
              <label className="field">
                <span>How many</span>
                <select aria-label="How many" value={composer.n} onChange={(e) => setComposer((c) => ({ ...c, n: Number(e.target.value) }))}>
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      exactly {n}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className="composer-preview">{composed && fits ? wishText(composed) : 'Fill in the wish to see it here.'}</p>
            <div className="composer-actions">
              <button
                type="button"
                className="btn btn-primary btn-small"
                disabled={!composed || !fits || duplicate || draft.wishes.length >= MAX_WISHES}
                onClick={() => composed && addWish(composed)}
              >
                <PlusIcon size={18} /> {duplicate ? 'Already added' : 'Add wish'}
              </button>
              <button type="button" className="btn btn-secondary btn-small" onClick={suggest} disabled={draft.wishes.length >= MAX_WISHES}>
                <ShuffleIcon size={18} /> Suggest a wish
              </button>
            </div>
          </div>
          <div className="builder-nav">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(2)}>
              Back
            </button>
            <button type="button" className="btn btn-primary" disabled={verdict.tone !== 'good'} onClick={() => setStep(4)}>
              Next: name and share
            </button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section aria-label="Name and share">
          <p className="lede">Every spring gets a name from the onsen word lists.</p>
          <div className="title-picker">
            <label className="field">
              <span>First word</span>
              <select aria-label="First word" value={draft.adj} onChange={(e) => setDraft((d) => ({ ...d, adj: Number(e.target.value) }))}>
                {TITLE_ADJECTIVES.map((w, i) => (
                  <option key={w} value={i}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Second word</span>
              <select aria-label="Second word" value={draft.noun} onChange={(e) => setDraft((d) => ({ ...d, noun: Number(e.target.value) }))}>
                {TITLE_NOUNS.map((w, i) => (
                  <option key={w} value={i}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-secondary btn-small"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  adj: Math.floor(Math.random() * TITLE_ADJECTIVES.length),
                  noun: Math.floor(Math.random() * TITLE_NOUNS.length),
                }))
              }
            >
              <ShuffleIcon size={18} /> Shuffle
            </button>
          </div>
          <p className="spring-name">{titleText({ adj: draft.adj, noun: draft.noun })}</p>
          <p className="fine center">
            {draft.guests.length} guests · {draft.wishes.length} wishes ·{' '}
            {analysis?.rating ? difficultyFor(analysis.rating).label : ''}
          </p>
          <div className="builder-nav">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(3)}>
              Back
            </button>
            <button type="button" className="btn btn-primary" disabled={!shareable || sharing} onClick={() => void share()}>
              {sharing ? 'Sharing...' : loggedIn ? 'Share to Community springs' : 'Log in to share'}
            </button>
          </div>
          <p className="fine center">Shared springs show your username as the builder.</p>
        </section>
      )}
    </div>
  );
}

