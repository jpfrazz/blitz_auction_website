import React from 'react';

interface PoolCollapseToggleProps {
  collapsed: boolean;
  onToggle: () => void;
  controls?: string;
  label?: string;
}

export default function PoolCollapseToggle({
  collapsed,
  onToggle,
  controls,
  label = 'pool',
}: PoolCollapseToggleProps) {
  const title = `${collapsed ? 'Expand' : 'Collapse'} ${label}`;

  return (
    <button
      type="button"
      className="one-v-one-pool-collapse-toggle"
      onClick={onToggle}
      title={title}
      aria-label={title}
      aria-expanded={!collapsed}
      aria-controls={controls}
    >
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <polyline
          points={collapsed ? '6 9 12 15 18 9' : '6 15 12 9 18 15'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
