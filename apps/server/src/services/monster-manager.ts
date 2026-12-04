import {
  MONSTERS,
  canStand,
  ARENA_ENEMY_ATTACKS,
  arenaEnemyAttack,
  worldCombatArc,
  type ArenaEnemyAttack,
  type ItemId,
  type MonsterSnapshot,
  type MonsterKind,
} from '@aetheria/shared';

const WINDUP_MS = 700;
const RECOVERY_MS = 1_000;

export interface RuntimeMonster {
  id: string;
  kind: MonsterKind;
  name: string;
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  health: number;
  maxHealth: number;
  damage: number;
  speed: number;
  aggroRange: number;
  attackRange: number;
  returnRange: number;
  xp: number;
  drop: { itemId: ItemId; quantity: number };
  state: MonsterSnapshot['state'];
  targetCharacterId?: string;
  strikeAt?: number;
  lastAttackTime: number;
  respawnTime: number;
  slowUntil?: number;
  slowMultiplier?: number;
  rootUntil?: number;
  stunnedUntil?: number;
  ccImmuneUntil?: number;
  vulnerableUntil?: number;
  vulnerableMultiplier?: number;
  markedBy?: string;
  markedUntil?: number;
  markedBonus?: number;
  tauntedBy?: string;
  tauntUntil?: number;
  telegraph?: MonsterSnapshot['telegraph'];
  recoveryUntil?: number;
  lastPattern?: ArenaEnemyAttack;
  patternRepeats?: number;
}

export interface PlayerTarget {
  sessionId: string;
  characterId: string;
  x: number;
  y: number;
  health: number;
  connected: boolean;
  perceptionRange?: number;
  directional?: boolean;
}

type MonsterHit = { sessionId: string; damage: number; origin: { x: number; y: number }; monsterId: string; unblockable?: boolean };
export class MonsterManager {
  private monsters = new Map<string, RuntimeMonster>();
  private published: MonsterSnapshot[] = [];

  constructor() {
    for (const def of MONSTERS) {
      this.monsters.set(def.id, {
        id: def.id,
        kind: def.kind,
        name: def.name,
        x: def.spawnX,
        y: def.spawnY,
        spawnX: def.spawnX,
        spawnY: def.spawnY,
        health: def.maxHealth,
        maxHealth: def.maxHealth,
        damage: def.damage,
        speed: def.speed,
        aggroRange: def.aggroRange,
        attackRange: def.attackRange,
        returnRange: def.returnRange,
        xp: def.xp,
        drop: def.drop,
        state: 'idle',
        lastAttackTime: 0,
        respawnTime: 0,
      });
    }
  }

  snapshots(): MonsterSnapshot[] {
    let snapshots = this.published;
    let index = 0;
    for (const monster of this.monsters.values()) {
      const old = snapshots[index];
      const x = Math.round(monster.x);
      const y = Math.round(monster.y);
      if (
        !old ||
        old.x !== x ||
        old.y !== y ||
        old.health !== monster.health ||
        old.maxHealth !== monster.maxHealth ||
        old.state !== monster.state ||
        old.targetId !== monster.targetCharacterId ||
        old.strikeAt !== monster.strikeAt ||
        old.attackRange !== monster.attackRange ||
        old.telegraph !== monster.telegraph ||
        old.slowUntil !== monster.slowUntil
      ) {
        if (snapshots === this.published) snapshots = snapshots.slice();
        snapshots[index] = {
          id: monster.id,
          x,
          y,
          health: monster.health,
          maxHealth: monster.maxHealth,
          state: monster.state,
          targetId: monster.targetCharacterId,
          strikeAt: monster.strikeAt,
          attackRange: monster.attackRange,
          telegraph: monster.telegraph,
          slowUntil: monster.slowUntil,
        };
      }
      index++;
    }
    return (this.published = snapshots);
  }

  get(id: string): RuntimeMonster | undefined {
    return this.monsters.get(id);
  }

  directionalTargets(
    origin: { x: number; y: number },
    strike: { aim: number; range: number; arc: number },
    maxTargets = 1,
  ): RuntimeMonster[] {
    const candidates: { monster: RuntimeMonster; distance: number }[] = [];
    for (const monster of this.monsters.values()) {
      if (monster.health <= 0 || monster.state === 'return') continue;
      if (!worldCombatArc(origin, monster, strike.aim, strike.range, strike.arc))
        continue;
      candidates.push({
        monster,
        distance: Math.hypot(monster.x - origin.x, monster.y - origin.y),
      });
    }
    candidates.sort((a, b) => a.distance - b.distance);
    return candidates.slice(0, Math.max(1, maxTargets)).map((c) => c.monster);
  }

  directionalTarget(origin: { x: number; y: number }, strike: { aim: number; range: number; arc: number }) {
    return this.directionalTargets(origin, strike, 1)[0];
  }
  threatens(characterId: string) {
    return [...this.monsters.values()].some(
      (m) => m.targetCharacterId === characterId,
    );
  }

