import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ACHIEVEMENT_DEFINITIONS, type PlayerAchievement } from '../achievements';
import AchievementsPanel from './AchievementsPanel';

const achievements: PlayerAchievement[] = [
  {
    id: 'early-bird',
    name: 'Early Bird',
    description: 'Have a race from March or April 2026',
    icon: 'EarlyBird.png',
    earned: true,
    manuallySet: false,
  },
  {
    id: 'blitz-legend',
    name: 'Blitz Legend',
    description: 'Beat the game 100 times',
    icon: 'BlitzLegend.png',
    earned: false,
    manuallySet: false,
  },
];

describe('AchievementsPanel', () => {
  it('shows only earned achievements as icon-only buttons by default', () => {
    render(<AchievementsPanel achievements={achievements} />);

    const badge = screen.getByRole('button', { name: 'Early Bird' });
    expect(badge.classList.contains('is-icon-only')).toBe(true);
    expect(badge.querySelector('.player-achievement-copy')?.hasAttribute('hidden')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Blitz Legend' })).toBeNull();
    expect(document.querySelector('img')?.getAttribute('src')).toBe('/Achievements/EarlyBird.png');
  });

  it('toggles all badge names without opening their descriptions', () => {
    render(<AchievementsPanel achievements={achievements.map((achievement) => ({ ...achievement, earned: true }))} />);
    const badges = screen.getAllByRole('button', { name: /Early Bird|Blitz Legend/ });
    const toggle = screen.getByRole('button', { name: 'Show achievement names' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    badges.forEach((badge) => {
      expect(badge.classList.contains('is-icon-only')).toBe(false);
      expect(badge.getAttribute('aria-expanded')).toBe('false');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Hide achievement names' }));
    badges.forEach((badge) => expect(badge.classList.contains('is-icon-only')).toBe(true));
  });

  it('expands and collapses the description when the badge is clicked', () => {
    render(<AchievementsPanel achievements={achievements} />);
    const badge = screen.getByRole('button', { name: 'Early Bird' });

    const description = screen.getByText('Have a race from March or April 2026');
    expect(description.getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(badge);
    expect(description.classList.contains('is-visible')).toBe(true);
    expect(badge.classList.contains('is-icon-only')).toBe(false);
    expect(description.getAttribute('aria-hidden')).toBe('false');
    expect(badge.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(badge);
    expect(description.classList.contains('is-visible')).toBe(false);
    expect(badge.classList.contains('is-icon-only')).toBe(true);
    expect(description.getAttribute('aria-hidden')).toBe('true');
    expect(badge.getAttribute('aria-expanded')).toBe('false');
  });

  it('renders nothing when no achievements are earned', () => {
    const { container } = render(
      <AchievementsPanel achievements={achievements.map((achievement) => ({ ...achievement, earned: false }))} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('allows only one badge to be expanded at a time', () => {
    const twoEarned = achievements.map((achievement) => ({ ...achievement, earned: true }));
    render(<AchievementsPanel achievements={twoEarned} />);
    const first = screen.getByRole('button', { name: 'Early Bird' });
    const second = screen.getByRole('button', { name: 'Blitz Legend' });

    fireEvent.click(first);
    expect(first.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(second);
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(first.classList.contains('is-icon-only')).toBe(true);
    expect(second.getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps badge order and elements when a description expands', () => {
    const manyEarned = Array.from({ length: 8 }, (_, index) => ({
      ...achievements[0],
      id: `achievement-${index}`,
      name: `Achievement ${index}`,
    }));
    render(<AchievementsPanel achievements={manyEarned} canEdit />);
    const badges = screen.getAllByRole('button');

    fireEvent.click(badges[0]);

    expect(screen.getAllByRole('button')).toEqual(badges);
    expect(badges[0].getAttribute('aria-expanded')).toBe('true');
    expect(badges[8].getAttribute('aria-label')).toBe('Show achievement names');
    expect(badges[9].getAttribute('aria-label')).toBe('Edit player achievements');
  });

  it('lets an admin add and remove achievements', () => {
    const onToggle = jest.fn();
    render(
      <AchievementsPanel
        achievements={achievements}
        canEdit
        onToggleAchievement={onToggle}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit player achievements' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Blitz Legend' }));
    expect(onToggle).toHaveBeenCalledWith(achievements[1]);
    expect(screen.getByRole('button', { name: 'Remove Early Bird' })).toBeTruthy();
  });

  it('offers the newest achievements in the admin menu with their icons', () => {
    const unearned = ACHIEVEMENT_DEFINITIONS.map((achievement) => ({
      ...achievement,
      earned: false,
      manuallySet: false,
    }));
    render(
      <AchievementsPanel
        achievements={unearned}
        canEdit
        onToggleAchievement={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit player achievements' }));
    expect(screen.getByRole('button', { name: 'Add 10+ Club' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add True Love' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Impatient' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Who Are You?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Old Faithful' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Pokémon Professor' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Old Head' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Deathless' })).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/10+.png"]')).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/TrueLove.png"]')).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/Impatient.png"]')).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/WhoAreYou.png"]')).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/OldFaithful.png"]')).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/PokemonProfessor.png"]')).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/OldHead.png"]')).toBeTruthy();
    expect(document.querySelector('img[src="/Achievements/Deathless.png"]')).toBeTruthy();
  });
});
