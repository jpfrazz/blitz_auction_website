import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  achievementCatalogQueryKey,
  fetchAchievementCounts,
  fetchAchievementPlayers,
} from '../../../shared/api/achievements';
import { getAvatarUrl, onAvatarError } from '../../../shared/utils/user';
import { ACHIEVEMENT_DEFINITIONS } from '../achievements';
import { AchievementBadgeContents } from './AchievementsPanel';
import './PlayerSearchStatsTab.scss';
import './AchievementCatalogTab.scss';

const CATALOG_STALE_TIME = 60_000;

function AchievementPlayers({ achievementId }: { achievementId: string }) {
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: [...achievementCatalogQueryKey, achievementId, page],
    queryFn: ({ signal }) => fetchAchievementPlayers(achievementId, page, signal),
    staleTime: CATALOG_STALE_TIME,
  });

  if (query.isPending) return <p role="status">Loading players…</p>;
  if (query.isError) {
    return (
      <p role="alert">
        Could not load players.{' '}
        <button type="button" className="hof-page-button" onClick={() => query.refetch()}>Retry</button>
      </p>
    );
  }

  const { players, has_more: hasMore } = query.data;
  return (
    <>
      {(page > 0 || hasMore) && (
        <nav className="racer-pagination" aria-label="Achievement player pages">
          <button
            type="button"
            className="hof-page-button"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            ‹ Previous
          </button>
          <span>Page {page + 1}</span>
          <button
            type="button"
            className="hof-page-button"
            disabled={!hasMore}
            onClick={() => setPage(page + 1)}
          >
            Next ›
          </button>
        </nav>
      )}
      {players.length === 0 ? <p>No registered players on this page.</p> : (
        <ul className="achievement-catalog-players">
          {players.map(({ user_id: userId, display_name: name }) => (
            <li key={userId}>
              <Link
                className="suggestion-item"
                to={`/Stats/PlayerProfiles/${encodeURIComponent(name)}?userId=${encodeURIComponent(userId)}`}
              >
                <img src={getAvatarUrl(userId)} alt="" loading="lazy" onError={onAvatarError} />
                <span className="suggestion-player-name">{name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function AchievementCatalogTab() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: achievementCatalogQueryKey,
    queryFn: ({ signal }) => fetchAchievementCounts(signal),
    staleTime: CATALOG_STALE_TIME,
  });

  if (query.isPending) return <section className="stats-panel" role="status">Loading achievements…</section>;
  if (query.isError) {
    return (
      <section className="stats-panel" role="alert">
        Could not load achievements.{' '}
        <button type="button" className="hof-page-button" onClick={() => query.refetch()}>Retry</button>
      </section>
    );
  }

  const counts = new Map(query.data.map((row) => [row.achievement_id, row.player_count]));
  const achievements = ACHIEVEMENT_DEFINITIONS
    .map((definition) => ({ definition, count: counts.get(definition.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.definition.name.localeCompare(b.definition.name));

  return (
    <section className="stats-panel player-search-stats-tab achievement-catalog" aria-label="Achievement catalog">
      <ul className="achievement-catalog-list">
        {achievements.map(({ definition, count }) => {
          const expanded = expandedId === definition.id;
          const panelId = `achievement-players-${definition.id}`;
          return (
            <li key={definition.id}>
              <button
                type="button"
                className={`achievement-catalog-row${count === 0 ? ' achievement-catalog-unearned' : ''}`}
                aria-expanded={expanded}
                aria-controls={expanded ? panelId : undefined}
                onClick={() => setExpandedId(expanded ? null : definition.id)}
              >
                <span className="player-achievement-badge is-expanded">
                  <AchievementBadgeContents achievement={definition} showName showDescription />
                </span>
                <span className="achievement-catalog-count">
                  <strong>{count.toLocaleString()}</strong>
                  <span>{count === 1 ? 'player' : 'players'}</span>
                </span>
                <span className={`player-achievement-toggle${expanded ? ' is-minus' : ''}`} aria-hidden="true" />
              </button>
              {expanded && (
                <div className="achievement-catalog-drop" id={panelId}>
                  {count === 0 ? <p>No earners yet...</p> : (
                    <AchievementPlayers key={definition.id} achievementId={definition.id} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