  takeDamage(
    id: string,
    damage: number,
    attackerCharacterId: string,
  ): { monster: RuntimeMonster; killed: boolean } {
    const monster = this.monsters.get(id);
    if (!monster) throw new Error('Monstro não encontrado.');
    if (monster.state === 'dead' || monster.health <= 0) {
      throw new Error('Monstro já derrotado.');
    }

    monster.health = Math.max(0, monster.health - damage);
    if (monster.health <= 0) {
      monster.state = 'dead';
      monster.respawnTime = Date.now() + 15000;
      monster.targetCharacterId = undefined;
      monster.strikeAt = undefined;
      monster.telegraph = undefined;
      monster.slowUntil = undefined;
      monster.tauntedBy = undefined;
      monster.tauntUntil = undefined;
      monster.stunnedUntil = undefined;
      monster.ccImmuneUntil = undefined;
      monster.vulnerableUntil = undefined;
      monster.vulnerableMultiplier = undefined;
      monster.markedBy = undefined;
      monster.markedUntil = undefined;
      monster.markedBonus = undefined;
      return { monster, killed: true };
    }

    if (monster.state !== 'windup') {
      monster.targetCharacterId = (monster.tauntUntil ?? 0) > Date.now() ? monster.tauntedBy : attackerCharacterId;
      monster.state = 'chase';
    }
    return { monster, killed: false };
  }

  tick(
    seconds: number,
    players: Map<string, PlayerTarget>,
    now = Date.now(),
    smokeClouds: { x: number; y: number; radius: number }[] = [],
  ): { playerDamages: MonsterHit[] } {
    const playerDamages: MonsterHit[] = [];

    for (const m of this.monsters.values()) {
      const smokeRange = smokeClouds.some((cloud) => Math.hypot(m.x - cloud.x, m.y - cloud.y) <= cloud.radius) ? 24 : Infinity;
      if (m.state === 'dead') {
        if (now >= m.respawnTime) {
          m.state = 'idle';
          m.health = m.maxHealth;
          m.x = m.spawnX;
          m.y = m.spawnY;
          m.recoveryUntil = m.lastPattern = m.patternRepeats = undefined;
          m.ccImmuneUntil = m.vulnerableUntil = m.vulnerableMultiplier = undefined;
          m.markedBy = m.markedUntil = m.markedBonus = undefined;
        }
        continue;
      }

      if ((m.tauntUntil ?? 0) > now) m.targetCharacterId = m.tauntedBy;
      else { m.tauntedBy = undefined; m.tauntUntil = undefined; }
      // Check target player validity
      let target = m.targetCharacterId
        ? players.get(m.targetCharacterId)
        : undefined;
      if (!target || !target.connected || target.health <= 0 || Math.hypot(target.x - m.x, target.y - m.y) > Math.min(target.perceptionRange ?? Infinity, smokeRange)) {
        m.targetCharacterId = undefined;
        m.strikeAt = undefined;
        m.telegraph = undefined;
        target = undefined;
        m.tauntedBy = undefined;
        m.tauntUntil = undefined;
      }

      const distFromSpawn = Math.hypot(m.x - m.spawnX, m.y - m.spawnY);
      if (target && distFromSpawn > m.returnRange) {
        m.targetCharacterId = undefined;
        m.strikeAt = undefined;
        m.telegraph = undefined;
        target = undefined;
        m.state = 'return';
        m.tauntedBy = undefined;
        m.tauntUntil = undefined;
      }

      if ((m.stunnedUntil ?? 0) > now) continue;

      if (target) {
        const dx = target.x - m.x;
        const dy = target.y - m.y;
        const dist = Math.hypot(dx, dy);

        if (m.strikeAt !== undefined) {
          if (now < m.strikeAt) continue;
          m.strikeAt = undefined;
          m.lastAttackTime = now;
          m.state = 'attack';
          const pattern = m.telegraph;
          const profile = pattern ? ARENA_ENEMY_ATTACKS[pattern.attack] : undefined;
          m.recoveryUntil = now + (pattern?.recovery ?? RECOVERY_MS);
          if (pattern && profile ? worldCombatArc(m, target, pattern.aim, pattern.range, profile.arc) : dist <= m.attackRange)
            playerDamages.push({
              sessionId: target.sessionId,
              damage: profile ? Math.round(m.damage * profile.damage / ARENA_ENEMY_ATTACKS.sweep.damage) : m.damage,
              origin: { x: m.x, y: m.y },
              monsterId: m.id,
              unblockable: profile?.unblockable,
            });
          continue;
        }
        if (m.telegraph && now >= m.telegraph.startedAt + m.telegraph.windup + ARENA_ENEMY_ATTACKS[m.telegraph.attack].active) m.telegraph = undefined;
        if (m.state === 'attack' && now < (m.recoveryUntil ?? 0)) continue;
        if (dist <= m.attackRange) {
          if (now >= (m.recoveryUntil ?? m.lastAttackTime + RECOVERY_MS)) {
            m.state = 'windup';
            if (m.kind === 'slime' && target.directional) {
              const enraged = m.health < m.maxHealth / 2;
              const candidates = (Object.keys(ARENA_ENEMY_ATTACKS) as ArenaEnemyAttack[])
                .filter(attack => m.patternRepeats !== 2 || attack !== m.lastPattern);
              const attack = candidates[Math.floor(Math.random() * candidates.length)]!;
              const profile = arenaEnemyAttack(attack, enraged);
              m.patternRepeats = attack === m.lastPattern ? (m.patternRepeats ?? 0) + 1 : 1;
              m.lastPattern = attack;
              m.telegraph = { attack, startedAt: now, windup: profile.windup,
                recovery: profile.active + profile.recovery,
                aim: Math.atan2(dy, dx), range: m.attackRange * profile.range / ARENA_ENEMY_ATTACKS.sweep.range };
              m.strikeAt = now + profile.windup;
            } else m.strikeAt = now + WINDUP_MS;
          }
        } else {
          m.state = 'chase';
          let effectiveSpeed = m.speed;
          if (m.kind === 'slime' && target.directional && m.health < m.maxHealth / 2) effectiveSpeed *= 1.32;
          if (m.rootUntil && now < m.rootUntil) {
            effectiveSpeed = 0;
          } else if (m.slowUntil && now < m.slowUntil) {
            effectiveSpeed *= m.slowMultiplier ?? 0.5;
          }
          const distance = effectiveSpeed * seconds;
          const nx = m.x + (dx / dist) * distance;
          const ny = m.y + (dy / dist) * distance;
          if (canStand(nx, ny)) {
            m.x = nx;
            m.y = ny;
          } else if (canStand(nx, m.y)) {
            m.x = nx;
          } else if (canStand(m.x, ny)) {
            m.y = ny;
          }
        }
      } else if (m.state === 'return') {
        const dx = m.spawnX - m.x;
        const dy = m.spawnY - m.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) {
          m.x = m.spawnX;
          m.y = m.spawnY;
          m.state = 'idle';
        } else {
          const distance = m.speed * seconds;
          const nx = m.x + (dx / dist) * distance;
          const ny = m.y + (dy / dist) * distance;
          if (canStand(nx, ny)) {
            m.x = nx;
            m.y = ny;
          } else {
            m.x = m.spawnX;
            m.y = m.spawnY;
            m.state = 'idle';
          }
        }
      } else {
        // Idle / Patrol search for nearby targets
        m.state = 'idle';
        for (const player of players.values()) {
          if (!player.connected || player.health <= 0) continue;
          const dist = Math.hypot(player.x - m.x, player.y - m.y);
          if (dist <= Math.min(m.aggroRange, player.perceptionRange ?? m.aggroRange, smokeRange)) {
            m.targetCharacterId = player.characterId;
            m.state = 'chase';
            break;
          }
        }
      }
    }

