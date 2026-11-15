import { ROGUE_CONFIG, ROGUE_SKILLS, rogueEnergy, canStand, type RogueSkillId, type RogueState } from '@aetheria/shared';

export class RogueActionError extends Error {}
export type RoguePosition = { x: number; y: number; direction: string; health?: number };

/** Varredura do percurso, não apenas do destino: nenhum salto atravessa paredes. */
export function rogueSweep(origin: { x: number; y: number }, dx: number, dy: number, distance: number, stand = canStand) {
  const length = Math.hypot(dx, dy);
  let point = { x: origin.x, y: origin.y };
  if (!length || !Number.isFinite(length)) return point;
  for (let travelled = 2; travelled <= distance + 1; travelled += 2) {
    const step = Math.min(distance, travelled);
    const next = { x: origin.x + dx / length * step, y: origin.y + dy / length * step };
    if (!stand(next.x, next.y)) break;
    point = next;
  }
  return point;
}
export function rogueLineOfSight(a: { x: number; y: number }, b: { x: number; y: number }) {
  const end = rogueSweep(a, b.x - a.x, b.y - a.y, Math.hypot(b.x - a.x, b.y - a.y));
  return Math.hypot(end.x - b.x, end.y - b.y) < 2;
}
export function facingVector(direction: string) {
  return direction === 'up' ? [0, -1] : direction === 'left' ? [-1, 0] : direction === 'right' ? [1, 0] : [0, 1];
}
export class RogueAbilitySystem {
  prepare(skillId: RogueSkillId, state: RogueState, position: RoguePosition, now: number): RogueState {
    if (position.health !== undefined && position.health <= 0) throw new RogueActionError('Aguarde o renascimento.');
    if ((state.cooldowns[skillId] ?? 0) > now) throw new RogueActionError('Habilidade em recarga.');
    if (state.globalUntil > now && skillId !== 'shadow_step') throw new RogueActionError('Aguarde a recuperação do golpe.');
    const energy = rogueEnergy(state, now);
    const skill = ROGUE_SKILLS[skillId];
    if (energy < skill.energyCost) throw new RogueActionError('Energia insuficiente.');
    return { ...state, energy: energy - skill.energyCost, updatedAt: now,
      cooldowns: { ...state.cooldowns, [skillId]: now + skill.cooldownMs },
      globalUntil: now + ROGUE_CONFIG.globalCooldownMs };
  }
}
