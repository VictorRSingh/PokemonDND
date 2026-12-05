# Player journeys

Proposed journeys for Phase 7 UX.0. These describe the intended experience and dependencies on the current app. Visual and behavior changes require approval.

## Join a friend's campaign

1. Open the invite or paste a code at `/campaigns/join`. If signed out, complete Discord sign-in and return with the invite intact.
2. Join and land in Campaign HQ with a party view and one clear next step based on roster and encounter state.
3. If the campaign allows unrestricted import and the player has no campaign trainer, show the import path. If they have no personal roster, lead to `/app` and then `/dm/[name]`, with a return path to the campaign.
4. If the campaign trainer exists but has no Pokémon, explain the blocker before entry. A replacement import, starter acquisition or DM approval workflow would need separate design and implementation.
5. If the link is invalid, expired, revoked or at capacity, explain the condition and route back to the campaign list or the inviter.

## Host a campaign and invite the party

1. From `/campaigns`, choose Create campaign. Choose Solo or Multiplayer, name it and choose who runs the game. Review defaults with advanced rules collapsed.
2. At HQ, open Invite players from the party area. Keep advanced invite options adjacent and make successful copying explicit.
3. The host starts a persistent encounter from HQ. Party members see a contextual Join battle action. Short IDs and server versions can stay in recovery details.
4. The host prepares opposition and starting positions in the existing role-gated controls. The lobby shows which registered trainers still need an active Pokémon or readiness. A host-only GM does not see a misleading personal roster CTA.
5. Start after the current encounter requirements are met. The UI describes the reason when a blocking gate remains. Membership recovery stays a separate decision.

## Pick a team and get ready

1. Enter the shared lobby and see the trainer identity, the active slot requirement and one Choose Pokémon action.
2. Open the current campaign roster, with Pokémon sprite, name, level, HP and selection state. Clearly label **Active**, **Reserve** and removal. Explain the active limit before the player tries to exceed it.
3. Confirm each saved edit inline and handle request errors inside the selection surface. Keep immediate-save semantics visible. Return to the lobby with active/reserve cards in view.
4. Click **Ready up**. While waiting, see registered trainer names and individual readiness. Show clearly that a team edit clears readiness.
5. When the GM starts, switch to the battle view and show whose turn it is. Recover after reload by selecting the same encounter if the browser has no saved selection.

## Take a turn, observe and finish

1. See the current combatant, permitted actions, battlefield and target. As the observer, see who is acting and whether dice are pending or replaying.
2. On your turn, select a target, choose a move or move on the grid, and end the turn when finished. Show why a control is unavailable. Trainer moves and items appear in the active trainer context.
3. If a ruling or reaction requires the GM, surface the unresolved handoff clearly. A durable handoff is a future behavior change.
4. Read the result, return to HQ or open the campaign journal. Preserve history and personal/campaign separation. Sandbox actions and encounter-only inventory should be labelled by what they actually do.

## Solo continuation

From campaign selection, return to the active solo campaign. Surface its saved encounter or a clear start action. Offer sandbox as a practice route. The same roster, battlefield, action and results patterns should serve solo play without the multiplayer readiness step.
