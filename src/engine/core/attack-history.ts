import type {EncounterState,PokemonCombatant} from './types';

const pledgeMoves=['fire-pledge','grass-pledge','water-pledge'] as const;
type PledgeMove=(typeof pledgeMoves)[number];
export interface PledgeHits {readonly round:number;readonly moves:readonly PledgeMove[]}

export function isPledgeMove(id:string):id is PledgeMove{
 return pledgeMoves.some(move=>move===id);
}

export function alliedPledgeLanded(state:EncounterState,actor:PokemonCombatant,moveId:string){
 return isPledgeMove(moveId)&&state.combatants.some(ally=>ally.kind==='pokemon'&&ally.sideId===actor.sideId
  &&ally.id!==actor.id&&ally.pledgeHits!==undefined&&ally.pledgeHits.round===state.turn?.round
  &&ally.pledgeHits.moves.some(move=>move!==moveId));
}

export function recordAttackResult(actor:PokemonCombatant,moveId:string,round:number,hit:boolean):PokemonCombatant{
 const attacked={...actor,lastAttackHit:hit};
 if(!hit||!isPledgeMove(moveId))return attacked;
 const sameRound=actor.pledgeHits?.round===round?actor.pledgeHits.moves:[];
 return {...attacked,pledgeHits:{round,moves:[...new Set([...sameRound,moveId])]}};
}
