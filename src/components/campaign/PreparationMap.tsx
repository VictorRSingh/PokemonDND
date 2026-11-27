import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { FaCrosshairs, FaExclamationTriangle, FaGripVertical, FaLock, FaMountain, FaPaintBrush, FaSquare, FaTint, FaTree } from 'react-icons/fa';
import { GameButton, PokemonSprite } from '@/components/game/GameUI';
import { TrainerAvatar } from '@/components/game/GameLayout';
import { mapAxis } from '@/lib/battle-preparation';
import type { CombatAction } from '@/engine/core/persistent-combat';
import type { Terrain, TerrainMap } from '@/engine/core/tactical-prototype';
import type { EncounterState } from '@/engine/core/types';
import type { GameDataRegistry } from '@/engine/data';
import type { Member } from '@/lib/campaign-client';

const brushes = {
  normal: { label: 'Open', icon: FaSquare },
  wall: { label: 'Wall', icon: FaMountain },
  blocked: { label: 'Blocked', icon: FaLock },
  difficult: { label: 'Difficult', icon: FaTree },
  water: { label: 'Water', icon: FaTint },
  hazard: { label: 'Hazard', icon: FaExclamationTriangle },
} satisfies Record<Terrain, { label: string; icon: typeof FaSquare }>;

const brushKeys = Object.keys(brushes) as Terrain[];
const first = mapAxis[0];
const last = mapAxis[mapAxis.length - 1];
type DragStart = { actorId: string; pointerId: number; version: number; x: number; y: number; source: HTMLElement; moved: boolean };
type DragPreview = { actorId: string; x: number; y: number; tile?: string; valid: boolean };

