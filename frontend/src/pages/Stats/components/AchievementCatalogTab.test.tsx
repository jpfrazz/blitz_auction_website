import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fetchAchievementCounts, fetchAchievementPlayers } from '../../../shared/api/achievements';
import { ACHIEVEMENT_DEFINITIONS } from '../achievements';
import AchievementCatalogTab from './AchievementCatalogTab';

jest.mock('../../../shared/api/achievements', () => ({
  achievementCatalogQueryKey: ['achievement-catalog'],
  fetchAchievementCounts: jest.fn(),
  fetchAchievementPlayers: jest.fn(),
}));

jest.mock('react-router-dom', () => ({
  Link: ({ to, className, children }: { to: string; className: string; children: ReactNode }) => (
    <a href={to} className={className}>{children}</a>
  ),
}), { virtual: true });

const fetchCounts = fetchAchievementCounts as jest.MockedFunction<typeof fetchAchievementCounts>;
const fetchPlayers = fetchAchievementPlayers as jest.MockedFunction<typeof fetchAchievementPlayers>;

function renderCatalog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AchievementCatalogTab />
    </QueryClientProvider>,
  );
}

it('shows the full catalog sorted by owner count and lazily pages through profile links', async () => {
  fetchCounts.mockResolvedValue([
    { achievement_id: 'true-love', player_count: 1 },
    { achievement_id: 'winner', player_count: 543 },
  ]);
  fetchPlayers.mockReset()
    .mockResolvedValueOnce({ players: [{ user_id: 'player-1', display_name: 'Demo One' }], has_more: true })
    .mockResolvedValueOnce({ players: [{ user_id: 'player-2', display_name: 'Demo Two' }], has_more: false });

  const { container } = renderCatalog();
  const list = await screen.findByRole('list');
  const rows = within(list).getAllByRole('button');
  expect(rows).toHaveLength(ACHIEVEMENT_DEFINITIONS.length);
  expect(rows[0].textContent).toContain('543');
  expect(rows[1].textContent).toContain('True Love');
  expect(rows[1].textContent).toContain('Play 10 races with another specific player');
  expect(container.querySelectorAll('.achievement-catalog-unearned')).toHaveLength(rows.length - 2);
  expect(fetchPlayers).not.toHaveBeenCalled();

  fireEvent.click(rows[0]);
  const firstPlayer = await screen.findByRole('link', { name: 'Demo One' });
  expect(firstPlayer.getAttribute('href')).toBe('/Stats/PlayerProfiles/Demo%20One?userId=player-1');
  expect(fetchPlayers).toHaveBeenCalledWith('winner', 0, expect.anything());
  fireEvent.click(screen.getByRole('button', { name: 'Next ›' }));
  expect(await screen.findByRole('link', { name: 'Demo Two' })).toBeTruthy();
  expect(fetchPlayers).toHaveBeenCalledWith('winner', 1, expect.anything());

  fireEvent.click(rows[2]);
  expect(screen.getByText('No recorded earners yet.')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Demo Two' })).toBeNull();
  expect(fetchPlayers).toHaveBeenCalledTimes(2);
});
