import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PlayerAchievement } from '../achievements';
import './AchievementsPanel.scss';

interface AchievementsPanelProps {
  achievements: PlayerAchievement[];
  canEdit?: boolean;
  savingIds?: Set<string>;
  editError?: string | null;
  onToggleAchievement?: (achievement: PlayerAchievement) => void;
}

const MAX_ACHIEVEMENTS_PER_ROW = 6;

const AchievementsPanel: React.FC<AchievementsPanelProps> = ({
  achievements,
  canEdit = false,
  savingIds = new Set(),
  editError = null,
  onToggleAchievement,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [perRow, setPerRow] = useState(MAX_ACHIEVEMENTS_PER_ROW);
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const adminMeasureRef = useRef<HTMLDivElement>(null);
  const earned = useMemo(() => achievements.filter((achievement) => achievement.earned), [achievements]);

  // Pick the largest number of collapsed badges that fits the available width.
  // The hidden probe row always measures the collapsed size, so expanding a
  // badge never changes how badges are grouped into rows.
  useLayoutEffect(() => {
    const container = containerRef.current;
    const measureRow = measureRef.current;
    if (!container || !measureRow || earned.length === 0) return;

    const probes = Array.from(measureRow.querySelectorAll<HTMLElement>('.player-achievement-badge-measure'));
    if (probes.length !== earned.length) return;

    const update = () => {
      const available = container.clientWidth || container.getBoundingClientRect().width;
      if (!available) return; // Not laid out yet (e.g. in tests); keep the default.

      const widths = probes
        .map((probe) => probe.getBoundingClientRect().width)
        .filter((width) => width > 0);
      if (widths.length !== earned.length) return;

      const rowStyle = getComputedStyle(measureRow);
      const gap = parseFloat(rowStyle.columnGap || rowStyle.gap || '0') || 0;
      const adminWidth = canEdit ? adminMeasureRef.current?.getBoundingClientRect().width ?? 0 : 0;
      const widestFirst = [...widths].sort((a, b) => b - a);
      const rowWidth = (badgeWidths: number[]) =>
        badgeWidths.reduce((total, width) => total + width, 0) + gap * Math.max(0, badgeWidths.length - 1);

      let columns = 1;
      for (let count = 2; count <= MAX_ACHIEVEMENTS_PER_ROW; count += 1) {
        if (rowWidth(widestFirst.slice(0, count)) > available) break;
        columns = count;
      }

      // The "+" control only sits on the last row, so only that row has to
      // make room for it.
      if (adminWidth > 0) {
        const lastRowTooWide = () => {
          const lastCount = earned.length % columns || columns;
          return rowWidth(widths.slice(-lastCount)) + gap + adminWidth > available;
        };
        while (columns > 1 && lastRowTooWide()) columns -= 1;
      }

      setPerRow((current) => (current === columns ? current : columns));
    };

    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(container);
    // Root font-size (page zoom) can change badge widths without changing the
    // container box, so watch a probe too.
    observer?.observe(probes[0]);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [earned, canEdit]);

  if (earned.length === 0 && !canEdit) return null;

  const toggle = (id: string) => {
    setExpandedId((current) => (current === id ? null : id));
  };

  const earnedRows: PlayerAchievement[][] = [];
  for (let index = 0; index < earned.length; index += perRow) {
    earnedRows.push(earned.slice(index, index + perRow));
  }

  const adminControl = canEdit ? (
    <div className="player-achievement-admin">
      <button
        type="button"
        className="player-achievement-admin-toggle"
        aria-label="Edit player achievements"
        aria-expanded={adminOpen}
        title="Add or remove achievements"
        onClick={() => setAdminOpen((open) => !open)}
      >
        +
      </button>
      {adminOpen && (
        <div className="player-achievement-admin-menu">
          <div className="player-achievement-admin-heading">Manually set achievements</div>
          {achievements.map((achievement) => {
            const saving = savingIds.has(achievement.id);
            return (
              <button
                key={achievement.id}
                type="button"
                className={`player-achievement-admin-option${achievement.earned ? ' is-earned' : ''}`}
                aria-label={`${achievement.earned ? 'Remove' : 'Add'} ${achievement.name}`}
                disabled={saving || !onToggleAchievement}
                title={achievement.manuallySet ? 'Manually set' : undefined}
                onClick={() => onToggleAchievement?.(achievement)}
              >
                <img src={`/Achievements/${achievement.icon}`} alt="" />
                <span>{achievement.name}</span>
                <span className="player-achievement-admin-action">
                  {saving ? '…' : achievement.earned ? '−' : '+'}
                </span>
              </button>
            );
          })}
          {editError && (
            <div className="player-achievement-admin-error" role="alert">{editError}</div>
          )}
        </div>
      )}
    </div>
  ) : null;

  return (
    <div className="player-achievements" aria-label="Achievements" ref={containerRef}>
      {earnedRows.length === 0 ? (
        <div className="player-achievement-row">{adminControl}</div>
      ) : (
        earnedRows.map((row, rowIndex) => (
          <div className="player-achievement-row" key={row.map((item) => item.id).join('-')}>
            {row.map((achievement) => {
              const expanded = expandedId === achievement.id;
              return (
                <div className="player-achievement" key={achievement.id}>
                  <button
                    type="button"
                    className={`player-achievement-badge${expanded ? ' is-expanded' : ''}`}
                    aria-expanded={expanded}
                    aria-label={achievement.name}
                    title={achievement.name}
                    onClick={() => toggle(achievement.id)}
                  >
                    <img src={`/Achievements/${achievement.icon}`} alt="" />
                    <span className="player-achievement-copy">
                      <span className="player-achievement-name">{achievement.name}</span>
                      <span
                        className={`player-achievement-description${expanded ? ' is-visible' : ''}`}
                        aria-hidden={!expanded}
                      >
                        {achievement.description}
                        {achievement.descriptionFooter && (
                          <><br /><span>{achievement.descriptionFooter}</span></>
                        )}
                      </span>
                    </span>
                  </button>
                </div>
              );
            })}
            {rowIndex === earnedRows.length - 1 && adminControl}
          </div>
        ))
      )}
      <div className="player-achievements-measure" aria-hidden="true" ref={measureRef}>
        {earned.map((achievement) => (
          <div
            className="player-achievement-badge player-achievement-badge-measure"
            key={achievement.id}
          >
            <img src={`/Achievements/${achievement.icon}`} alt="" />
            <span className="player-achievement-copy">
              <span className="player-achievement-name">{achievement.name}</span>
            </span>
          </div>
        ))}
        {canEdit && (
          <div className="player-achievement-admin player-achievement-admin-measure" ref={adminMeasureRef}>
            <span className="player-achievement-admin-toggle">+</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default AchievementsPanel;
