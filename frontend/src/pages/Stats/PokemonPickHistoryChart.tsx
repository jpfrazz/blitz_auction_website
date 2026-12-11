import React, { useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { StatsPageResponse } from '../../types';
import { casualOneVOneDraftIds, isOneVOneBan, oneVOneLeftoverOrders, oneVOnePickSlot } from './oneVOneHistory';
import { boosterPackHistorySlot, casualBoosterDraftIds } from './boosterHistory';
import { resolvePokemonIdentity } from '../../shared/utils/pokemonIdentity';
import {
  BAN_COLOR,
  OUTLIER_COLOR,
  PICK_COLOR,
  getPickHistoryDotColor,
} from './pickHistoryColors';

function calculateQuantile(sortedData: number[], q: number) {
  const pos = (sortedData.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sortedData[base + 1] !== undefined) {
    return sortedData[base] + rest * (sortedData[base + 1] - sortedData[base]);
  }
  return sortedData[base];
}

const PickHistoryTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div style={{
        backgroundColor: '#1a1a1a',
        border: '1px solid #333',
        padding: '10px',
        fontSize: '12px',
        borderRadius: '4px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
      }}>
        <p style={{ margin: '0 0 6px', color: '#888', fontWeight: 600 }}>Point #{label}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <p style={{ margin: 0, color: '#fff' }}>
            <span style={{ color: '#888' }}>Date:</span> {data.date}
          </p>
          <p style={{ margin: 0, color: '#fff' }}>
            <span style={{ color: '#888' }}>Pick/Ban #:</span> {data.pickNumber}
          </p>
          <p style={{ margin: 0, color: data.isBan ? BAN_COLOR : PICK_COLOR }}>
            <span style={{ color: '#888' }}>Result:</span> {data.isBan ? 'Ban / Not picked' : 'Pick'}
          </p>
          {data.isOutlier && (
            <p style={{ margin: 0, color: OUTLIER_COLOR }}>
              <span style={{ color: '#888' }}>Outlier:</span> Yes
            </p>
          )}
          {data.player && (
            <p style={{ margin: 0, color: '#fff' }}>
              <span style={{ color: '#888' }}>Player:</span> {data.player}
            </p>
          )}
        </div>
      </div>
    );
  }
  return null;
};

interface PokemonHistoryChartProps {
  pokemonKey: string;
  pokemonName: string;
  stats: StatsPageResponse;
  cutoffDate?: string;
  boosterPlayers?: 3 | 4;
}

