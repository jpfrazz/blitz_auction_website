import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createDraft, CreateDraftRequest, isLobbyLimitError } from '../../shared/api/draft';
import { fetchPokemonList } from '../../shared/api/pokemon';
import { Pokemon } from '../../types';
import '../AuctionSetup/AuctionSetup.scss';
import { generateRandomDraftName } from '../../shared/utils/draftNameGenerator';
import LobbyLimitModal from '../../shared/components/LobbyLimitModal';
import './Draft1v1Setup.scss';
import type { DraftSetupFormProps } from '../DraftSetup/types';

export const Draft1v1SetupForm: React.FC<DraftSetupFormProps> = ({
  draftName,
  password,
  onDraftNameChange,
  onPasswordChange,
}) => {
  const navigate = useNavigate();
  const [poolSize, setPoolSize] = useState(32);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showLobbyLimit, setShowLobbyLimit] = useState(false);
  const [pokemonList, setPokemonList] = useState<Pokemon[]>([]);

  useEffect(() => {
    fetchPokemonList().then(setPokemonList);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!draftName.trim()) {
      setSubmitError('Please enter a draft name.');
      return;
    }

    const data: CreateDraftRequest = {
      num_teams: 2,
      starting_money: 20000,
      draft_name: draftName.trim(),
      ranked: false,
      password: password.trim() || null,
      excluded_pokemon: [],
      num_auctions: 30,
      auction_length: 10,
      draft_type: '1v1',
      one_v_one_pool_size: poolSize,
    };

    try {
      const draftId = await createDraft(data);
      navigate(`/Draft1v1?${draftId}`);
    } catch (err: any) {
      // If the host-lobby cap was hit, show the popup that tells the user to
      // delete an existing lobby first.
      if (isLobbyLimitError(err)) {
        setShowLobbyLimit(true);
        return;
      }
      const errorMessage = err.response?.data || err.message || 'Failed to create 1v1 draft.';
      setSubmitError(typeof errorMessage === 'string' ? errorMessage : 'Failed to create 1v1 draft.');
    }
  };

  const form = (
    <form className="auction-setup-form" onSubmit={handleSubmit} autoComplete="off">
        {submitError && <div style={{ color: 'red', marginBottom: 8 }}>{submitError}</div>}
        <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
          <div className="auction-setup-field" style={{ flex: 1 }}>
            <label className="auction-setup-label">
              Draft Name:
              <div className="auction-setup-input-wrapper">
                <input
                  className="auction-setup-input"
                  type="text"
                  name="draft-name"
                  autoComplete="off"
                  value={draftName}
                  onChange={(e) => onDraftNameChange(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="auction-setup-refresh-btn"
                  onClick={() => {
                    const names = pokemonList.map(p => p.name);
                    onDraftNameChange(generateRandomDraftName(names));
                  }}
                  title="Generate random name"
                  aria-label="Generate random draft name"
                >
                  ⟳
                </button>
              </div>
            </label>
          </div>
          <div className="auction-setup-field" style={{ flex: 1 }}>
            <label className="auction-setup-label">
              Password (optional):
              <input
                className="auction-setup-input"
                type="password"
                name="draft-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="auction-setup-field">
          <span className="auction-setup-label" id="pool-size-label">Pool Size</span>
          <div className="pool-size-options" role="group" aria-labelledby="pool-size-label">
            {[32, 36, 40].map((size) => (
              <button key={size} type="button" aria-pressed={poolSize === size}
                className={poolSize === size ? 'selected' : ''} onClick={() => setPoolSize(size)}>
                {size}
              </button>
            ))}
          </div>
          <span className="pool-size-description">{poolSize / 4} Pokemon per player{poolSize >= 36 ? ' (Casual)' : ''}</span>
        </div>
        <div className="auction-setup-field auction-setup-btn-row">
          <button type="submit" className="auction-setup-btn navButton">
            Create 1v1 Draft
          </button>
        </div>
      </form>
  );

  const lobbyLimitModal = showLobbyLimit && <LobbyLimitModal onClose={() => setShowLobbyLimit(false)} />;

  return (
    <>
      {form}
      {lobbyLimitModal}
    </>
  );
};