    return { playerDamages };
  }

  applySlow(id: string, multiplier: number, durationMs: number): void {
    const monster = this.monsters.get(id);
    if (!monster) return;
    const now = Date.now();
    if ((monster.slowUntil ?? 0) > now && (monster.slowMultiplier ?? 1) < multiplier) return;
    monster.slowMultiplier = multiplier;
    monster.slowUntil = now + durationMs;
  }

  stun(id: string, durationMs: number) {
    const monster = this.monsters.get(id);
    if (!monster || monster.health <= 0) return;
    const now = Date.now();
    if ((monster.ccImmuneUntil ?? 0) > now) return;
    monster.stunnedUntil = now + durationMs;
    monster.ccImmuneUntil = now + durationMs + 2500;
    monster.strikeAt = undefined;
    monster.telegraph = undefined;
    monster.state = 'chase';
  }

  applyVulnerable(id: string, multiplier: number, durationMs: number): void {
    const monster = this.monsters.get(id);
    if (!monster || monster.health <= 0) return;
    const now = Date.now();
    if ((monster.vulnerableUntil ?? 0) > now && (monster.vulnerableMultiplier ?? 1) > multiplier) {
      return;
    }
    monster.vulnerableMultiplier = multiplier;
    monster.vulnerableUntil = now + durationMs;
  }

  applyMark(
    id: string,
    characterId: string,
    bonus: number,
    durationMs: number,
  ): void {
    const monster = this.monsters.get(id);
    if (!monster || monster.health <= 0) return;
    monster.markedBy = characterId;
    monster.markedBonus = bonus;
    monster.markedUntil = Date.now() + durationMs;
  }

  taunt(characterId: string, position: { x: number; y: number }, range: number, durationMs: number) {
    let count = 0;
    for (const monster of this.monsters.values()) {
      if (monster.health <= 0 || Math.hypot(monster.x - position.x, monster.y - position.y) > range ||
        Math.hypot(monster.x - monster.spawnX, monster.y - monster.spawnY) > monster.returnRange) continue;
      monster.tauntedBy = characterId;
      monster.tauntUntil = Date.now() + durationMs;
      monster.targetCharacterId = characterId;
      monster.strikeAt = undefined;
      monster.telegraph = undefined;
      monster.state = 'chase';
      count++;
    }
    return count;
  }

  applyRoot(id: string, durationMs: number): void {
    const monster = this.monsters.get(id);
    if (!monster) return;
    monster.rootUntil = Date.now() + durationMs;
  }
}
