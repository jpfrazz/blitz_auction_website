import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../../shared/components/Header';
import { connectDraftWebSocket } from '../../shared/api/draftWebSocket';
import {
  fetchDraftById,
  fetchCurrentUser,
  joinDraft,
  startDraft,
  pauseDraft,
  unpauseDraft,
  readyUpDraft,
  becomeDraftSpectator,
  oneVOnePick,
  oneVOneBan,
  claimEeveelution,
  unclaimEeveelution,
  updatePendingDraftSettings,
  oneVOneToggleTimer,
  rpsPick,
  rpsChooseFirstPick,
} from '../../shared/api/draftData';
import { Draft, Pokemon, Team, OneVOnePoolSlot, OneVOneState, ChatMessage, RpsChoice } from '../../types';
import { fetchPokemonList } from '../../shared/api/pokemon';
import PlayerRow from '../Auction/components/PlayerRow';
import AuctionChatBox from '../Auction/components/AuctionChatBox';
import EeveelutionClaimModal from '../Auction/components/EeveelutionClaimModal';
import CurrentPokemonPanel from '../Auction/components/CurrentPokemonPanel';
import AllPokemonTab from '../Auction/components/PokemonTablePanel/AllPokemonTab';
import TeamPlannerTab from '../Auction/components/PokemonTablePanel/TeamPlannerTab';
import TierListTab from '../Auction/components/PokemonTablePanel/TierListTab';
import PlayerSearchTab from '../Auction/components/PokemonTablePanel/PlayerSearchTab';
import OneVOnePool, { slotKey } from './components/OneVOnePool';
import OneVOneInfoPanel from './components/OneVOneInfoPanel';
import PickOrderTab from './components/PickOrderTab';
import RockPaperScissorsPanel, { RpsOutcomeControls } from './components/RockPaperScissorsPanel';
import '../Auction/AuctionPage.scss';
import './Draft1v1Page.scss';

function useDraftId() {
  const location = useLocation();
  return location.search.replace(/^\?/, '');
}

function memberIds(t: Team): (string | null | undefined)[] {
  return [t.user_id, t.guest_id];
}

function teamMatchesId(t: Team, id: string | null): boolean {
  return !!id && memberIds(t).includes(id);
}

const TAB_ALL = 'all';
const TAB_TEAM = 'team';
const TAB_HISTORY = 'history';
const TAB_STATS = 'stats';
const TAB_PLAYER = 'player-search';
const TAB_PICK_ORDER = 'pick-order';
const TAB_HOVER = 'hover';

