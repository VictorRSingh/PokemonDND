import { z } from 'zod';
import { ABILITY_KEYS } from '../data/types';
import { canonicalTrainerSkill } from './trainer-skill';
import { encounterTemplateInput } from './adventure-encounter';

export const worldKey = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const title = z.string().trim().min(1).max(100);
const narrative = z.string().trim().min(1).max(3000);
const dialogueLine=z.object({speaker:title,text:narrative}).strict();
const choiceBase = { key: worldKey, label: title, outcome: narrative, objective: worldKey.optional(),
  requires:z.array(worldKey).max(30).default([]), dialogue:z.array(dialogueLine).max(12).default([]) };

const choiceInput = z.discriminatedUnion('kind', [
  z.object({ ...choiceBase, kind: z.literal('choice'), finish: z.boolean().optional() }).strict(),
  z.object({ ...choiceBase, kind: z.literal('skill'), skill: title, dc: z.number().int().min(5).max(30), ability:z.enum(ABILITY_KEYS).optional(),
    failureOutcome:narrative.optional(), hideDC:z.boolean().optional() }).strict(),
]);

const encounterChoiceInput=z.object({kind:z.literal('encounter'),key:worldKey,label:title,
  trigger:z.enum(['story','random','wild']),chancePercent:z.number().int().min(1).max(100).optional(),
  template:encounterTemplateInput,requires:z.array(worldKey).max(30).default([]),dialogue:z.array(dialogueLine).max(12).default([]),
}).strict().refine(choice=>(choice.trigger==='random')===(choice.chancePercent!==undefined),'Random encounters require a chance percentage.');

export const adventureInput = z.object({
  title, mode: z.enum(['structured','open-ended']),
  chapter: z.union([z.object({ title }).strict(), z.object({ id: z.string().uuid() }).strict()]).optional(),
  region: z.object({
    title,
    locations: z.array(z.object({ key: worldKey, name: title, description: narrative }).strict()).min(1).max(40),
    connections: z.array(z.object({ key: worldKey, from: worldKey, to: worldKey }).strict()).max(120),
  }).strict(),
  entry: worldKey,
  scenes: z.array(z.object({
    key: worldKey, location: worldKey, title, narrative, choices: z.array(z.union([choiceInput,encounterChoiceInput])).max(12),
  }).strict()).min(1).max(40),
  objectives: z.array(z.object({ key: worldKey, title, required: z.boolean(), dependsOn:z.array(worldKey).max(30).default([]) }).strict()).max(30),
}).strict().superRefine((input, ctx) => {
  const error = (message: string) => ctx.addIssue({ code: 'custom', message });
  const unique = (keys: string[]) => new Set(keys).size === keys.length;
  const locations = new Set(input.region.locations.map(location => location.key));
  const sceneLocations = input.scenes.map(scene => scene.location);
  const goals = new Set(input.objectives.map(objective => objective.key));
  const objectives=new Map(input.objectives.map(objective=>[objective.key,objective]));
  const entry = input.scenes.find(scene => scene.key === input.entry);
  if (!unique(input.region.locations.map(location => location.key))
    || !unique(input.region.connections.map(connection => connection.key))
    || !unique(input.region.connections.map(connection => connection.from + ':' + connection.to))
    || !unique(input.scenes.map(scene => scene.key)) || !unique(sceneLocations)
    || goals.size !== input.objectives.length) error('World identifiers must be unique within their scope.');
  if (!entry || sceneLocations.length !== locations.size || sceneLocations.some(key => !locations.has(key))) {
    error('Choose a valid entry scene and provide one scene for each location.');
  }
  if (input.region.connections.some(edge => edge.from === edge.to || !locations.has(edge.from) || !locations.has(edge.to))) {
    error('Connections must join distinct locations in this region.');
  }
  if (entry) {
    const reachable = new Set([entry.location]);
    for (let step = 0; step < locations.size; step++) {
      input.region.connections.forEach(edge => { if (reachable.has(edge.from)) reachable.add(edge.to); });
    }
    if (reachable.size !== locations.size) error('Every location must be reachable from the entry scene.');
  }
  if (input.scenes.some(scene => !unique(scene.choices.map(choice => choice.key))
    || scene.choices.filter(choice=>choice.kind==='encounter'&&choice.trigger==='random').length>1
    || scene.choices.some(choice=>{const objective=choice.kind==='encounter'?choice.template.victory?.objective:choice.objective;
      return objective&&!goals.has(objective);}))) {
    error('Scene choice keys must be unique and reference known objectives.');
  }
  if(input.objectives.some(goal=>!unique(goal.dependsOn??[])||goal.dependsOn?.includes(goal.key)
    ||goal.dependsOn?.some(key=>!goals.has(key)))) error('Objective dependencies must reference distinct known objectives.');
  const visiting=new Set<string>(),visited=new Set<string>();
  const hasCycle=(key:string):boolean=>{if(visiting.has(key))return true;if(visited.has(key))return false;
    visiting.add(key);const cycle=(objectives.get(key)?.dependsOn??[]).some(hasCycle);visiting.delete(key);visited.add(key);return cycle;};
  if([...goals].some(hasCycle))error('Objective dependencies cannot contain a cycle.');
  if(input.scenes.some(scene=>scene.choices.some(choice=>choice.requires.some(key=>!goals.has(key)))))
    error('Action requirements must reference known objectives.');
  const choices = input.scenes.flatMap(scene => scene.choices);
  if(choices.some(choice=>choice.kind==='skill'&&!choice.ability&&!canonicalTrainerSkill(choice.skill))) {
    error('Custom skill checks need an ability score.');
  }
  if (input.objectives.some(goal => goal.required && !choices.some(choice => (choice.kind==='encounter'?choice.template.victory?.objective:choice.objective) === goal.key))) {
    error('Every required objective needs a resolution choice.');
  }
  if (input.mode === 'structured' && !choices.some(choice => choice.kind === 'choice' && choice.finish)) {
    error('A structured adventure needs an ending choice.');
  }
});

