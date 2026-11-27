import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { FaCompass } from 'react-icons/fa';

type Variant = 'primary' | 'secondary';
function buttonClass(variant: Variant, className = '') {
  return `game-button game-button--${variant} ${className}`;
}

export function GameButton({ variant = 'primary', className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function GameLink({ href, variant = 'primary', className, children }: { href: string; variant?: Variant; className?: string; children: ReactNode }) {
  return <Link href={href} className={buttonClass(variant, className)}>{children}</Link>;
}

export function GameCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`game-card ${className}`}>{children}</section>;
}

export function GameBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'amber' }) {
  return <span className={`game-badge game-badge--${tone}`}>{children}</span>;
}

export function PokemonSprite({ number, name }: { number: number; name: string }) {
  return <span className="game-sprite" title={name}>
    <span className="game-ball" aria-hidden="true" />
    <img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${number}.png`} alt={name} loading="lazy" onError={event => { event.currentTarget.style.opacity = '0'; }} />
  </span>;
}

export function GameEmptyState({ title, children }: { title: string; children: ReactNode }) {
  return <GameCard className="game-empty"><FaCompass aria-hidden="true" /><h2>{title}</h2>{children}</GameCard>;
}

export function GameLoadingState({ children }: { children: ReactNode }) {
  return <p className="game-loading" role="status"><span className="game-ball" aria-hidden="true" />{children}</p>;
}
