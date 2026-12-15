import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchAdminAutosaveLoadCounts, fetchAdminSeason2Drafts } from '../../shared/api/users';

export default function AutosaveLoadsPanel() {
  const [draftId, setDraftId] = useState('');
  const drafts = useQuery({ queryKey: ['admin-season2-drafts'], queryFn: fetchAdminSeason2Drafts });
  const counts = useQuery({
    queryKey: ['admin-autosave-load-counts', draftId],
    queryFn: () => fetchAdminAutosaveLoadCounts(draftId),
    enabled: Boolean(draftId),
  });

  return (
    <div className="admin-tab-content">
      <h2>Load Autosave Presses</h2>
      <p>Counts button presses recorded since tracking began, including when the player closed the menu without loading a save.</p>
      <div className="admin-controls-row">
        <label>
          Race
          <select value={draftId} onChange={(event) => setDraftId(event.target.value)} disabled={!drafts.data?.length}>
            <option value="">{drafts.isPending ? 'Loading races…' : 'Select a race'}</option>
            {drafts.data?.map((draft) => (
              <option key={draft.draft_id} value={draft.draft_id}>
                {draft.draft_name} ({draft.draft_id.slice(0, 8)})
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="button" onClick={() => void counts.refetch()} disabled={!draftId || counts.isFetching}>
          Refresh Counts
        </button>
      </div>
      {drafts.isError && <div className="admin-message admin-error" role="alert">Could not load races.</div>}
      {draftId && counts.isPending && <div className="admin-message" role="status">Loading counts…</div>}
      {counts.isError && <div className="admin-message admin-error" role="alert">Could not load autosave counts.</div>}
      {counts.isSuccess && (counts.data.length > 0 ? (
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr><th>Player</th><th>Team ID</th><th>Load Autosave Presses</th></tr>
            </thead>
            <tbody>
              {counts.data.map((team) => (
                <tr key={team.team_id}>
                  <td>{team.player_name}</td><td>{team.team_id}</td><td>{team.autosave_load_click_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="admin-message">No players found for this race.</div>)}
    </div>
  );
}