const PokemonPickHistoryChartBody: React.FC<PokemonHistoryChartProps> = ({ pokemonKey, stats, cutoffDate, boosterPlayers }) => {
  const unpickedSlot = boosterPlayers ? 9 + boosterPlayers : 29;
  const chartData = useMemo(() => {
    const cutoff = cutoffDate ? new Date(cutoffDate).getTime() : 0;
    const leftoverOrders = oneVOneLeftoverOrders(stats.auctions ?? []);
    const casualDrafts = boosterPlayers
      ? casualBoosterDraftIds(stats.auctions ?? [], stats.teams ?? [])
      : casualOneVOneDraftIds(stats.auctions ?? []);

    // Map of players for easy name lookup
    const playersMap = new Map<string, string>();
    (stats.players ?? []).forEach(p => {
      if (!p.is_guest) {
        playersMap.set(p.user_id, p.user_name);
      }
    });

    const playedDraftIds = new Set<string>();
    const teamCounts = new Map<string, number>();
    (stats.teams ?? []).forEach(t => {
      teamCounts.set(t.draft_id, (teamCounts.get(t.draft_id) ?? 0) + 1);
      if (t.has_save && !casualDrafts.has(t.draft_id)) playedDraftIds.add(t.draft_id);
    });

    const events = (stats.auctions ?? [])
      .filter(a => {
        if (a.draft_type !== (boosterPlayers ? 'booster' : '1v1')) return false;
        if (!playedDraftIds.has(a.draft_id)) return false;
        if (boosterPlayers && teamCounts.get(a.draft_id) !== boosterPlayers) return false;
        if (resolvePokemonIdentity(a.name, a.form || '').key !== pokemonKey) return false;
        if (cutoff > 0) {
          const ts = a.created_at ? new Date(a.created_at).getTime() : 0;
          return ts >= cutoff;
        }
        return true;
      })
      .map(a => {
        const pickNumber = boosterPlayers
          ? boosterPackHistorySlot(a, boosterPlayers)
          : a.action === 'LEFTOVER' ? 29 : oneVOnePickSlot(a, leftoverOrders);

        const actorKey = a.winning_user_id || '';
        const actorName = actorKey ? playersMap.get(actorKey) || null : null;

        return {
          pickNumber,
          isBan: boosterPlayers ? a.action !== 'PICK' : isOneVOneBan(a, pickNumber),
          date: a.created_at ? new Date(a.created_at).getTime() : 0,
          formattedDate: a.created_at ? new Date(a.created_at).toLocaleDateString() : 'Unknown',
          draftId: a.draft_id,
          draftOrder: a.draft_order,
          player: actorName,
        };
      })
      .filter(e => e.pickNumber !== null)
      .sort((a, b) => (a.date - b.date) || (a.draftOrder - b.draftOrder));

    if (events.length === 0) return null;

    // Include bans and unpicked outcomes when calculating the outlier bounds.
    const picksForBounds = events.map(e => e.pickNumber as number);
    let lowerBound: number | null = null;
    let upperBound: number | null = null;

    if (picksForBounds.length > 1) {
      const sortedPicks = [...picksForBounds].sort((a, b) => a - b);
      const q1 = calculateQuantile(sortedPicks, 0.25);
      const q3 = calculateQuantile(sortedPicks, 0.75);
      const iqr = q3 - q1;

      lowerBound = q1 - 1.5 * iqr;
      upperBound = q3 + 2.0 * iqr;
    }

    const data = events.map((e, index) => {
      const pickNumber = e.pickNumber as number;
      return {
        pointNumber: index + 1,
        pickNumber,
        isBan: e.isBan,
        isOutlier: (lowerBound !== null && pickNumber < lowerBound) ||
          (upperBound !== null && pickNumber > upperBound),
        date: e.formattedDate,
        draftId: e.draftId,
        player: e.player,
      };
    });

    const xAxisTicks = [];
    const tickInterval = data.length > 50 ? 10 : 5;
    for (let i = tickInterval; i <= data.length; i += tickInterval) {
      xAxisTicks.push(i);
    }
    if (xAxisTicks.length === 0 && data.length > 0) xAxisTicks.push(1);

    return { data, lowerBound, upperBound, xAxisTicks };
  }, [pokemonKey, stats, cutoffDate, boosterPlayers, unpickedSlot]);

  if (!chartData) return <p>No pick history available.</p>;

  const { data, lowerBound, upperBound, xAxisTicks } = chartData;
  const maxSlot = Math.max(unpickedSlot, ...data.map(point => point.pickNumber));
  const tickStep = boosterPlayers ? 2 : 4;
  const yMax = boosterPlayers ? maxSlot : Math.ceil((maxSlot - 1) / tickStep) * tickStep + 1;
  const yTicks = Array.from({ length: Math.floor((yMax - 1) / tickStep) + 1 }, (_, index) => 1 + index * tickStep);
  if (yTicks[yTicks.length - 1] !== yMax) yTicks.push(yMax);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 5, right: 40, left: 10, bottom: 25 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis
          dataKey="pointNumber"
          stroke="#666"
          tick={{ fontSize: 11 }}
          ticks={xAxisTicks}
          label={{ value: 'Point #', position: 'insideBottom', offset: -15, fill: '#666', fontSize: 11 }}
        />
        <YAxis
          type="number"
          domain={[1, yMax]}
          ticks={yTicks}
          stroke="#666"
          tick={{ fontSize: 11 }}
          label={{ value: 'Pick/Ban #', angle: -90, position: 'insideLeft', fill: '#666', fontSize: 11 }}
        />
        <Tooltip content={<PickHistoryTooltip />} />

        {(upperBound !== null && upperBound > 1 && upperBound < yMax) && <ReferenceLine y={upperBound} stroke={OUTLIER_COLOR} strokeDasharray="5 5" label={{ value: 'Outlier Bound', position: 'right', fill: OUTLIER_COLOR, fontSize: 10 }} />}
        {(lowerBound !== null && lowerBound > 1 && lowerBound < yMax) && <ReferenceLine y={lowerBound} stroke={OUTLIER_COLOR} strokeDasharray="5 5" />}

        <Line
          type="monotone"
          dataKey="pickNumber"
          stroke={PICK_COLOR}
          strokeWidth={0}
          dot={(props: any) => {
            const { cx, cy, payload } = props;
            const fill = getPickHistoryDotColor(Boolean(payload.isBan), Boolean(payload.isOutlier && !(boosterPlayers && payload.isBan)));
            return (
              <circle key={`dot-${payload.pointNumber}`} cx={cx} cy={cy} r={4} fill={fill} stroke="none" />
            );
          }}
          activeDot={{ r: 6, fill: '#fff', stroke: PICK_COLOR }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
};

export default PokemonPickHistoryChartBody;