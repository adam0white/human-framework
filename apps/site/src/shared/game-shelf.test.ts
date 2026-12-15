// @vitest-environment happy-dom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it } from 'vitest';
import { GAMES } from '../games.ts';
import { GameList } from './GameList.tsx';

afterEach(() => history.replaceState(null, '', '/'));
function shelf() {
  history.replaceState(null, '', '/');
  const node = document.createElement('div');
  node.innerHTML = renderToStaticMarkup(createElement(GameList, { games: GAMES }));
  return node;
}
it('shows public game descriptions and faculty labels', () => {
  const ordinary = shelf();
  expect(ordinary.querySelectorAll('li')).toHaveLength(GAMES.length);
  expect(ordinary.querySelector('.game-shows')).not.toBeNull();
  expect(ordinary.textContent).not.toMatch(/Owner acceptance pending|Frozen experiment/);
  expect(ordinary.textContent).toContain('four weeks');
  expect(ordinary.textContent).toContain('caretaker');
  expect(ordinary.textContent).toContain('landlord');
  expect(ordinary.textContent).toContain('Izmir');
});

it('shows each audited release source and its current disposition', async () => {
  const { default: releases } = await import('../game-releases.json');
  const ordinary = shelf();
  // Voice and Twice at the Well have not moved to pocketpicnic.party yet; the game lab serves them on this address.
  const notMoved = new Map([
    ['voice', 'https://human.adamwhite.work/voice/'],
    ['well', 'https://human.adamwhite.work/colony/'],
  ]);
  expect(GAMES.filter((game) => !notMoved.has(game.id))).toHaveLength(18);
  for (const game of GAMES) {
    const receipt = releases[game.id as keyof typeof releases];
    const slug = game.id === 'repair' ? 'smallworks' : game.id;
    const href = notMoved.get(game.id) ?? `https://pocketpicnic.party/${slug}/`;
    expect(game.href).toBe(href);
    expect(receipt.release).toBe(
      notMoved.has(game.id) ? 'https://human.adamwhite.work/lab/release.json' : `${href}release.json`,
    );
    expect(receipt.commit).toMatch(/^[a-f0-9]{40}$/);
    const card = ordinary.querySelector(`li[value="${game.rank}"]`);
    if (!card) throw new Error(`Missing card: ${game.id}`);
    expect(card.textContent).toContain(`HF ${receipt.framework}`);
    expect(card.querySelector('a[href*="release.json"]')?.getAttribute('href')).toBe(receipt.release);
    if (receipt.framework.startsWith('3.')) {
      expect('reason' in receipt && typeof receipt.reason === 'string' && receipt.reason.length > 20).toBe(
        true,
      );
    }
    if ('reason' in receipt && typeof receipt.reason === 'string')
      expect(card.textContent).toContain(receipt.reason);
  }
});
