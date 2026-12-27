import { gameNavigation } from '@adam0white/lab-client';
import { telemetryNotice } from '@adam0white/lab-kit';
import { useEffect, useRef } from 'react';
import { type Game, isExternal } from '../games.ts';
import { GameVersion } from './GameVersion.tsx';
import { sketchFor } from './sketches.tsx';

/** The notebook cards for a list of games (home.css). Numbers follow the list shown, so an archived game leaves no gap. */
export function GameList({ games }: { games: Game[] }) {
  const notice = useRef<HTMLDivElement>(null);
  const noticeNode = useRef<HTMLElement | null | undefined>(undefined);
  useEffect(() => {
    if (noticeNode.current === undefined) noticeNode.current = telemetryNotice();
    const node = noticeNode.current;
    if (node) {
      node.style.fontFamily = 'inherit';
      notice.current?.append(node);
    }
    return () => node?.remove();
  }, []);
  return (
    <>
      {/* biome-ignore lint/a11y/noRedundantRoles: Safari removes list semantics when list-style is none. */}
      <ol className="games" role="list">
        {games.map((g, i) => (
          <li key={g.id} value={i + 1}>
            <a
              className="game"
              href={g.href}
              onClick={(event) => {
                event.currentTarget.href = gameNavigation(g.href);
              }}
            >
              <span className="game-art">{sketchFor(g.id)}</span>
              <span className="game-text">
                <span className="game-name">
                  <span className="game-rank" aria-hidden="true">
                    {i + 1}.
                  </span>{' '}
                  {g.name}
                  {isExternal(g) && (
                    <span className="game-away" title="Opens another site">
                      {' '}
                      (another site)
                    </span>
                  )}
                </span>
                <span className="game-line">{g.line}</span>
                {g.publicNote && <span className="game-line">{g.publicNote}</span>}
                <span className="game-shows">{g.faculties.join(' · ')}</span>
              </span>
            </a>
            <details className="about">
              <summary>About {g.name}</summary>
              {g.tryThis && <p>{g.tryThis}</p>}
              <GameVersion id={g.id as Parameters<typeof GameVersion>[0]['id']} />
            </details>
          </li>
        ))}
      </ol>
      <footer ref={notice} />
    </>
  );
}
