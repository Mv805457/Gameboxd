// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GameCard } from './components';
import type { Game } from './types';

describe('GameCard', () => {
  it('links to the game and labels the external rating', () => {
    const game: Game = {
      externalId: 42,
      name: 'Synthetic fixture',
      slug: null,
      coverUrl: null,
      released: '2020-01-01',
      externalRating: 4.2,
      description: null,
      website: null,
      genres: [{ id: 1, name: 'Adventure', slug: 'adventure' }],
      platforms: [],
      developers: [],
      publishers: [],
    };
    render(
      <MemoryRouter>
        <GameCard game={game} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link').getAttribute('href')).toBe('/games/42');
    expect(screen.getByText('Synthetic fixture')).not.toBeNull();
    expect(screen.getByLabelText('RAWG rating 4.2 out of 5')).not.toBeNull();
  });
});