const Draft1v1Page: React.FC = () => {
  const draftId = useDraftId();
  const navigate = useNavigate();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [allPokemon, setAllPokemon] = useState<Pokemon[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showGuestConfirmModal, setShowGuestConfirmModal] = useState(false);
  const [joinPassword, setJoinPassword] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joiningDraft, setJoiningDraft] = useState(false);
  const [startingDraft, setStartingDraft] = useState(false);
  const [rpsBusy, setRpsBusy] = useState(false);
  const [rpsOutcomeVisible, setRpsOutcomeVisible] = useState(false);
  const [readyingUp, setReadyingUp] = useState(false);
  const [becomingSpectator, setBecomingSpectator] = useState(false);
  const [pausingDraft, setPausingDraft] = useState(false);
  const [showKickPlayerModal, setShowKickPlayerModal] = useState(false);
  const [selectedTeamIdsToRemove, setSelectedTeamIdsToRemove] = useState<string[]>([]);
  const [draftSettingsError, setDraftSettingsError] = useState<string | null>(null);
  const [showEeveelutionModal, setShowEeveelutionModal] = useState(false);
  const [showEeveePopUp, setShowEeveePopUp] = useState(false);
  const eeveePopUpShownRef = useRef(false);
  const [tab, setTab] = useState<string>(TAB_HOVER);
  const [minimizedPokemon, setMinimizedPokemon] = useState<Set<string>>(new Set());
  const [wsConnected, setWsConnected] = useState(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [hasRefereeRole, setHasRefereeRole] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<OneVOnePoolSlot | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<OneVOnePoolSlot | null>(null);
  // Right-click marks are a local-only visual aid, never sent to the server or the opponent.
  const [markedSlots, setMarkedSlots] = useState<Set<string>>(() => new Set());
  const [poolCollapsed, setPoolCollapsed] = useState(false);
  const [poolTileSize, setPoolTileSize] = useState(() => {
    const stored = Number(localStorage.getItem('eb-1v1-tile-size'));
    return stored >= 48 && stored <= 160 ? stored : 80;
  });
  const [eggRevealId, setEggRevealId] = useState<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const handleToggleEggView = useCallback((id: number | null) => {
    setEggRevealId(id);
  }, []);

  const handleRpsOutcomeChange = useCallback((visible: boolean) => {
    setRpsOutcomeVisible(visible);
  }, []);

  // A tie starts a fresh round; a new draft must never inherit an old outcome.
  useEffect(() => {
    setRpsOutcomeVisible(false);
  }, [draft?.draft_id, draft?.rps?.round]);

  useEffect(() => {
    if (!draftId) return;
    setLoading(true);
    fetchCurrentUser()
      .then((user) => {
        setCurrentUserId(user.user_id);
        setIsGuest(user.is_guest);
        setIsLoggedIn(!!user.user_id);
        setHasRefereeRole(
          (user.roles ?? []).some((r) => r.role_name === 'Referee' || r.role_name === 'Admin') ||
          user.username === 'franklynathan' || user.username === 'jage04' || user.username === 'Jason' || user.username === 'mfrazz'
        );
        return Promise.all([fetchDraftById(draftId), fetchPokemonList()] as [Promise<Draft>, Promise<Pokemon[]>]).then(([draftData, allPkmn]) => ({ user, draftData, allPkmn }));
      })
      .then(({ user, draftData, allPkmn }) => {
        if (draftData.draft_type === 'booster') {
          navigate(`/BoosterDraft?${draftId}`, { replace: true });
          return;
        }
        if (draftData.draft_type !== '1v1') {
          navigate(`/Auction?${draftId}`, { replace: true });
          return;
        }
        setDraft(draftData);
        setAllPokemon(allPkmn);
        const alreadyOnTeam = draftData.teams.some((t) => teamMatchesId(t, user.user_id));
        if (draftData.draft_state === 'PENDING' && !alreadyOnTeam) {
          setShowJoinModal(true);
        }
      })
      .catch((e) => setError(e.response?.data || e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);

  useEffect(() => {
    if (!draftId) return;
    const ws = connectDraftWebSocket(
      draftId,
      (updated) => setDraft(updated),
      () => {},
      setWsConnected,
      (newChat) =>
        setChatMessages((prev) => {
          if (prev.some((m) => m.chat_id === newChat.chat_id)) {
            return prev;
          }
          return [...prev, newChat];
        })
    );
    wsRef.current = ws;
    return () => ws.close();
  }, [draftId]);

  useEffect(() => {
    document.body.classList.add('auction-page-active');
    return () => document.body.classList.remove('auction-page-active');
  }, []);

  const oneVOne = draft?.one_v_one;
  const isPaused = !!oneVOne?.paused_time_remaining;

  const isHost = !!draft && currentUserId === draft.host;

  const currentUserTeam = draft?.teams.find((t) => teamMatchesId(t, currentUserId));

  // Show the Eeveelution ban popup once the phase flips to true.
  // Only players in the race see it; spectators never do.
  useEffect(() => {
    if (currentUserTeam && oneVOne?.eeveelution_phase && !eeveePopUpShownRef.current) {
      eeveePopUpShownRef.current = true;
      setShowEeveePopUp(true);
    }
  }, [oneVOne?.eeveelution_phase, currentUserTeam]);

  // Clear any selected pokemon when the turn or phase changes.
  useEffect(() => {
    setSelectedSlot(null);
  }, [oneVOne?.current_player, oneVOne?.current_action, oneVOne?.eeveelution_phase]);

  // A mark only lasts until that pokemon is picked or banned by either player.
  useEffect(() => {
    if (!oneVOne || markedSlots.size === 0) return;
    const resolved = new Set(
      [...oneVOne.pool, ...oneVOne.eeveelutions]
        .filter((slot) => slot.status !== 'Available')
        .map(slotKey)
    );
    setMarkedSlots((previous) => {
      const remaining = Array.from(previous).filter((key) => !resolved.has(key));
      return remaining.length === previous.size ? previous : new Set(remaining);
    });
  }, [oneVOne, markedSlots.size]);

  const requiredTeams = 2;
  const joinedTeams = draft?.teams.length ?? 0;
  const readyTeams = draft?.teams.filter((t) => t.ready === true).length ?? 0;
  const allTeamsReady = joinedTeams >= requiredTeams && readyTeams >= requiredTeams;

  const orderedTeams = useMemo<Team[]>(() => {
    if (!draft) return [];
    if (!oneVOne) return draft.teams;
    const p1 = draft.teams.find((t) => teamMatchesId(t, oneVOne.player1));
    const p2 = draft.teams.find((t) => teamMatchesId(t, oneVOne.player2));
    return [p1, p2].filter((t): t is Team => !!t);
  }, [draft, oneVOne]);

  const currentPlayerIsMe = useMemo(() => {
    if (!oneVOne?.current_player || !currentUserTeam) return false;
    if (oneVOne.current_player === 'P1') return teamMatchesId(currentUserTeam, oneVOne.player1);
    if (oneVOne.current_player === 'P2') return teamMatchesId(currentUserTeam, oneVOne.player2);
    return false;
  }, [oneVOne, currentUserTeam]);

  const currentPlayerLabel = useMemo(() => {
    if (!oneVOne?.current_player) return null;
    const team = oneVOne.current_player === 'P1' ? orderedTeams[0] : orderedTeams[1];
    return team?.global_name || team?.username || oneVOne.current_player;
  }, [oneVOne, orderedTeams]);

  const highlightTeamId = useMemo(() => {
    if (!oneVOne?.current_player) return null;
    const team = oneVOne.current_player === 'P1' ? orderedTeams[0] : orderedTeams[1];
    return team?.user_id ?? team?.guest_id ?? null;
  }, [oneVOne, orderedTeams]);

  const poolPokemon = useMemo<Pokemon[]>(() => {
    return oneVOne?.pool.map((slot) => slot.pokemon) ?? [];
  }, [oneVOne]);

  const displayDraft = useMemo(() => {
    if (!draft) return null;
    if (!eggRevealId) return draft;

    const transformPkmn = (p: Pokemon) => {
      if (p.name.trim().toLowerCase() !== 'egg' && !p.name.startsWith('Egg (')) return p;
      const lookupSource = allPokemon.length > 0 ? allPokemon : poolPokemon;
      const target = lookupSource.find(tp => String(tp.pokedex_id ?? tp.id).trim() === String(eggRevealId).trim());
      if (!target) return p;
      return {
        ...p,
        ...target,
        name: `Egg (${target.name})`,
        isRevealedEgg: true
      };
    };

    return {
      ...draft,
      teams: draft.teams.map(t => ({
        ...t,
        auctions_won: (t.auctions_won ?? []).map(transformPkmn),
        pokemon: (t.pokemon ?? []).map(transformPkmn)
      }))
    };
  }, [draft, allPokemon, poolPokemon, eggRevealId]);

  const slotLabels = useMemo<Map<string, string>>(() => {
    const map = new Map<string, string>();
    if (!oneVOne) return map;
    let pick = 0;
    let ban = 0;
    for (const h of oneVOne.history) {
      const key = slotKey(h);
      if (h.action === 'Leftover') {
        continue;
      }
      if (h.action === 'Pick') {
        pick += 1;
        map.set(key, `P${pick}`);
      } else {
        ban += 1;
        map.set(key, `B${ban}`);
      }
    }
    if (oneVOne.eeveelution_phase) {
      for (const slot of oneVOne.eeveelutions) {
        if (typeof slot.status === 'object' && slot.status !== null && 'Banned' in slot.status) {
          ban += 1;
          map.set(slotKey(slot), `B${ban}`);
        }
      }
    }
    return map;
  }, [oneVOne]);

  const handleReadyUp = async () => {
    if (!draft) return;
    setReadyingUp(true);
    try {
      const updated = await readyUpDraft(draft.draft_id);
      setDraft(updated);
    } catch (e: any) {
      setError(e.response?.data || e.message);
    } finally {
      setReadyingUp(false);
    }
  };

  const handleBecomeSpectator = async () => {
    if (!draft) return;
    setBecomingSpectator(true);
    try {
      const updated = await becomeDraftSpectator(draft.draft_id);
      setDraft(updated);
    } catch (e: any) {
      setError(e.response?.data || e.message);
    } finally {
      setBecomingSpectator(false);
    }
  };

  const handleStartDraft = async () => {
    if (!draft) return;
    setStartingDraft(true);
    try {
      const updated = await startDraft(draft.draft_id);
      setDraft(updated);
    } catch (e: any) {
      setError(e.response?.data || e.message);
    } finally {
      setStartingDraft(false);
    }
  };

  const handleRpsPick = async (choice: RpsChoice | null) => {
    setRpsBusy(true);
    try {
      const updated = await rpsPick(draftId, choice);
      setDraft(updated);
    } catch (e: any) {
      setError(e.response?.data || e.message);
      throw e;
    } finally {
      setRpsBusy(false);
    }
  };

  const handleRpsChooseFirstPick = async (firstPick: boolean) => {
    setRpsBusy(true);
    try {
      const updated = await rpsChooseFirstPick(draftId, firstPick);
      setDraft(updated);
    } catch (e: any) {
      setError(e.response?.data || e.message);
      throw e;
    } finally {
      setRpsBusy(false);
    }
  };

  const handleTogglePause = async () => {
    if (!draft) return;
    setPausingDraft(true);
    try {
      if (isPaused) await unpauseDraft(draft.draft_id);
      else await pauseDraft(draft.draft_id);
    } catch (e: any) {
      setError(e.response?.data || e.message);
    } finally {
      setPausingDraft(false);
    }
  };

  const handleToggleTimer = async () => {
    if (!draft) return;
    try {
      await oneVOneToggleTimer(draft.draft_id);
    } catch (e: any) {
      setError(e.response?.data || e.message);
    }
  };

  const handleSaveKickPlayer = async () => {
    if (!draft) return;
    setDraftSettingsError(null);
    try {
      const updated = await updatePendingDraftSettings(
        draft.draft_id,
        draft.total_teams ?? 2,
        draft.total_auctions ?? 30,
        selectedTeamIdsToRemove
      );
      setDraft(updated);
      setShowKickPlayerModal(false);
      setSelectedTeamIdsToRemove([]);
    } catch (e: any) {
      setDraftSettingsError(e.response?.data || e.message);
    }
  };

  const attemptJoinDraft = async (password?: string) => {
    if (!draftId) return;
    setJoiningDraft(true);
    setJoinError(null);
    try {
      const updatedDraft = await joinDraft(draftId, password);
      if (!isLoggedIn) {
        // Joining as a first-time guest auto-creates a guest account on the
        // backend. Re-fetch the user so currentUserId matches the new team's
        // guest_id (otherwise the "Ready Up" button won't show until refresh).
        const user = await fetchCurrentUser();
        if (user.user_id) {
          setCurrentUserId(user.user_id);
          setIsGuest(user.is_guest);
          setIsLoggedIn(true);
          setHasRefereeRole(
            (user.roles ?? []).some((r) => r.role_name === 'Referee' || r.role_name === 'Admin') ||
            user.username === 'franklynathan' || user.username === 'jage04' || user.username === 'Jason' || user.username === 'mfrazz'
          );
        }
      }
      setDraft(updatedDraft);
      setShowJoinModal(false);
      setShowGuestConfirmModal(false);
      setJoinPassword('');
    } catch (err: any) {
      setJoinError(err?.response?.data?.error || err?.response?.data || err?.message || 'Failed to join draft.');
    } finally {
      setJoiningDraft(false);
    }
  };

  const handleRacerClick = async () => {
    if (!isLoggedIn || isGuest) {
      setShowGuestConfirmModal(true);
      setShowJoinModal(false);
    } else {
      await attemptJoinDraft(joinPassword);
    }
  };

  const handlePick = async (slot: OneVOnePoolSlot) => {
    try {
      await oneVOnePick(draftId, slot.pokemon.pokedex_id ?? slot.pokemon.id, slot.pokemon.form || null);
    } catch (e: any) {
      setError(e.response?.data || e.message);
    }
  };

  const handleBan = async (slot: OneVOnePoolSlot) => {
    try {
      await oneVOneBan(draftId, slot.pokemon.pokedex_id ?? slot.pokemon.id, slot.pokemon.form || null);
    } catch (e: any) {
      setError(e.response?.data || e.message);
    }
  };

  const handleConfirmAction = async () => {
    if (!selectedSlot) return;
    const slot = selectedSlot;
    setSelectedSlot(null);
    if (oneVOne?.current_action === 'Ban') await handleBan(slot);
    else await handlePick(slot);
  };

  const handleClaimEeveelution = async (pokedexId: number, form: string | null, targetUserId?: string | null) => {
    if (!draft) return;
    await claimEeveelution(draft.draft_id, pokedexId, form, targetUserId);
    const updated = await fetchDraftById(draft.draft_id);
    setDraft(updated);
  };

  const handleUnclaimEeveelution = async (pokedexId: number, form: string | null, targetUserId?: string | null) => {
    if (!draft) return;
    await unclaimEeveelution(draft.draft_id, pokedexId, form, targetUserId);
    const updated = await fetchDraftById(draft.draft_id);
    setDraft(updated);
  };

  const handleToggleMinimize = (name: string) => {
    setMinimizedPokemon((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const handleToggleMark = useCallback((slot: OneVOnePoolSlot) => {
    const key = slotKey(slot);
    setMarkedSlots((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <Header />
        <main className="auction-page-main" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          Loading 1v1 draft...
        </main>
      </div>
    );
  }

  if (!draftId) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <Header />
        <main className="auction-page-main" style={{ flex: 1 }}>No draft ID provided.</main>
      </div>
    );
  }

  if (!draft) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <Header />
        <main className="auction-page-main" style={{ flex: 1 }}>{error || 'No draft found.'}</main>
      </div>
    );
  }

  // The RPS outcome swaps the tiles for the exact pool the draft will use.
  // Keeping the same slot data means no tile changes place after the choice.
  const rpsOutcomeActive =
    draft.draft_state === 'RPS' && !!draft.rps?.winner && rpsOutcomeVisible;
  const visiblePool = rpsOutcomeActive ? draft.rps?.pool ?? [] : oneVOne?.pool ?? [];
  const visibleHistory = rpsOutcomeActive ? [] : oneVOne?.history ?? [];
  const rpsIsWinner = !!draft.rps?.winner && draft.rps.winner === currentUserId;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <Header />
      <main className="auction-main-layout">
        {error && <div style={{ color: 'red', padding: '8px' }}>{error}</div>}
        {!wsConnected && <div style={{ color: 'orange', padding: '8px' }}>Reconnecting...</div>}

        {/* Top: Player boxes */}
        <div className="auction-top-row-wrapper">
          <PlayerRow
            teams={orderedTeams}
            numPlayers={requiredTeams}
            wsConnected={wsConnected}
            currentUserId={currentUserId}
            auctionCompleted={draft.draft_state === 'COMPLETED'}
            hideMoney
            positionColors={!!oneVOne}
            positionOneId={oneVOne?.player1 ?? null}
            highlightId={highlightTeamId}
            equalWidth
          />
        </div>

        {/* Main content grid */}
        <div className="auction-content-grid">
          {/* Left: RPS pick-order showdown first, then the 1v1 pool + tabs */}
          <div className="auction-left-panel">
            {draft.draft_state === 'RPS' && draft.rps && !rpsOutcomeActive ? (
              <RockPaperScissorsPanel
                rps={draft.rps}
                teams={draft.teams}
                currentUserId={currentUserId}
                isBusy={rpsBusy}
                onPick={handleRpsPick}
                onChooseFirstPick={handleRpsChooseFirstPick}
                onOutcomeChange={handleRpsOutcomeChange}
              />
            ) : (
              <>
              <div className={`one-v-one-pool-container ${poolCollapsed ? 'collapsed' : ''} ${rpsOutcomeActive ? 'rps-preview-container' : ''}`}>
                {visiblePool.length > 0 && (
                  <OneVOnePool
                    pool={visiblePool}
                    markedSlots={markedSlots}
                    onToggleMark={handleToggleMark}
                    tileSize={poolTileSize}
                    onTileSizeChange={(size) => {
                      setPoolTileSize(size);
                      localStorage.setItem('eb-1v1-tile-size', String(size));
                    }}
                    history={visibleHistory}
                    slotLabels={slotLabels}
                    currentPlayer={oneVOne?.current_player}
                    currentAction={oneVOne?.current_action}
                    isActive={!rpsOutcomeActive && draft.draft_state === 'BIDDING' && currentPlayerIsMe && !isPaused && !oneVOne?.eeveelution_phase}
                    selectedSlot={rpsOutcomeActive ? null : selectedSlot}
                    onSelect={setSelectedSlot}
                    onHover={rpsOutcomeActive ? undefined : setHoveredSlot}
                    currentUserTeam={currentUserTeam}
                    oneVOne={rpsOutcomeActive ? null : oneVOne}
                    preview={rpsOutcomeActive}
                  />
                )}
                {!poolCollapsed && !rpsOutcomeActive && oneVOne?.eeveelution_phase && oneVOne.eeveelutions.length > 0 && (
                  <div className="one-v-one-pool-container-sub">
                    <OneVOnePool
                      pool={oneVOne.eeveelutions}
                      markedSlots={markedSlots}
                      onToggleMark={handleToggleMark}
                      tileSize={poolTileSize}
                      history={oneVOne.history}
                      slotLabels={slotLabels}
                      currentPlayer={oneVOne.current_player}
                      currentAction={oneVOne.current_action}
                      isActive={draft.draft_state === 'BIDDING' && currentPlayerIsMe && !isPaused}
                      selectedSlot={selectedSlot}
                      onSelect={setSelectedSlot}
                      onHover={setHoveredSlot}
                      currentUserTeam={currentUserTeam}
                      oneVOne={oneVOne}
                    />
                  </div>
                )}
                {draft.draft_state === 'COMPLETED' && (
                  <button
                    className="one-v-one-pool-collapse-toggle"
                    onClick={() => setPoolCollapsed((c) => !c)}
                    title={poolCollapsed ? 'Expand pool' : 'Collapse pool'}
                  >
                    {poolCollapsed ? (
                      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                        <polyline points="6 9 12 15 18 9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                        <polyline points="6 15 12 9 18 15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                )}
              </div>

              {rpsOutcomeActive ? (
                <div className="pokemon-table-panel-outer rps-outcome-spacer">
                  <RpsOutcomeControls
                    isWinner={rpsIsWinner}
                    isBusy={rpsBusy}
                    onChooseFirstPick={handleRpsChooseFirstPick}
                  />
                </div>
              ) : (
              <div className="pokemon-table-panel-outer">
                <div className="pokemon-table-tabs">
                  <button className={tab === TAB_HOVER ? 'active' : ''} onClick={() => setTab(TAB_HOVER)}>Current Hover</button>
                  <button className={tab === TAB_ALL ? 'active' : ''} onClick={() => setTab(TAB_ALL)}>All Pokémon</button>
                  <button className={tab === TAB_TEAM ? 'active' : ''} onClick={() => setTab(TAB_TEAM)}>Team Planner</button>
                  <button className={tab === TAB_HISTORY ? 'active' : ''} onClick={() => setTab(TAB_HISTORY)}>Draft History</button>
                  <button className={tab === TAB_STATS ? 'active' : ''} onClick={() => setTab(TAB_STATS)}>Stats</button>
                  <button className={tab === TAB_PLAYER ? 'active' : ''} onClick={() => setTab(TAB_PLAYER)}>Player Search</button>
                  <button className={tab === TAB_PICK_ORDER ? 'active' : ''} onClick={() => setTab(TAB_PICK_ORDER)}>Pick Order</button>
                </div>
                <div className="auction-pokemon-table-box">
                  <div className="pokemon-table-tab-content">
                    {tab === TAB_HOVER && (
                      <div className="one-v-one-hover-panel">
                        {(() => {
                          const p = hoveredSlot?.pokemon ?? selectedSlot?.pokemon;
                          if (!p) return <div className="one-v-one-info-prompt">Hover over a Pokémon to learn about it.</div>;
                          const fakeAuction = {
                            auction_id: 'preview',
                            auction_state: 'PENDING',
                            pokemon: p,
                            highest_bid: 0,
                            highest_bidder: null,
                          } as any;
                          return <CurrentPokemonPanel current_auction={fakeAuction} all_pokemon={allPokemon.length > 0 ? allPokemon : poolPokemon} />;
                        })()}
                      </div>
                    )}
                    {tab === TAB_ALL && <AllPokemonTab pokemon={poolPokemon} auctions={[]} allPokemon={allPokemon.length > 0 ? allPokemon : poolPokemon} />}
                    {tab === TAB_TEAM && (
                      <TeamPlannerTab
                        teams={displayDraft?.teams ?? draft.teams}
                        currentUserId={currentUserId}
                        allPokemon={allPokemon.length > 0 ? allPokemon : poolPokemon}
                        minimizedPokemon={minimizedPokemon}
                        onToggleMinimize={handleToggleMinimize}
                        onToggleEgg={handleToggleEggView}
                      />
                    )}
                    {tab === TAB_HISTORY && (
                      <div className="one-v-one-draft-history" style={{ paddingTop: '1rem' }}>
                        <ul>
                          {(oneVOne?.history ?? []).slice().reverse().map((entry, idx) => (
                            <li key={idx} className={`one-v-one-history-row ${entry.player === 'P1' ? 'row-p1' : 'row-p2'}`}>
                              <div style={{ display: 'flex', alignItems: 'center' }}>
                                <div style={{ width: '24px', display: 'flex', justifyContent: 'center', marginRight: '8px', flexShrink: 0 }}>
                                  <img
                                    src={`/MiniIcons/${entry.pokemon.name.toLowerCase()}.png`}
                                    alt={entry.pokemon.name}
                                    className="draft-history-pokemon-icon"
                                  />
                                </div>
                                <div>
                                  <strong>{entry.pokemon.name}</strong>
                                  {entry.action === 'Leftover' ? ': Leftover' : `: ${entry.player} ${entry.action}`}
                                </div>
                              </div>
                            </li>
                          ))}
                          {(!oneVOne || oneVOne.history.length === 0) && <li>No picks or bans yet.</li>}
                        </ul>
                      </div>
                    )}
                    {tab === TAB_STATS && <TierListTab />}
                    {tab === TAB_PLAYER && <PlayerSearchTab />}
                    {tab === TAB_PICK_ORDER && (
                      <PickOrderTab
                        poolSize={oneVOne?.pool.length || draft.one_v_one_pool_size || 32}
                        player1Name={oneVOne ? orderedTeams[0]?.global_name || orderedTeams[0]?.username || null : null}
                        player2Name={oneVOne ? orderedTeams[1]?.global_name || orderedTeams[1]?.username || null : null}
                        currentPickNumber={
                          oneVOne && draft.draft_state === 'BIDDING' && !oneVOne.eeveelution_phase
                            ? oneVOne.history.length + 1
                            : null
                        }
                      />
                    )}
                  </div>
                </div>
              </div>
              )}
              </>
            )}
          </div>

          {/* Right: info panel / completed UI */}
          <div className="auction-right-panel">
            {draft.draft_state === 'COMPLETED' ? (
              <div className="draft-completed-panel">
                <h3 className="draft-completed-title">Draft Completed!</h3>
                <div className="draft-completed-buttons">
                  {currentUserTeam ? (
                    <>
                      {/* Claim Eeveelution is currently only available from the emulator page.
                      <button className="button" onClick={() => setShowEeveelutionModal(true)}>Claim Eeveelution</button>
                      */}
                      <button className="button" onClick={() => window.open(`/Emulator/${draft.draft_id}`, '_blank')}>Play Emulator</button>
                    </>
                  ) : (
                    <button className="button" onClick={() => window.open(`/Spectate/${draft.draft_id}`, '_blank')}>Spectate Race</button>
                  )}
                  {hasRefereeRole && draft.ranked && (
                    <button className="button" onClick={() => setShowEeveelutionModal(true)}>Submit Results</button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {draft.draft_state === 'PENDING' && (
                  <div className="draft-completed-panel">
                    <h3 className="draft-completed-title">
                      {currentUserTeam
                        ? (currentUserTeam.ready ? (allTeamsReady ? 'Ready to Start!' : 'Waiting for others...') : 'Ready Up!')
                        : 'Draft Pending...'}
                    </h3>
                    <div className="draft-completed-buttons">
                      {isHost && (
                        <>
                          <button className="button" onClick={handleStartDraft} disabled={startingDraft || !allTeamsReady}>
                            {startingDraft ? 'Starting Draft...' : 'Start 1v1 Draft'}
                          </button>
                          <button className="button" onClick={() => setShowKickPlayerModal(true)}>Kick Player</button>
                        </>
                      )}
                      {currentUserTeam && !currentUserTeam.ready && (
                        <button className="button ready-up-button" onClick={handleReadyUp} disabled={readyingUp}>
                          {readyingUp ? 'Readying Up...' : 'Ready Up'}
                        </button>
                      )}
                      {currentUserTeam && !currentUserTeam.ready && !isHost && (
                        <button className="button become-spectator-button" onClick={handleBecomeSpectator} disabled={becomingSpectator}>
                          {becomingSpectator ? 'Becoming Spectator...' : 'Become Spectator'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {draft.draft_state === 'RPS' && <div className="draft-completed-panel" />}

                {draft.draft_state !== 'PENDING' && oneVOne && (
                  <OneVOneInfoPanel
                    draft_id={draft.draft_id}
                    isPaused={isPaused}
                    pauseActionPending={pausingDraft}
                    onTogglePause={handleTogglePause}
                    currentPlayerLabel={currentPlayerLabel}
                    currentPlayer={oneVOne.current_player}
                    currentAction={oneVOne.current_action}
                    isMyTurn={currentPlayerIsMe}
                    turnExpiresAt={oneVOne.turn_expires_at}
                    currentServerTime={draft.current_server_time}
                    pausedTimeRemaining={oneVOne.paused_time_remaining}
                    canPause={!!currentUserTeam}
                    timerEnabled={!!oneVOne.timer_enabled}
                    onToggleTimer={handleToggleTimer}
                    canToggleTimer={!!currentUserTeam}
                    turnLength={60}
                    selectedPokemon={selectedSlot?.pokemon ?? null}
                    canConfirm={draft.draft_state === 'BIDDING' && currentPlayerIsMe && !isPaused && !!selectedSlot}
                    onConfirm={handleConfirmAction}
                  />
                )}
                <AuctionChatBox
                  draftId={draft.draft_id}
                  isGuest={isGuest}
                  isLoggedIn={isLoggedIn}
                  messages={chatMessages}
                  onMessagesChange={setChatMessages}
                  wsConnected={wsConnected}
                />
              </>
            )}
          </div>
        </div>

        {/* Join modal */}
        {showJoinModal && (
          <div className="auction-password-modal-overlay">
            <div className="auction-password-modal" onClick={(e) => e.stopPropagation()}>
              <h3 className="auction-password-modal-title">Join As...</h3>
              {draft.has_password && (
                <input
                  className="auction-password-modal-input"
                  type="password"
                  value={joinPassword}
                  onChange={(e) => {
                    setJoinPassword(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Password"
                  autoFocus
                />
              )}
              {joinError && <div className="auction-password-modal-error">{joinError}</div>}
              <div className="auction-password-modal-actions">
                <button className="button" onClick={() => setShowJoinModal(false)} disabled={joiningDraft}>Spectator</button>
                <button className="button" onClick={() => void handleRacerClick()} disabled={joiningDraft}>
                  {joiningDraft ? 'Joining...' : 'Player'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Guest confirm modal */}
        {showGuestConfirmModal && (
          <div className="auction-password-modal-overlay">
            <div className="auction-password-modal guest-confirm-modal" onClick={(e) => e.stopPropagation()}>
              <h3 className="auction-password-modal-title">Wait!</h3>
              <p className="auction-password-modal-text">
                It looks like you aren't logged in! Are you sure you want to draft as a guest? If you log in with Discord, this website will track your favorite picks and other stats!
              </p>
              {joinError && <div className="auction-password-modal-error">{joinError}</div>}
              <div className="auction-password-modal-actions">
                <button className="button" onClick={() => { setShowGuestConfirmModal(false); setShowJoinModal(true); }}>Back</button>
                <button className="button" onClick={() => { window.location.href = '/api/login'; }}>Log in via Discord</button>
                <button className="button" onClick={() => void attemptJoinDraft(joinPassword)} disabled={joiningDraft}>
                  {joiningDraft ? 'Joining...' : 'Continue as Guest'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Kick Player modal */}
        {showKickPlayerModal && (
          <div className="auction-password-modal-overlay">
            <div className="auction-password-modal" onClick={(e) => e.stopPropagation()}>
              <h3 className="auction-password-modal-title">Kick Player</h3>
              <div className="auction-settings-remove-teams">
                <div className="auction-settings-remove-teams-title">Kick Player</div>
                {draft.teams.filter((t) => t.user_id !== draft.host).length === 0 ? (
                  <div className="auction-settings-remove-teams-empty">No removable players joined.</div>
                ) : (
                  <div className="auction-settings-remove-teams-list">
                    {draft.teams
                      .filter((t) => t.user_id !== draft.host)
                      .map((t, idx) => (
                        <label key={t.user_id ?? t.guest_id ?? idx} className="auction-settings-remove-teams-item">
                          <input
                            type="checkbox"
                            checked={selectedTeamIdsToRemove.includes(t.user_id ?? '')}
                            onChange={() =>
                              setSelectedTeamIdsToRemove((prev) =>
                                prev.includes(t.user_id ?? '') ? prev.filter((id) => id !== t.user_id) : [...prev, t.user_id ?? '']
                              )
                            }
                            disabled={false}
                          />
                          <span>{t.global_name || t.username}</span>
                        </label>
                      ))}
                  </div>
                )}
              </div>
              {draftSettingsError && <div className="auction-password-modal-error">{draftSettingsError}</div>}
              <div className="auction-password-modal-actions">
                <button className="button" onClick={() => { setShowKickPlayerModal(false); setSelectedTeamIdsToRemove([]); }}>Cancel</button>
                <button className="button" onClick={() => void handleSaveKickPlayer()}>Save</button>
              </div>
            </div>
          </div>
        )}

        {/* Eeveelution claim modal */}
        {showEeveelutionModal && (
          <EeveelutionClaimModal
            eeveelutions={[
              { pokedex_id: 134, name: 'Vaporeon', form: null },
              { pokedex_id: 135, name: 'Jolteon', form: null },
              { pokedex_id: 136, name: 'Flareon', form: null },
              { pokedex_id: 196, name: 'Espeon', form: null },
              { pokedex_id: 197, name: 'Umbreon', form: null },
              { pokedex_id: 470, name: 'Leafeon', form: null },
              { pokedex_id: 471, name: 'Glaceon', form: null },
              { pokedex_id: 700, name: 'Sylveon', form: null },
            ]}
            teams={draft.teams}
            currentUserId={currentUserId}
            isReferee={hasRefereeRole}
            bannedPokedexIds={oneVOne?.banned_eeveelutions ?? []}
            onClaim={handleClaimEeveelution}
            onUnclaim={handleUnclaimEeveelution}
            onClose={() => setShowEeveelutionModal(false)}
          />
        )}

        {/* Eeveelution-ban popup */}
        {showEeveePopUp && (
          <div className="auction-password-modal-overlay">
            <div className="auction-password-modal eevee-bans-modal" onClick={(e) => e.stopPropagation()}>
              <h3 className="auction-password-modal-title">Eeveelution Bans</h3>
              <p className="auction-password-modal-text">
                In Blitz, Eeveelutions are first come, first serve, and once a player gets one, no other player can use that Eeveelution.{' '}
                <strong>Also, in 1v1 Draft, each player gets to ban one Eeveelution which neither player will be able to choose.</strong>
              </p>
              <div className="auction-password-modal-actions">
                <button className="button eevee-bans-got-it" onClick={() => setShowEeveePopUp(false)}>Got it!</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default Draft1v1Page;