export default function PreparationMap({ state, registry, trainerProfiles, edit, busy, send, onExport, onDone, feedback }: {
  state: EncounterState;
  registry: GameDataRegistry;
  trainerProfiles?: Record<string, Member | undefined>;
  edit?: boolean;
  busy?: boolean;
  send?: (command: CombatAction) => Promise<boolean>;
  onExport?: () => void;
  onDone?: () => void;
  feedback?: ReactNode;
}) {
  const [mode, setMode] = useState<'place' | 'paint'>('place');
  const [brush, setBrush] = useState<Terrain>('difficult');
  const [brushSize, setBrushSize] = useState(1);
  const [actorId, setActorId] = useState('');
  const [point, setPoint] = useState({ x: 0, y: 0 });
  const [x, setX] = useState('0');
  const [y, setY] = useState('0');
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const dragStart = useRef<DragStart | undefined>(undefined);
  const [drag, setDrag] = useState<DragPreview>();
  const suppressClick = useRef(false);
  const [localError, setLocalError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const instructions = useId();
  useEffect(() => {
    const element = viewport.current;
    if (!element || !edit) return;
    const measure = () => setFit(Math.floor(Math.min(element.clientWidth, element.clientHeight)));
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [edit, state.rules.battlefield]);

  function cancelDrag() {
    const active = dragStart.current;
    if (!active) return;
    dragStart.current = undefined;
    if (active.source.hasPointerCapture(active.pointerId)) active.source.releasePointerCapture(active.pointerId);
    setDrag(undefined);
  }

  useEffect(() => {
    if (dragStart.current && dragStart.current.version !== state.version) {
      cancelDrag();
      setLocalError('The battlefield changed. Start a new drag.');
    }
  }, [state.version]);

  useEffect(() => {
    if (!edit) return;
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !dragStart.current) return;
      event.preventDefault();
      event.stopPropagation();
      cancelDrag();
    }
    document.addEventListener('keydown', onEscape, true);
    return () => document.removeEventListener('keydown', onEscape, true);
  }, [edit]);

  if (state.rules.battlefield !== 'grid') return <p>This encounter uses a shared arena without a grid.</p>;

  const terrain = (state.battlefieldTerrain ?? {}) as TerrainMap;
  const occupied = new Map<string, EncounterState['combatants'][number]>();
  for (const combatant of state.combatants) {
    if (!combatant.position || (combatant.kind === 'pokemon' && combatant.deployment === 'recalled')) continue;
    occupied.set(`${combatant.position.x},${combatant.position.y}`, combatant);
  }
  const selected = state.combatants.find(combatant => combatant.id === actorId);
  const locked = !!busy || saving;
  const side = (combatant: EncounterState['combatants'][number]) => combatant.sideId === 'side-1' ? 'Opponent' : 'Ally';
  function portrait(combatant: EncounterState['combatants'][number]) {
    if (combatant.kind === 'trainer') return <TrainerAvatar image={trainerProfiles?.[combatant.id]?.image} name={combatant.name} />;
    const species = registry.getSpecies(combatant.pokemon.speciesId);
    return species ? <PokemonSprite number={species.number} name={species.name} /> : <span className="game-ball" aria-hidden="true" />;
  }
  function select(combatant: EncounterState['combatants'][number]) {
    setMode('place');
    setActorId(combatant.id);
    setLocalError('');
    if (combatant.position && mapAxis.includes(combatant.position.x) && mapAxis.includes(combatant.position.y)) {
      setCoordinates(combatant.position.x, combatant.position.y);
    }
  }
  function setCoordinates(tileX: number, tileY: number) {
    setPoint({ x: tileX, y: tileY });
    setX(String(tileX));
    setY(String(tileY));
  }

  function beginDrag(event: PointerEvent<HTMLElement>, id: string) {
    if (mode !== 'place' || !send || locked || pending.current || dragStart.current || !event.isPrimary || event.button !== 0) return;
    dragStart.current = {
      actorId: id, pointerId: event.pointerId, version: state.version, source: event.currentTarget,
      x: event.clientX, y: event.clientY, moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function destination(event: PointerEvent, id: string) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>('[data-tile]');
    const tile = target && grid.current?.contains(target) ? target.dataset.tile : undefined;
    const actor = state.combatants.find(combatant => combatant.id === id);
    const occupant = tile ? occupied.get(tile) : undefined;
    const ground = tile ? terrain[tile] : undefined;
    const original = actor?.position && [actor.position.x, actor.position.y].join(',');
    return { tile, valid: !!(tile && actor && tile !== original && !occupant && ground !== 'wall' && ground !== 'blocked') };
  }

  function moveDrag(event: PointerEvent) {
    const active = dragStart.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (!active.moved) {
      if (Math.hypot(event.clientX - active.x, event.clientY - active.y) < 6) return;
      active.moved = true;
      suppressClick.current = true;
    }
    setDrag({ actorId: active.actorId, x: event.clientX, y: event.clientY, ...destination(event, active.actorId) });
  }

  function finishDrag(event: PointerEvent) {
    const active = dragStart.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const drop = destination(event, active.actorId);
    cancelDrag();
    if (!active.moved || mode !== 'place' || !drop.tile || active.version !== state.version) return;
    setActorId(active.actorId);
    if (!drop.valid) {
      const actor = state.combatants.find(combatant => combatant.id === active.actorId);
      if (!actor?.position || drop.tile !== [actor.position.x, actor.position.y].join(',')) {
        setLocalError('Choose an empty, passable destination.');
      }
      return;
    }
    const [tileX, tileY] = drop.tile.split(',').map(Number);
    void applyTile(tileX, tileY, false, active.actorId);
  }

  async function applyTile(tileX: number, tileY: number, fromGrid = false, movingId = actorId) {
    if (!send || locked || pending.current) return;
    if (!mapAxis.includes(tileX) || !mapAxis.includes(tileY)) {
      setLocalError('Enter X and Y from −30 to 40 ft in 5 ft steps.');
      return;
    }
    setCoordinates(tileX, tileY);
    setLocalError('');
    let command: CombatAction;
    if (mode === 'place') {
      const occupant = occupied.get(`${tileX},${tileY}`);
      if (fromGrid && occupant) { select(occupant); return; }
      const moving = state.combatants.find(combatant => combatant.id === movingId);
      if (!moving) { setLocalError('Select a combatant first.'); return; }
      if (moving.position?.x === tileX && moving.position.y === tileY && moving.position.elevation === 0) return;
      command = { action: 'place', actorId: moving.id, position: { x: tileX, y: tileY, elevation: 0 } };
    } else {
      const next = { ...terrain };
      let changed = false;
      for (let dy = 0; dy < brushSize; dy++) {
        for (let dx = 0; dx < brushSize; dx++) {
          const targetX = tileX + dx * 5;
          const targetY = tileY + dy * 5;
          if (!mapAxis.includes(targetX) || !mapAxis.includes(targetY)) continue;
          const key = `${targetX},${targetY}`;
          if ((terrain[key] ?? 'normal') === brush) continue;
          if (brush === 'normal') delete next[key];
          else next[key] = brush;
          changed = true;
        }
      }
      if (!changed) return;
      command = { action: 'map', terrain: next };
    }
    pending.current = true;
    setSaving(true);
    try {
      if (!await send(command)) setLocalError('Change not saved. The board shows the latest confirmed state.');
    } catch {
      setLocalError('Change not saved. The board shows the latest confirmed state.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const reserves = state.combatants.filter(actor => actor.kind === 'pokemon' && actor.deployment === 'recalled');
  const allies = state.combatants.filter(actor => actor.sideId !== 'side-1' && !reserves.includes(actor));
  const opponents = state.combatants.filter(actor => actor.sideId === 'side-1' && !reserves.includes(actor));
  function label(actor: EncounterState['combatants'][number]) {
    const matching = state.combatants.filter(other => other.sideId === actor.sideId && other.name === actor.name);
    return matching.length === 1 ? actor.name : actor.name + ' #' + (matching.indexOf(actor) + 1);
  }
  function card(combatant: EncounterState['combatants'][number]) {
    return <button type="button" key={combatant.id} className="prep-tool-card" title={label(combatant)}
      aria-pressed={(drag?.actorId ?? actorId) === combatant.id} disabled={locked} onClick={() => select(combatant)}
      onPointerDown={event => {
        if (event.pointerType !== 'touch' || (event.target instanceof Element && event.target.closest('.prep-drag-handle'))) beginDrag(event, combatant.id);
      }}>
      <span className="prep-tool-portrait" aria-hidden="true">{portrait(combatant)}</span>
      <span className="prep-card-name"><strong>{label(combatant)}</strong><small>{side(combatant)}</small></span>
      <span className="prep-drag-handle" title="Drag onto the battlefield"><FaGripVertical role="img" aria-label="Drag handle" /></span>
    </button>;
  }
  const dragged = state.combatants.find(actor => actor.id === drag?.actorId);

  return <div className={edit ? 'prep-editor' : undefined}
    onPointerDownCapture={() => { if (!dragStart.current) suppressClick.current = false; }}
    onDragStart={event => event.preventDefault()}
    onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={event => { if (dragStart.current?.pointerId === event.pointerId) cancelDrag(); }}
    onLostPointerCapture={event => { if (dragStart.current?.pointerId === event.pointerId) cancelDrag(); }}
    onClickCapture={event => {
      if (!suppressClick.current || (event.detail === 0 && !(event.nativeEvent instanceof PointerEvent && event.nativeEvent.pointerType))) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    }}>
    <div className={edit ? 'prep-editor-body' : undefined}>
      {!edit && <p className="prep-muted">15 × 15 grid · 5 ft per square · {state.rules.trainerParticipation ? 'Trainers participate' : 'Trainers spectate'}</p>}
      {edit && <div className="prep-editor-tools">
        <div className="prep-controls" aria-label="Editing mode" role="group">
          <GameButton variant={mode === 'place' ? 'primary' : 'secondary'} aria-pressed={mode === 'place'} disabled={locked} onClick={() => { cancelDrag(); setMode('place'); setLocalError(''); }}>
            <FaCrosshairs aria-hidden="true" />Place Combatants
          </GameButton>
          <GameButton variant={mode === 'paint' ? 'primary' : 'secondary'} aria-pressed={mode === 'paint'} disabled={locked} onClick={() => { cancelDrag(); setMode('paint'); setLocalError(''); }}>
            <FaPaintBrush aria-hidden="true" />Paint Terrain
          </GameButton>
        </div>
        <p id={instructions} className="prep-muted">{mode === 'place'
          ? selected ? `Select an empty tile to move ${selected.name}, or select another token.` : 'Select a combatant card or token, then select an empty destination, or drag it there.'
          : `${brushes[brush].label} brush selected. Select a tile to paint.`} Valid changes save immediately.</p>
        {mode === 'place' ? <div className="prep-tool-rail" role="group" aria-label="Combatants">
          {!state.combatants.length && <p>Add a combatant to assign starting positions.</p>}
          {allies.length > 0 && <section><h3>Allies</h3><div>{allies.map(card)}</div></section>}
          {opponents.length > 0 && <section><h3>Opponents</h3><div>{opponents.map(card)}</div></section>}
          {reserves.length > 0 && <details><summary>Reserves ({reserves.length})</summary><div>{reserves.map(card)}</div></details>}
        </div> : <>
          <div className="prep-tool-rail" role="group" aria-label="Terrain brushes">
            {brushKeys.map(value => { const Icon = brushes[value].icon; return <button key={value} type="button"
              className="prep-tool-card" aria-pressed={value === brush} disabled={locked}
              onClick={() => { setBrush(value); setLocalError(''); }}>
              <span className="prep-terrain-swatch" data-terrain={value}><Icon aria-hidden="true" /></span>{brushes[value].label}
            </button>; })}
          </div>
          <div className="prep-controls prep-brush-size" role="group" aria-label="Brush size"><span>Brush size</span>
            {[1, 2, 3].map(size => <GameButton key={size} aria-pressed={size === brushSize} disabled={locked}
              variant={size === brushSize ? 'primary' : 'secondary'} onClick={() => setBrushSize(size)}>{size}×{size}</GameButton>)}
          </div>
        </>}
      </div>}
      <div className={edit ? "prep-editor-board" : undefined}>
        {edit && <div className="prep-controls prep-view-tools" role="group" aria-label="Map view">
          <GameButton variant="secondary" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .5))}>-</GameButton>
          <GameButton variant="secondary" aria-pressed={zoom === 1} onClick={() => { setZoom(1); viewport.current?.scrollTo(0, 0); }}>Fit to View</GameButton>
          <GameButton variant="secondary" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(value => Math.min(3, value + .5))}>+</GameButton>
          <span className="prep-muted">15 &times; 15 &middot; 5 ft &middot; {point.x}, {point.y} ft</span>
        </div>}
        {edit && <div className="prep-map-feedback">
          {saving && !busy && <p role="status">Saving…</p>}
          {localError && <p role="alert">{localError}</p>}{feedback}
        </div>}
        <div ref={viewport} className={edit ? 'prep-map-viewport' : undefined}>
          <div ref={grid} className="prep-map" style={edit ? { width: fit * zoom, margin: "auto" } : undefined} role="group" aria-label="Battlefield terrain and starting positions"
            aria-describedby={edit ? instructions : undefined}>
            {mapAxis.flatMap(tileY => mapAxis.map(tileX => {
              const key = `${tileX},${tileY}`;
              const ground = terrain[key] ?? 'normal';
              const combatant = occupied.get(key);
              const name = combatant ? `${brushes[ground].label}, ${side(combatant)}: ${label(combatant)}` : brushes[ground].label;
              const token = combatant && <span className="prep-map-token" data-side={side(combatant)}
                data-active={edit && combatant.id === (drag?.actorId ?? actorId)} aria-hidden="true">{portrait(combatant)}</span>;
              const isCurrent = point.x === tileX && point.y === tileY;
              return edit ? <button key={key} type="button" title={`${key} ft · ${name}`} aria-label={`${key} ft: ${name}`}
                data-tile={key} data-terrain={ground} data-selected={isCurrent}
                data-drop={drag?.tile === key ? drag.valid ? "valid" : "invalid" : undefined}
                data-draggable={!!combatant && mode === "place"}
                onPointerDown={event => { if (combatant) beginDrag(event, combatant.id); }} tabIndex={isCurrent ? 0 : -1} aria-disabled={locked}
                onClick={() => void applyTile(tileX, tileY, true)} onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    if (!event.repeat) void applyTile(tileX, tileY, true);
                    return;
                  }
                  const offset = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key];
                  if (!offset) return;
                  event.preventDefault();
                  const newX = Math.min(last, Math.max(first, tileX + offset[0]));
                  const newY = Math.min(last, Math.max(first, tileY + offset[1]));
                  setCoordinates(newX, newY);
                  grid.current?.querySelector<HTMLButtonElement>(`[data-tile="${newX},${newY}"]`)?.focus();
                }}>{token}</button>
                : <span key={key} title={name} data-terrain={ground}>{token}</span>;
            }))}
          </div>
        </div>
        <div className="prep-map-legend">
          <span className="prep-legend-ring" data-side="Ally">Ally</span><span className="prep-legend-ring" data-side="Opponent">Opponent</span>
          {edit && <span className="prep-legend-ring" data-side="Selected">Selected</span>}
          {brushKeys.map(value => <span key={value}><i className="prep-terrain-swatch" data-terrain={value} />{brushes[value].label}</span>)}
        </div>
      </div>
    </div>
    {edit && <footer className="prep-map-footer"><details className="prep-map-advanced">
      <summary>Advanced Controls</summary>
      <form className="prep-controls" onSubmit={event => {
        event.preventDefault();
        void applyTile(x.trim() ? Number(x) : NaN, y.trim() ? Number(y) : NaN);
      }}>
        <label>X (ft)<input className="game-field" type="number" min={first} max={last} step={5} required value={x} onChange={event => setX(event.target.value)} /></label>
        <label>Y (ft)<input className="game-field" type="number" min={first} max={last} step={5} required value={y} onChange={event => setY(event.target.value)} /></label>
        <GameButton type="submit" disabled={locked}>Apply at coordinates</GameButton>
      </form>
    </details>
      {onExport && <GameButton variant="secondary" onClick={onExport}>Export Map</GameButton>}
      {onDone && <GameButton onClick={onDone}>Done</GameButton>}
    </footer>}
    {drag && dragged && <div className="prep-drag-preview" aria-hidden="true" style={{ left: drag.x, top: drag.y }}>
      <span className="prep-tool-portrait">{portrait(dragged)}</span><strong>{label(dragged)}</strong>
    </div>}
  </div>;
}
