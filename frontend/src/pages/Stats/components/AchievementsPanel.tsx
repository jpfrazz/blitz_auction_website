import React, { useState } from 'react';
import type { AchievementDefinition, PlayerAchievement } from '../achievements';
import './AchievementsPanel.scss';

interface AchievementsPanelProps {
  achievements: PlayerAchievement[];
  canEdit?: boolean;
  savingIds?: Set<string>;
  editError?: string | null;
  onToggleAchievement?: (achievement: PlayerAchievement) => void;
}

export function AchievementBadgeContents({
  achievement,
  showName,
  showDescription,
}: {
  achievement: AchievementDefinition & { descriptionFooter?: string };
  showName: boolean;
  showDescription: boolean;
}) {
  return (
    <>
      <img src={`/Achievements/${achievement.icon}`} alt="" loading="lazy" />
      <span className="player-achievement-copy" hidden={!showName}>
        <span className="player-achievement-name">{achievement.name}</span>
        <span
          className={`player-achievement-description${showDescription ? ' is-visible' : ''}`}
          aria-hidden={!showDescription}
        >
          {achievement.description}
          {achievement.descriptionFooter && (
            <><br /><span>{achievement.descriptionFooter}</span></>
          )}
        </span>
      </span>
    </>
  );
}

const AchievementsPanel: React.FC<AchievementsPanelProps> = ({
  achievements,
  canEdit = false,
  savingIds = new Set(),
  editError = null,
  onToggleAchievement,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showNames, setShowNames] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const earned = achievements.filter((achievement) => achievement.earned);

  if (earned.length === 0 && !canEdit) return null;

  const toggle = (id: string) => {
    setExpandedId((current) => (current === id ? null : id));
  };

  const adminControl = canEdit ? (
    <div className="player-achievement-admin">
      <button
        type="button"
        className="player-achievement-toggle"
        aria-label="Edit player achievements"
        aria-expanded={adminOpen}
        title="Add or remove achievements"
        onClick={() => setAdminOpen((open) => !open)}
      />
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
    <div className={`player-achievements${showNames ? ' has-names' : ''}`} aria-label="Achievements">
      {earned.map((achievement) => {
        const expanded = expandedId === achievement.id;
        const showCopy = showNames || expanded;
        return (
          <button
            key={achievement.id}
            type="button"
            className={`player-achievement-badge${expanded ? ' is-expanded' : ''}${showCopy ? '' : ' is-icon-only'}`}
            aria-expanded={expanded}
            aria-label={achievement.name}
            title={achievement.name}
            onClick={() => toggle(achievement.id)}
          >
            <AchievementBadgeContents achievement={achievement} showName={showCopy} showDescription={expanded} />
          </button>
        );
      })}
      {earned.length > 0 && (
        <button
          type="button"
          className={`player-achievement-toggle${showNames ? ' is-minus' : ''}`}
          aria-label={showNames ? 'Hide achievement names' : 'Show achievement names'}
          aria-pressed={showNames}
          title={showNames ? 'Hide achievement names' : 'Show achievement names'}
          onClick={() => setShowNames((visible) => !visible)}
        />
      )}
      {adminControl}
    </div>
  );
};

export default AchievementsPanel;
