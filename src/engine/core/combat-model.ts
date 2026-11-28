/** An absent model tag is eligible for legacy decoding only. It is never inferred from lobby state. */
export function combatModelVersion(snapshot: unknown): 1 | 2 {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw Error('Invalid combat snapshot');
  const state = snapshot as Record<string,unknown>;
  const owns = (record: object,key: string) => Object.prototype.hasOwnProperty.call(record,key);
  if (owns(state,'modelVersion')) {
    if (state.modelVersion === 2) return 2;
    if (state.modelVersion !== 1) throw Error('Unsupported combat model');
  }
  const hasV2State = ['policies','teams','nextIndex','pendingReplacements'].some(key => owns(state,key));
  const hasV2Actors = Array.isArray(state.combatants) && state.combatants.some(actor =>
    actor && typeof actor === 'object' && (owns(actor,'teamId') || owns(actor,'entry')));
  if (hasV2State || hasV2Actors) throw Error('Combat model is missing its v2 discriminator');
  return 1;
}
