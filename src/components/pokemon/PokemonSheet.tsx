import { useEffect, useId, useState, type ReactNode } from 'react';
import { FaBookOpen, FaBolt, FaHeart, FaShieldAlt } from 'react-icons/fa';
import { GameBadge, PokemonSprite } from '@/components/game/GameUI';
import { getAbilityModifier } from '@/engine/core/ability-scores';
import { defaultAbilityEffects } from '@/engine/core/ability-effects';
import { supportedBattleMoves } from '@/engine/core/battle';
import { createGameDataRegistry, type GameDataRegistry } from '@/engine/data/registry';
import { canonicalId, moveId } from '@/engine/data/normalize/pokemon';
import { ABILITY_KEYS } from '@/engine/data/types';
import { collectionHp, selectPokemon, type SheetPokemon } from '@/lib/collection-sheet';

const tabs = ['Overview', 'Stats', 'Moves', 'Abilities'] as const;
const icons = [FaBookOpen, FaShieldAlt, FaBolt, FaHeart];
const abilityNames = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
let registryRequest: Promise<GameDataRegistry> | undefined;
function loadRegistry() {
  return registryRequest ??= Promise.all(['pokemon_master_list', 'move_list', 'nature_list'].map(async name => {
    const response = await fetch(`/data/${name}.json`);
    if (!response.ok) throw new Error('Game reference unavailable');
    return response.json();
  })).then(([species, moves, natures]) => createGameDataRegistry(species, moves, natures)).catch(error => {
    registryRequest = undefined;
    throw error;
  });
}

const displayName = (pokemon: SheetPokemon) => pokemon.data.given_name?.trim() || pokemon.name;
const levelOf = (pokemon: SheetPokemon) => pokemon.data.current_level ?? pokemon.data.level;

export function PokemonHealthBar({ pokemon }: { pokemon: SheetPokemon }) {
  const { current, max } = collectionHp(pokemon);
  if (!Number.isFinite(current) || !Number.isFinite(max)) return null;
  return <span className="sheet-health">
    <span><strong>{current === 0 ? 'Fainted' : 'HP'}</strong><span>{current} / {max}</span></span>
    <progress aria-label={`Health for ${displayName(pokemon)}`} value={Math.max(0, current)} max={Math.max(1, max)} />
  </span>;
}

