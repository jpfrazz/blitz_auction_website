import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatsPagePlayer, StatsPageResponse } from '../../../types';
import { getAvatarUrl, onAvatarError } from '../../../shared/utils/user';
import {
  buildRacerDirectory,
  countGamesByPlayerId,
  countHallOfFamesByPlayerId,
  DEFAULT_RACER_SORT,
  RACER_SORT_OPTIONS,
  sortRacerDirectory,
  type RacerSortKey,
} from '../racerDirectory';
import '../Stats.scss';
import './PlayerSearchStatsTab.scss';

interface PlayerSearchStatsTabProps {
  stats: StatsPageResponse | null;
  loading?: boolean;
  error?: string | null;
}

const RACERS_PER_PAGE = 50;

/**
 * Directory view for /Stats/PlayerProfiles. It only searches and lists racers;
 * selecting one navigates to the dedicated profile route, which owns the
 * match-history request and all profile-only UI.
 */
const PlayerSearchStatsTab: React.FC<PlayerSearchStatsTabProps> = ({
  stats,
  loading = false,
  error = null,
}) => {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [isAutocompleteOpen, setIsAutocompleteOpen] = useState(false);
  const [racerPage, setRacerPage] = useState(0);
  const [racerSort, setRacerSort] = useState<RacerSortKey>(DEFAULT_RACER_SORT);

  const filteredPlayers = useMemo(() => {
    if (!searchInput.trim() || !stats?.players) {
      return [];
    }
    const query = searchInput.toLowerCase();
    return stats.players
      .filter((player) => !player.is_guest)
      .filter((player) =>
        player.user_name.toLowerCase().includes(query) ||
        (player.global_name ?? '').toLowerCase().includes(query)
      )
      .slice(0, 10);
  }, [searchInput, stats?.players]);

  const junkDraftIds = useMemo(() => {
    const soldCount = new Map<string, number>();
    (stats?.auctions ?? []).forEach((a) => {
      if (a.winning_bid === null) return;
      soldCount.set(a.draft_id, (soldCount.get(a.draft_id) || 0) + 1);
    });
    const junk = new Set<string>();
    soldCount.forEach((count, draftId) => {
      if (count < 16 || count > 150) junk.add(draftId);
    });
    return junk;
  }, [stats?.auctions]);

  const playerGamesMap = useMemo(() => {
    if (!stats) return new Map<string, number>();
    const teams = (stats.teams ?? []).filter((team) => !junkDraftIds.has(team.draft_id));
    return countGamesByPlayerId(teams, stats.players ?? []);
  }, [stats, junkDraftIds]);

  const hallOfFamesMap = useMemo(
    () => countHallOfFamesByPlayerId(stats?.winning_races, stats?.players ?? []),
    [stats?.winning_races, stats?.players],
  );

  const racerDirectory = useMemo(
    () => buildRacerDirectory(stats?.players, playerGamesMap, hallOfFamesMap),
    [stats?.players, playerGamesMap, hallOfFamesMap],
  );

  const topPlayers = useMemo(
    () => sortRacerDirectory(racerDirectory, racerSort),
    [racerDirectory, racerSort],
  );

  const handleSelectSort = (sortBy: RacerSortKey) => {
    setRacerSort(sortBy);
    setRacerPage(0);
  };

  const racerPageCount = Math.max(1, Math.ceil(topPlayers.length / RACERS_PER_PAGE));
  const currentRacerPage = Math.min(racerPage, racerPageCount - 1);
  const pagedRacers = topPlayers.slice(
    currentRacerPage * RACERS_PER_PAGE,
    (currentRacerPage + 1) * RACERS_PER_PAGE,
  );

  useEffect(() => {
    if (racerPage !== currentRacerPage) setRacerPage(currentRacerPage);
  }, [racerPage, currentRacerPage]);

  const handleSelectPlayer = (player: StatsPagePlayer) => {
    setIsAutocompleteOpen(false);
    const displayName = player.global_name || player.user_name;
    // Keep the id in the URL so the profile page never has to guess by name.
    navigate(`/Stats/PlayerProfiles/${encodeURIComponent(displayName)}?userId=${encodeURIComponent(player.user_id)}`);
  };

  const handleSubmitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedInput = searchInput.trim().toLowerCase();
    const selectedMatch = filteredPlayers.find(
      (player) => player.user_name.trim().toLowerCase() === normalizedInput,
    ) ?? filteredPlayers[0];

    if (!selectedMatch) {
      setIsAutocompleteOpen(false);
      return;
    }
    handleSelectPlayer(selectedMatch);
  };

  if (loading) {
    return <section className="player-search-stats-tab stats-content-grid">Loading stats...</section>;
  }

  if (error) {
    return (
      <section className="player-search-stats-tab stats-content-grid">
        <div className="match-history-error">{error}</div>
      </section>
    );
  }

  return (
    <section className="player-search-stats-tab stats-content-grid">
      <article className="stats-panel player-search-panel">
        <h2>Player Match History</h2>
        <div className="player-search-wrapper player-search-wrapper--directory">
          <div className="player-search-controls">
            <form className="player-search-form" onSubmit={handleSubmitSearch}>
              <div className="player-search-input-wrapper">
                <input
                  type="text"
                  className="player-search-input"
                  placeholder="Search player name..."
                  value={searchInput}
                  onChange={(event) => {
                    setSearchInput(event.target.value);
                    setIsAutocompleteOpen(true);
                  }}
                  onFocus={() => setIsAutocompleteOpen(true)}
                />
                {isAutocompleteOpen && filteredPlayers.length > 0 && (
                  <div className="search-autocomplete">
                    {filteredPlayers.map((player) => (
                      <div
                        key={player.user_id}
                        className="autocomplete-item"
                        onClick={() => handleSelectPlayer(player)}
                      >
                        {player.global_name || player.user_name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          </div>

          {topPlayers.length > 0 && (
            <div className="player-search-suggestions">
              <div className="player-search-suggestions-header">
                <div className="racer-directory-heading">
                  <div className="racer-sort" role="group" aria-label="Sort Blitz Racers">
                    <span className="racer-sort-label">Sort by</span>
                    {RACER_SORT_OPTIONS.map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        className={`racer-sort-button${racerSort === option.key ? ' active' : ''}`}
                        aria-pressed={racerSort === option.key}
                        onClick={() => handleSelectSort(option.key)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="racer-pagination" aria-label="Blitz Racer pages">
                  <button
                    type="button"
                    className="hof-page-button"
                    onClick={() => setRacerPage(currentRacerPage - 1)}
                    disabled={currentRacerPage === 0}
                  >
                    ‹ Previous
                  </button>
                  <span className="hof-page-status">
                    Page {currentRacerPage + 1} of {racerPageCount} ·{' '}
                    {currentRacerPage * RACERS_PER_PAGE + 1}–
                    {Math.min((currentRacerPage + 1) * RACERS_PER_PAGE, topPlayers.length)} of{' '}
                    {topPlayers.length}
                  </span>
                  <button
                    type="button"
                    className="hof-page-button"
                    onClick={() => setRacerPage(currentRacerPage + 1)}
                    disabled={currentRacerPage >= racerPageCount - 1}
                  >
                    Next ›
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '10px' }}>
                {pagedRacers.map((player) => (
                  <button
                    key={player.player.user_id}
                    type="button"
                    className="suggestion-item"
                    onClick={() => handleSelectPlayer(player.player)}
                  >
                    <img
                      src={getAvatarUrl(player.player.user_id)}
                      alt=""
                      style={{ width: '32px', height: '32px', borderRadius: '50%' }}
                      onError={onAvatarError}
                    />
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span className="suggestion-player-name" style={{ fontWeight: 'bold' }}>{player.player.global_name || player.player.user_name}</span>
                      <span style={{ fontSize: '0.95rem', opacity: 0.7 }}>
                        {racerSort === 'hof'
                          ? `${player.hallOfFames} Hall of Fames`
                          : racerSort === 'achievements'
                            ? `${player.achievements} achievements`
                            : `${player.gamesPlayed} ${player.gamesPlayed === 1 ? 'race' : 'races'}`}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </article>
    </section>
  );
};

export default PlayerSearchStatsTab;