export type AdventureDefinition = z.input<typeof adventureInput>;
export type AdventureChoice = z.output<typeof choiceInput>;
export type EncounterChoice=z.output<typeof encounterChoiceInput>;
export type SceneEntry=AdventureChoice|EncounterChoice;

export const bellwater: AdventureDefinition = {
  title: 'The Lamps of Bellwater', mode: 'structured', chapter: { title: 'Across the marsh' }, entry: 'landing',
  region: {
    title: 'Bellwater Marsh',
    locations: [
      { key: 'landing', name: 'Reed Landing', description: 'A sheltered dock below the causeway.' },
      { key: 'causeway', name: 'Glass Causeway', description: 'A stone path across the reed beds.' },
      { key: 'tower', name: 'Lantern Tower', description: 'A shore tower with a dark signal lamp.' },
    ],
    connections: [
      { key: 'east', from: 'landing', to: 'causeway' }, { key: 'west', from: 'causeway', to: 'landing' },
      { key: 'north', from: 'causeway', to: 'tower' }, { key: 'south', from: 'tower', to: 'causeway' },
    ],
  },
  scenes: [
    { key: 'landing', location: 'landing', title: 'The missing signal', narrative: 'The ferrymaster asks your party to reopen the crossing. The tower’s signal went dark last night.', choices: [
      { kind: 'choice', key: 'ask', label: 'Ask about the lamp', outcome: 'The ferrymaster points out the spare wick kept inside the tower.' },
    ] },
    { key: 'causeway', location: 'causeway', title: 'Marks in the silt', narrative: 'Fog softens the stone path. A line of carved markers leads toward the tower.', choices: [
      { kind: 'skill', key: 'survey', label: 'Survey the markers', skill: 'Investigation', dc: 12, objective:'markers',
        outcome:'The cuts mark the old high-water route. You trace a safe crossing the ferrymaster can share with other travellers.',
        failureOutcome:'The silt obscures the marks. You can still follow the stone causeway to the tower.' },
    ] },
    { key: 'tower', location: 'tower', title: 'A light across the marsh', narrative: 'A new wick lies beside the lamp. Through the window, boats wait for the signal.', choices: [
      { kind: 'choice', key: 'light', label: 'Light the signal lamp', objective: 'signal', outcome: 'The lamp glows and the waiting boats turn toward the landing.' },
      { kind: 'choice', key: 'report', label: 'Signal that the crossing is open', finish: true, outcome: 'The ferrymaster answers with a bell. The crossing is open.' },
    ] },
  ],
  objectives: [
    { key:'signal', title:'Restore the signal lamp', required:true },
    { key:'markers', title:'Decode the route markers', required:false },
  ],
};

export const bellwaterTower:AdventureDefinition={
  ...bellwater,
  title:'The Bellwater Tower Encounter',
  objectives:[...bellwater.objectives,{key:'passage',title:'Clear the tower entrance',required:false}],
  scenes:bellwater.scenes.map(scene=>scene.key==='tower'?{
    ...scene,
    narrative:'A new wick lies beside the tower lamp. Boats wait in the fog below, and a rustle draws your attention to the entrance.',
    choices:[...scene.choices,{
      kind:'encounter',key:'gate',trigger:'story',label:'Investigate the tower entrance',
      template:{title:'The tower entrance',pool:['bulbasaur'],count:1,map:'trail',difficulty:'campaign',
        victory:{message:'The tower entrance is clear. The party can tend the lamp.',objective:'passage'},
        aftermath:{
          victory:'The wild Pokémon has retreated from the tower. A fresh wick waits beside the lamp, and boats drift in the fog below.',
          defeat:'The party falls back from the tower entrance to regroup. From the path you can still see the wick beside the lamp.',
          draw:'Both sides pull back from the tower entrance. The lamp is still within reach, though the path is quiet now.',
          cancelled:'The party steps back from the entrance before the encounter begins. The tower lamp and its fresh wick still wait.',
          terminated:'The fight at the tower has ended early. The party regroups by the lamp, with the boats still waiting in the fog.',
        }},
    }],
  }:scene),
};

// New immutable template; existing saved adventure definitions are unchanged.
export const bellwaterWorld:AdventureDefinition={
 ...bellwaterTower,title:'Bellwater: Marsh Expedition',
 scenes:bellwaterTower.scenes.map(scene=>scene.key==='causeway'?{...scene,choices:[...scene.choices,{
  kind:'encounter',key:'reed-wild',trigger:'wild',label:'Explore the wild reeds',
  template:{title:'Wild Pokemon in the reeds',pool:['squirtle','bulbasaur'],count:1,map:'trail',difficulty:'campaign'}
 }]}:scene)
};
export const adventureTemplates={bellwater,'bellwater-tower':bellwaterTower,'bellwater-world':bellwaterWorld} as const;