function Facts({ fields }: { fields: [string, ReactNode][] }) {
  const visible = fields.filter(([, value]) => value !== undefined && value !== null && value !== '');
  return visible.length ? <dl className="sheet-facts">{visible.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null;
}

function PokemonSummary({ pokemon, actions }: { pokemon: SheetPokemon; actions?: ReactNode }) {
  const [tab, setTab] = useState(0);
  const [registry, setRegistry] = useState<GameDataRegistry>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const tabId = useId();
  useEffect(() => {
    let active = true;
    loadRegistry().then(value => { if (active) setRegistry(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [retry]);
  const { data } = pokemon;
  const match = registry?.getSpecies(pokemon.name);
  const species = match?.number === pokemon.number ? match : undefined;
  const moves = data.selected_moves ?? [];
  const knownAbility = data.selected_ability?.split(':')[0]?.trim();
  const storedAbilities = [data.selected_ability, ...(data.abilities ?? []), data.hidden_ability].filter((value): value is string => !!value);
  const abilities = [...new Map(storedAbilities.reverse().map(value => [canonicalId(value.split(':')[0]), value])).entries()];
  const speed = data.speed?.join(', ') || (species?.speed && Object.entries(species.speed).map(([mode, feet]) => `${mode} ${feet} ft`).join(', '));
  const level = levelOf(pokemon);
  return <section className="campaign-panel sheet-summary">
    <header className="sheet-showcase">
      <div className="sheet-sprite-stage"><PokemonSprite number={pokemon.number} name={pokemon.name} /></div>
      <div><p className="campaign-kicker">Pokédex #{pokemon.number}</p><h2>{displayName(pokemon)}</h2>
        <p>{pokemon.name}{Number.isFinite(level) ? ` · Level ${level}` : ''}</p>
        <div className="campaign-types">{(data.type?.length ? data.type : species?.types ?? []).map(type =>
          <span className="campaign-type" data-type={type.toLowerCase()} key={type}>{type}</span>)}</div>
        <PokemonHealthBar pokemon={pokemon} />{actions}
      </div>
    </header>
    <div role="tablist" aria-label="Pokémon details" className="sheet-tabs">
      {tabs.map((name, index) => { const Icon = icons[index]; return <button key={name} id={`${tabId}-tab-${index}`}
        type="button" role="tab" aria-selected={tab === index} aria-controls={`${tabId}-panel-${index}`} tabIndex={tab === index ? 0 : -1}
        onClick={() => setTab(index)} onKeyDown={event => {
          const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          setTab(next);
          document.getElementById(`${tabId}-tab-${next}`)?.focus();
        }}><Icon aria-hidden="true" />{name}</button>; })}
    </div>
    {failed && <p role="status">Game reference unavailable. <button className="underline" type="button" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Retry</button></p>}
    {tabs.map((name, index) => <div key={name} id={`${tabId}-panel-${index}`} role="tabpanel" aria-labelledby={`${tabId}-tab-${index}`} tabIndex={0} hidden={tab !== index}>
      {tab === index && (index === 0 ? <Facts fields={[
        ['Nickname', data.given_name], ['Species', pokemon.name], ['Size', species?.size], ['Armor class', data.armor_class],
        ['Movement', speed], ['Selected ability', knownAbility], ['Known moves', moves.length],
      ]} /> : index === 1 ? <>
        <div className="sheet-attributes">{ABILITY_KEYS.map(key => {
          const raw = data.stats?.[key];
          const score = typeof raw === 'number' ? raw : raw?.value;
          if (!Number.isSafeInteger(score) || score < 1) return null;
          const modifier = getAbilityModifier(score);
          return <div key={key}><span>{abilityNames[key]}</span><strong>{score}</strong><span>{modifier >= 0 ? '+' : ''}{modifier}</span></div>;
        })}</div>
        <Facts fields={[['Armor class', data.armor_class], ['Movement', speed], ['Saving throws', data.saving_throws?.join(', ')],
          ['Proficiencies', data.proficient_skills?.join(', ')], ['Hit dice', data.hit_dice], ['Maximum HP', data.hit_points],
          ['Proficiency bonus', data.proficiency_bonus], ['STAB bonus', data.stab]]} />
      </> : index === 2 ? <>
        {!moves.length && <p>No moves have been selected.</p>}
        {!!moves.length && !registry && !failed && <p role="status">Loading move reference…</p>}
        {moves.map((name, moveIndex) => {
          const id = moveId(name);
          const move = registry?.getMove(id);
          return <details className="sheet-entry" key={`${id}-${moveIndex}`}><summary>{move?.name ?? name}</summary>
            {move ? <><Facts fields={[
              ['Type', move.typing.kind === 'fixed' ? move.typing.type : 'Variable'],
              ['PP capacity', move.pp.kind === 'limited' ? move.pp.maximum : 'Unlimited'],
              ['Range', move.range], ['Timing', move.timing], ['Duration', move.duration],
            ]} /><p>{move.description}</p>{move.higherLevels && <p>{move.higherLevels}</p>}
              <p className="sheet-note">{supportedBattleMoves().includes(move.id) ? 'Supported by the battle engine' : 'Manual resolution required'}</p>
            </> : <p>{registry ? 'Move reference unavailable for this saved selection.' : 'Move reference has not loaded.'}</p>}
          </details>;
        })}
      </> : <>
        {!abilities.length && <p>No abilities are recorded.</p>}
        {abilities.map(([id, stored]) => {
          const ability = species && registry ? registry.getSpeciesAbility(species.id, id) : registry?.getAbility(id);
          return <details className="sheet-entry" key={id}><summary>{ability?.name || stored.split(':')[0]}{id === canonicalId(knownAbility ?? '') ? ' · Selected' : ''}</summary>
            <p>{ability?.description || stored.split(':').slice(1).join(':').trim() || 'Description unavailable.'}</p>
            <p className="sheet-note">{ability && defaultAbilityEffects.get(id) ? 'Has an automated battle handler' : 'No automated effect verified'}</p>
          </details>;
        })}
        <Facts fields={[['Resistances', (data.resistances ?? species?.resistances)?.join(', ')],
          ['Vulnerabilities', (data.vulnerabilities ?? species?.vulnerabilities)?.join(', ')],
          ['Immunities', (data.immunities ?? species?.immunities)?.join(', ')]]} />
      </>)}
    </div>)}
  </section>;
}

export default function PokemonCollection({ team, preferredId, onSelect, actions }: {
  team: readonly SheetPokemon[]; preferredId?: string; onSelect?: (id: string) => void;
  actions?: (pokemon: SheetPokemon) => ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const pokemon = selectPokemon(team, onSelect ? preferredId : selectedId ?? preferredId);
  if (!pokemon) return null;
  return <div className="pokemon-collection">
    <section className="campaign-panel sheet-roster"><h2>Team <GameBadge>{team.length} Pokémon</GameBadge></h2>
      <ul>{team.map(row => <li key={row.id}><button className="sheet-roster-card" type="button" aria-pressed={row.id === pokemon.id}
        onClick={() => (onSelect ?? setSelectedId)(row.id)}>
        <PokemonSprite number={row.number} name={row.name} />
        <span><strong>{displayName(row)}</strong>{Number.isFinite(levelOf(row)) && <small>Level {levelOf(row)}</small>}<PokemonHealthBar pokemon={row} /></span>
      </button></li>)}</ul>
    </section>
    <PokemonSummary key={pokemon.id} pokemon={pokemon} actions={actions?.(pokemon)} />
  </div>;
}
