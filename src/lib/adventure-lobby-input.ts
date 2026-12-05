import {z} from 'zod';
const uuid=z.string().uuid();
export const lobbyInput=z.object({commandId:uuid,expectedRevision:z.number().int().min(0).max(2147483647),command:z.discriminatedUnion('kind',[
 z.object({kind:z.literal('configure'),definitionId:uuid}).strict(),
 z.object({kind:z.literal('select'),definitionId:uuid,ids:z.array(uuid).min(1).max(6),leader:uuid}).strict(),
 z.object({kind:z.literal('ready'),definitionId:uuid,ids:z.array(uuid).min(1).max(6),leader:uuid}).strict(),
 z.object({kind:z.literal('unready')}).strict(),
])}).strict();
export type LobbyInput=z.infer<typeof lobbyInput>;
