import React from 'react';
import { ArrowDown, ArrowUp, ExternalLink } from 'lucide-react';
import { formatPhp } from '../utils/fuelCalculations';

export function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export const SourceLink: React.FC<{ href: string; className?: string; children: React.ReactNode }> = ({
  href,
  className = 'text-link',
  children,
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className={`inline-flex items-center gap-1 min-h-7 underline underline-offset-2 hover:decoration-2 ${className}`}
  >
    {children}
    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    <span className="sr-only">(opens in a new tab)</span>
  </a>
);

/** Arrow + word + amount, so the meaning never depends on color alone. */
export const Change: React.FC<{ amount: number; onBoard?: boolean; upTo?: boolean; children?: React.ReactNode }> = ({
  amount,
  onBoard,
  upTo,
  children,
}) => {
  const up = amount > 0;
  const Arrow = up ? ArrowUp : ArrowDown;
  const color = onBoard ? (up ? 'text-board-up' : 'text-board-down') : up ? 'text-up' : 'text-down';
  return (
    <span className={`inline-flex items-center gap-1 align-bottom font-semibold ${color}`}>
      <Arrow className="w-4 h-4 shrink-0" strokeWidth={3} aria-hidden="true" />
      <span className="num">
        {up ? 'Up' : 'Down'} {upTo && 'as much as '}
        {formatPhp(Math.abs(amount))}
        {children}
      </span>
    </span>
  );
};
