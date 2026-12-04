import {z} from 'zod';
export const worldPresenceCommand=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('leave')}).strict(),
  z.object({kind:z.literal('move'),sequence:z.number().int().nonnegative(),direction:z.enum(['up','down','left','right'])}).strict(),
  z.object({kind:z.literal('door'),sequence:z.number().int().nonnegative(),key:z.string().regex(/^[a-z][a-z0-9-]{0,39}$/)}).strict(),
]);
export type WorldPresenceCommand=z.infer<typeof worldPresenceCommand>;
