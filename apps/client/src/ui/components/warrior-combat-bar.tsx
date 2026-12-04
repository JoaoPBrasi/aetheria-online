import {
  WORLD_WARRIOR_SKILLS,
  ITEMS,
  foodDescription,
  warriorSkillHint,
  type WarriorBuild,
  type WorldWarriorSkillId,
  type WorldWarriorStatus,
  type Slot,
} from '@aetheria/shared';
import type {
  ConsumableIndex,
  WarriorConsumables,
} from '../warrior-consumables';
import { ItemIcon } from './medieval-art';

const keys = ['Q', 'E', 'F'] as const;
const icons: Record<WorldWarriorSkillId, string> = {
  step_cut: '➶',
  tendon_cut: '✧',
  shield_rebuff: '⛨',
  crushing_blow: '⚔',
  wide_slash: '☽',
  rupture_strike: '✸',
  decisive_charge: '➤',
  retreating_step: '↶',
  steel_cadence: '✦',
  arc_counter: '◠',
  duelist_flurry: '⚔',
  shield_wall: '▣',
  taunt_challenge: '⚑',
  shield_bash: '❖',
  iron_bastion: '♜',
};

export function WarriorCombatBar({
  status,
  build,
  now,
  onSkill,
}: {
  status?: WorldWarriorStatus;
  build: WarriorBuild;
  now: number;
  onSkill: (id: WorldWarriorSkillId) => void;
}) {
  return (
    <div
      className="warrior-combat-bar"
      role="group"
      aria-label="Habilidades do Guerreiro"
    >
      {build.skills.map((id, index) => {
        const { name } = WORLD_WARRIOR_SKILLS[id];
        const key = keys[index];
        const blocked = warriorSkillHint(id, status, now);
        const hint = blocked ?? 'Pronto';
        return (
          <button
            key={id}
            type="button"
            title={`${name} · ${hint}`}
            aria-label={`${key} ${name} · ${hint}`}
            disabled={!!blocked}
            onClick={() => onSkill(id)}
          >
            <kbd>{key}</kbd>
            <span aria-hidden="true">{icons[id]}</span>
            <span className="warrior-skill-readout">
              <span className="warrior-skill-name">{name}</span>
              <small>{hint}</small>
            </span>
          </button>
        );
      })}
      {!!status?.chain && (
        <span className="warrior-chain" title="Acertos consecutivos">
          ×{status.chain}
        </span>
      )}
    </div>
  );
}

export function WarriorConsumableBar({
  slots,
  inventory,
  busy,
  fullHealth,
  onConsume,
  onAssign,
}: {
  slots: WarriorConsumables;
  inventory: Slot[];
  busy: boolean;
  fullHealth: boolean;
  onConsume: (index: ConsumableIndex) => void;
  onAssign: () => void;
}) {
  return (
    <div
      className="warrior-consumable-bar"
      role="group"
      aria-label="Consumíveis rápidos"
    >
      {slots.map((item, index) => {
        const key = index + 1;
        const quantity = inventory.reduce(
          (total, slot) => total + (slot.itemId === item ? slot.quantity : 0),
          0,
        );
        const name = item ? ITEMS[item].name : 'Configurar na mochila';
        const hint = !item
          ? ''
          : !quantity
            ? 'Sem estoque'
            : item === 'roasted_turnip' && fullHealth
              ? 'Vida cheia'
              : foodDescription(item);
        return (
          <button
            type="button"
            key={key}
            data-empty={!item}
            disabled={
              !!item &&
              (busy || !quantity || (item === 'roasted_turnip' && fullHealth))
            }
            aria-label={
              item
                ? `${key} ${name}, ${quantity} ${quantity === 1 ? 'disponível' : 'disponíveis'}`
                : `${key} ${name}`
            }
            title={hint ? `${name} · ${hint}` : name}
            onClick={() =>
              item ? onConsume(index as ConsumableIndex) : onAssign()
            }
          >
            <kbd>{key}</kbd>
            <span className="warrior-consumable-icon" aria-hidden="true">
              {item ? <ItemIcon item={item} /> : '+'}
            </span>
            {item && <strong aria-hidden="true">{quantity}</strong>}
          </button>
        );
      })}
    </div>
  );
}
