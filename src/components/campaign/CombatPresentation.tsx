import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { PokemonSprite } from '@/components/game/GameUI';
import { TrainerAvatar } from '@/components/game/GameLayout';
import {barrierBonus,concentrating,concentrationMoves,tailwindActive,growthSides} from '@/engine/core/concentration';
import {stringPenalty,stringsRestrained} from '@/engine/core/advanced-modifiers';
import type { EncounterState, Position } from '@/engine/core/types';
import type { GameDataRegistry } from '@/engine/data';

type Actor = EncounterState['combatants'][number];

export function CombatPortrait({ actor, registry, trainerImage }: { actor: Actor; registry: GameDataRegistry; trainerImage?: string | null }) {
  if (actor.kind === 'trainer') return <TrainerAvatar name={actor.name} image={trainerImage} />;
  const species = registry.getSpecies(actor.pokemon.speciesId);
  return species ? <PokemonSprite number={species.number} name={actor.name} /> : <span className="game-ball" aria-hidden="true" />;
}

export function CombatHealth({ actor }: { actor: Actor }) {
  return <progress aria-label={actor.name + ' health'} value={actor.currentHP} max={Math.max(1, actor.maximumHP)} />;
}

export function CombatConditions({ actor,state }: { actor: Actor;state?:EncounterState }) {
  const moveTimeline = actor.kind === 'pokemon' ? actor.modifiers?.flatMap(modifier => {
    if (modifier.kind === 'move-charge' && modifier.moveId === 'doom-desire' && modifier.targetId) {
      const target = state?.combatants.find(candidate => candidate.id === modifier.targetId);
      return [`Doom Desire queued for ${target?.name ?? 'its target'} · start of round ${modifier.appliedRound ?? modifier.expiresRound - 1}`];
    }
    if (modifier.kind === 'move-charge' && modifier.moveId) {
      const label = modifier.moveId.split('-').map(word => word[0]?.toUpperCase() + word.slice(1)).join(' ');
      return [modifier.amount === 1 ? `${label} ready to release` : `${label} charging`];
    }
    if (modifier.kind === 'wish') return [`Wish pending · heals ${state?.combatants.find(candidate => candidate.id === modifier.targetId)?.name ?? 'its target'} at end of next turn`];
    return [];
  }) : [];
  const conditions = [
    ...(actor.kind === 'pokemon' ? [actor.nonvolatile?.kind, ...actor.volatile.map(condition => condition.kind)] : []),
    ...(barrierBonus(actor,state)&&!concentrating(actor,'barrier')?['Barrier (+2 AC)']:[]),
    ...(tailwindActive(actor,state)&&!concentrating(actor,'tailwind')?['Tailwind (2x speed)']:[]),
    ...(growthSides(actor,state)?['Growth (+d'+growthSides(actor,state)+')']:[]),
    ...(stringPenalty(actor)?['String Shot (-'+stringPenalty(actor)+' ft)'+(stringsRestrained(actor)?' / Restrained':'')]:[]),
    ...actor.modifiers?.filter(modifier=>!['string-shot','move-charge','wish'].includes(modifier.kind)).map(modifier => concentrationMoves.some(k=>k===modifier.kind)?modifier.kind.split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ')+' (Concentration)':modifier.kind==='acupressure'?'Acupressure ('+(['','Attack +1','Damage +2','Temporary HP','Saves +1','Critical range +1','AC +1'][modifier.amount??0]??'Boost')+')':modifier.kind==='power-trick'?'Power Trick (AC / '+modifier.ability?.toUpperCase()+')':modifier.kind==='work-up'?'Work Up (+2 attack)':modifier.kind==='harden'?'Harden (-'+(modifier.amount??0)+' damage)':modifier.kind.split('-').map(word=>word[0].toUpperCase()+word.slice(1)).join(' ')) ?? [],
    ...(moveTimeline ?? []),
    actor.dodging ? 'Dodging' : undefined,
  ].filter(Boolean);
  return conditions.length ? <small title={conditions.join(', ')}>{conditions.join(', ')}</small> : null;
}

export function CombatPanel({ title, onClose, children, className = '' }: {
  title: string; onClose: () => void; children: ReactNode; className?: string;
}) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    close.current?.focus();
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  return <section className={'combat-panel ' + className} role="region" aria-label={title}>
    <header><h2>{title}</h2><button type="button" ref={close} onClick={onClose}>Close</button></header>
    {children}
  </section>;
}

type Hover = { x: number; y: number; key?: string };
type Grab = { pointerId: number; version: number; source: HTMLButtonElement; x: number; y: number; moved: boolean };

export function useCombatDrag(version: number, enabled: boolean, onDrop: (position: Position) => void, onStale: () => void) {
  const [drag, setDrag] = useState<Hover>();
  const grab = useRef<Grab | undefined>(undefined);
  const suppressClick = useRef(false);
  function cancel() {
    const active = grab.current;
    if (!active) return false;
    grab.current = undefined;
    if (active.source.hasPointerCapture(active.pointerId)) active.source.releasePointerCapture(active.pointerId);
    setDrag(undefined);
    return true;
  }
  useEffect(() => {
    if (grab.current && (grab.current.version !== version || !enabled)) {
      cancel();
      onStale();
    }
  }, [version, enabled, onStale]);
  function tileAt(event: PointerEvent) {
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>('[data-combat-position]');
    return cell && event.currentTarget.contains(cell) ? cell : undefined;
  }
  return {
    drag, cancel,
    begin(event: PointerEvent<HTMLButtonElement>) {
      if (!enabled || !event.isPrimary || event.button !== 0) return;
      const source = event.currentTarget;
      grab.current = { pointerId: event.pointerId, version, source, x: event.clientX, y: event.clientY, moved: false };
      source.setPointerCapture(event.pointerId);
    },
    board: {
      onPointerDownCapture() { if (!grab.current) suppressClick.current = false; },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        const active = grab.current;
        if (!active || active.pointerId !== event.pointerId) return;
        if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 7) return;
        active.moved = true;
        suppressClick.current = true;
        setDrag({ x: event.clientX, y: event.clientY, key: tileAt(event)?.dataset.combatPosition });
      },
      onPointerUp(event: PointerEvent<HTMLDivElement>) {
        const active = grab.current;
        if (!active || active.pointerId !== event.pointerId) return;
        const target = tileAt(event);
        cancel();
        if (!active.moved || !enabled || active.version !== version || !target || target === active.source || target.dataset.reachable !== 'true') return;
        const [x, y, elevation] = target.dataset.combatPosition!.split(',').map(Number);
        onDrop({ x, y, elevation });
      },
      onPointerCancel(event: PointerEvent<HTMLDivElement>) { if (grab.current?.pointerId === event.pointerId) cancel(); },
      onLostPointerCapture(event: PointerEvent<HTMLDivElement>) { if (grab.current?.pointerId === event.pointerId) cancel(); },
      onDragStart(event: React.DragEvent) { event.preventDefault(); },
      onClickCapture(event: React.MouseEvent) {
        if (!suppressClick.current || !((event.nativeEvent instanceof PointerEvent && event.nativeEvent.pointerType) || event.detail)) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
