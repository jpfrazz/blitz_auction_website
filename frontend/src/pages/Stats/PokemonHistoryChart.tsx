import React, { useState } from 'react';
import { StatsPageResponse } from '../../types';
import type { RunStatLineage } from '../../utils/runStatLineage';
import { PokemonPriceHistoryChartBody } from './PokemonPriceHistoryChart';
import PokemonPickHistoryChartBody from './PokemonPickHistoryChart';
import PokemonWinHistoryTable from './PokemonWinHistoryTable';

interface PokemonHistoryChartProps {
  pokemonKey: string;
  pokemonName: string;
  stats: StatsPageResponse;
  cutoffDate?: string;
  validDraftIds: Set<string>;
  casualOneVOneDraftIds: Set<string>;
  casualBoosterDraftIds?: Set<string>;
  runStatLineage: RunStatLineage;
}

const historyTabs = {
  sales: 'Sale History',
  picks: '1v1 Pick History',
  booster3: '3-Player Booster Pick History',
  booster4: '4-Player Booster Pick History',
  wins: 'Win History',
} as const;

type HistoryTab = keyof typeof historyTabs;

const PokemonHistoryChart: React.FC<PokemonHistoryChartProps> = ({
  pokemonKey,
  pokemonName,
  stats,
  cutoffDate,
  validDraftIds,
  casualOneVOneDraftIds,
  casualBoosterDraftIds = new Set(),
  runStatLineage,
}) => {
  const [activeTab, setActiveTab] = useState<HistoryTab>('sales');

  const boosterPlayers = activeTab === 'booster3' ? 3 : activeTab === 'booster4' ? 4 : undefined;

  return (
    <div
      className="pokemon-history-chart"
      style={{ width: '100%', background: 'rgba(0,0,0,0.1)', borderRadius: '8px', padding: '15px', boxSizing: 'border-box' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {(Object.keys(historyTabs) as HistoryTab[]).map(tab => (
            <button
              key={tab}
              type="button"
              className={`tab-chip ${activeTab === tab ? 'active' : ''}`}
              style={{ padding: '2px 10px', fontSize: '0.85rem', minWidth: 'auto', margin: 0 }}
              onClick={() => setActiveTab(tab)}
            >
              {historyTabs[tab]}
            </button>
          ))}
        </div>
        <h4 style={{ margin: 0, fontSize: '1rem', color: '#888', fontWeight: 600 }}>
          {activeTab === 'sales' ? 'Price History' : historyTabs[activeTab]}: {pokemonName}
        </h4>
      </div>
      <div style={{ height: '235px', position: 'relative' }}>
        {activeTab === 'sales' ? (
          <PokemonPriceHistoryChartBody
            pokemonKey={pokemonKey}
            pokemonName={pokemonName}
            stats={stats}
            cutoffDate={cutoffDate}
          />
        ) : activeTab !== 'wins' ? (
          <PokemonPickHistoryChartBody
            boosterPlayers={boosterPlayers}
            pokemonKey={pokemonKey}
            pokemonName={pokemonName}
            stats={stats}
            cutoffDate={cutoffDate}
          />
        ) : (
          <PokemonWinHistoryTable
            pokemonKey={pokemonKey}
            pokemonName={pokemonName}
            stats={stats}
            cutoffDate={cutoffDate}
            validDraftIds={validDraftIds}
            casualOneVOneDraftIds={casualOneVOneDraftIds}
            casualBoosterDraftIds={casualBoosterDraftIds}
            runStatLineage={runStatLineage}
          />
        )}
      </div>
    </div>
  );
};

export default PokemonHistoryChart;