// Community springs: built by players, played by everyone, rated with steam puffs.

import { useEffect, useState } from 'react';
import type { SpringSort, SpringSummary } from '../../shared/api';
import { shortDate } from '../../shared/dates';
import { BuildIcon, CheckIcon, PuffIcon, SteamLevel } from '../art/icons';
import { api } from '../lib/api';

type Props = {
  onPlay: (id: string) => void;
  onBuild: () => void;
};

export function Springs({ onPlay, onBuild }: Props) {
  const [sort, setSort] = useState<SpringSort>('top');
  const [loaded, setLoaded] = useState<{ sort: SpringSort; springs: SpringSummary[] } | null>(null);
  const [failed, setFailed] = useState<{ sort: SpringSort; message: string } | null>(null);

  useEffect(() => {
    let live = true;
    api
      .springs(sort)
      .then((res) => {
        if (live) setLoaded({ sort, springs: res.springs });
      })
      .catch((e: unknown) => {
        if (live) setFailed({ sort, message: e instanceof Error ? e.message : 'Could not load springs.' });
      });
    return () => {
      live = false;
    };
  }, [sort]);

  const springs = loaded && loaded.sort === sort ? loaded.springs : null;
  const error = failed && failed.sort === sort ? failed.message : null;

  return (
    <div className="springs screen-scroll">
      <div className="springs-head">
        <p className="lede">
          Springs built by players. Solve one, then give it a steam puff. Every Sunday the most-puffed spring becomes the
          daily spring, with credit to its builder.
        </p>
        <div className="springs-tools">
          <div className="segmented" role="radiogroup" aria-label="Sort springs">
            {(['top', 'new'] satisfies SpringSort[]).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={sort === s} onClick={() => setSort(s)}>
                {s === 'top' ? 'Most puffed' : 'Newest'}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary btn-small" onClick={onBuild}>
            <BuildIcon size={18} /> Build a spring
          </button>
        </div>
      </div>

      {error && <p className="empty">{error}</p>}
      {!error && springs === null && <p className="empty">Warming up the springs...</p>}
      {springs !== null && springs.length === 0 && (
        <div className="empty">
          <p>No community springs yet.</p>
          <button type="button" className="btn btn-secondary" onClick={onBuild}>
            Build the first one
          </button>
        </div>
      )}
      {springs !== null && springs.length > 0 && (
        <ul className="spring-list">
          {springs.map((s) => (
            <li key={s.id}>
              <button type="button" className="spring-card" onClick={() => onPlay(s.id)}>
                <span className="spring-title">{s.title}</span>
                <span className="spring-meta">
                  by u/{s.author} · {s.guests} guests · {s.wishes} wishes
                </span>
                <span className="spring-stats">
                  <span className="pill">
                    <SteamLevel level={s.difficulty.level} /> {s.difficulty.label}
                  </span>
                  <span className="pill" aria-label={`${s.puffs} steam puffs`}>
                    <PuffIcon size={16} /> {s.puffs}
                  </span>
                  {s.solvedByMe && (
                    <span className="pill pill-ok">
                      <CheckIcon size={14} /> Soaked
                    </span>
                  )}
                  {s.featuredOn && <span className="pill pill-gold">Sunday spring {shortDate(s.featuredOn)}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
