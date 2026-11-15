import { describe, expect, it } from 'vitest';
import {
  skillsForClass,
  COMBAT_SKILLS,
  calculateSkillDamage,
} from './skills.js';
import { WARRIOR_SKILL_IDS, WARRIOR_CONFIG } from './WarriorConfig.js';
import { MAGE_SKILL_IDS, MAGE_CONFIG } from './MageConfig.js';
import { HUNTER_SKILL_IDS, HUNTER_CONFIG } from './HunterConfig.js';
import { WEAPON_DAMAGE } from './gameplay.js';

describe('Kits de Habilidades por Classe', () => {
  it('retorna os 4 slots de habilidades para o Guerreiro', () => {
    const skills = skillsForClass('warrior');
    expect(skills).toEqual(WARRIOR_SKILL_IDS);
    expect(skills).toHaveLength(4);
    expect(skills).toContain('rending_strike');
    expect(skills).toContain('charge');
    expect(skills).toContain('slam');
    expect(skills).toContain('battle_cry');
  });

  it('retorna os 4 slots de habilidades para o Mago', () => {
    const skills = skillsForClass('mage');
    expect(skills).toEqual(MAGE_SKILL_IDS);
    expect(skills).toHaveLength(4);
    expect(skills).toContain('magic_dart');
    expect(skills).toContain('fireball');
    expect(skills).toContain('arcane_barrier');
    expect(skills).toContain('heal_pillar');
  });

  it('retorna os 4 slots de habilidades para o Caçador', () => {
    const skills = skillsForClass('hunter');
    expect(skills).toEqual(HUNTER_SKILL_IDS);
    expect(skills).toHaveLength(4);
    expect(skills).toContain('quick_shot');
    expect(skills).toContain('concussive_shot');
    expect(skills).toContain('snare_trap');
    expect(skills).toContain('disengage');
  });

  it('valida que todas as habilidades registradas possuem propriedades consistentes', () => {
    const allSkills = [
      ...WARRIOR_SKILL_IDS,
      ...MAGE_SKILL_IDS,
      ...HUNTER_SKILL_IDS,
    ];
    for (const id of allSkills) {
      const def = COMBAT_SKILLS[id];
      expect(def).toBeDefined();
      expect(def.id).toBe(id);
      expect(def.name).toBeTruthy();
      expect(def.icon).toBeTruthy();
      expect(def.cooldownMs).toBeGreaterThan(0);
      expect(def.range).toBeGreaterThanOrEqual(0);
    }
  });

  it('calcula o dano de habilidades do Guerreiro com base na arma', () => {
    const espadaDano = WEAPON_DAMAGE.iron_sword; // 45
    const slam = calculateSkillDamage('slam', espadaDano, false);
    // 45 * 2.2 = 99
    expect(slam.damage).toBe(99);
  });

  it('calcula o dano do disparo rápido do Caçador com base no arco', () => {
    const arcoDano = WEAPON_DAMAGE.hunting_bow; // 36
    const shot = calculateSkillDamage('quick_shot', arcoDano, false);
    // 36 * 1.2 = 43.2 arredondado
    expect(shot.damage).toBe(43);
  });

  it('valida os tetos e taxas de recursos das classes', () => {
    expect(WARRIOR_CONFIG.maxRage).toBe(100);
    expect(MAGE_CONFIG.maxMana).toBe(100);
    expect(HUNTER_CONFIG.maxFocus).toBe(100);
    expect(HUNTER_CONFIG.focusPerSecond).toBe(8);
  });
});
