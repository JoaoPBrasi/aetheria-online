import { ROGUE_CONFIG, rogueEnergy, type RogueState, type RogueAnimation } from '@aetheria/shared';

export interface RoguePoison { targetId: string; ownerId: string; damage: number; remaining: number; nextAt: number; weapon?: import('@aetheria/shared').WeaponId; }
/** Estado transitório da simulação. Energia e recargas são persistidas pelo repositório. */
export class RogueCombatSystem {
  readonly states = new Map<string, RogueState>();
  readonly poisons = new Map<string, RoguePoison>();
  commit(id: string, state: RogueState) { this.states.set(id, state); }
  energy(id: string, now: number) { const state = this.states.get(id); return state ? rogueEnergy(state, now) : 100; }
  poison(ownerId: string, targetId: string, now: number, weapon?: import('@aetheria/shared').WeaponId) {
    const key = `${ownerId}:${targetId}`;
    const previous = this.poisons.get(key);
    this.poisons.set(key, { ownerId, targetId, weapon, damage: ROGUE_CONFIG.poisonDamage,
      remaining: ROGUE_CONFIG.poisonTicks, nextAt: previous?.nextAt ?? now + ROGUE_CONFIG.poisonTickMs });
  }
  breakStealth(id: string) { const state = this.states.get(id); if (state) state.stealthUntil = 0; }
  clearEffects(id: string) {
    const state = this.states.get(id);
    if (state) { state.stealthUntil = 0; state.poisonUntil = 0; state.dodgeUntil = 0; state.combo = 0; delete state.smoke; }
    for (const [key, poison] of this.poisons) if (poison.ownerId === id) this.poisons.delete(key);
  }
  basic(state: RogueState, now: number, attack: number, agility: number, random: number) {
    const combo = now <= state.comboUntil ? state.combo : 0;
    const ambush = state.stealthUntil > now;
    const isCrit = random < Math.min(0.4, ROGUE_CONFIG.baseCritChance + agility * 0.01);
    const damage = Math.round((attack + agility * ROGUE_CONFIG.agilityDamage) * ROGUE_CONFIG.comboMultipliers[combo]! * (ambush ? ROGUE_CONFIG.ambushMultiplier : 1) * (isCrit ? ROGUE_CONFIG.critMultiplier : 1));
    const animation: RogueAnimation = ambush ? 'backstab' : (['attack_01', 'attack_02', 'attack_03'] as const)[combo]!;
    return { damage, isCrit, animation, state: { ...state, stealthUntil: 0, combo: (combo + 1) % 3, comboUntil: now + ROGUE_CONFIG.comboWindowMs, globalUntil: now + ROGUE_CONFIG.attackCooldownMs } };
  }
}
