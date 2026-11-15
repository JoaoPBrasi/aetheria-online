import { useEffect, useState } from 'react';
import {
  ITEMS,
  ROASTED_TURNIP_HEAL,
  COMBAT_SKILLS,
  skillsForClass,
  isRogueSkill,
  ROGUE_SKILL_IDS,
  type SkillId,
  type ItemId,
  type Slot,
} from '@aetheria/shared';

import { ItemIcon, MetalCorners } from './medieval-art';

interface HotbarProps {
  characterClass?: string;
  energy?: number;
  inventory: Slot[];
  equipment: { slot: string; itemId: ItemId }[];
  cooldowns?: Partial<Record<SkillId, number>>;
  onUseSkill?: (skillId: SkillId) => void;
  onEquip: (index: number) => void;
  onConsume: (index: number) => void;
  onUnequip: () => void;
}

type HoveredSlotData =
  | {
      type: 'skill';
      skillId: SkillId;
      keyNumber: number;
    }
  | {
      type: 'item';
      item?: Slot;
      keyNumber: number;
      isEquipped: boolean;
      inventoryIndex: number;
    };

function getItemTooltipInfo(itemId: ItemId) {
  const item = ITEMS[itemId];
  if (!item) {
    return {
      title: 'Item Desconhecido',
      category: 'Diversos',
      description: 'Objeto antigo encontrado nas terras de Brumavale.',
      actionHint: 'Clique para interagir',
    };
  }

  if (itemId === 'roasted_turnip') {
    return {
      title: item.name,
      category: 'Consumível Culinário',
      description: `Alimento nutritivo preparado na fogueira. Recupera até ${ROASTED_TURNIP_HEAL} pontos de Vida fora de combate.`,
      actionHint: 'Pressione a tecla ou clique para consumir e curar',
    };
  }

  if (
    itemId.includes('sword') ||
    itemId.includes('dagger') ||
    itemId.includes('staff') ||
    itemId.includes('bow')
  ) {
    return {
      title: item.name,
      category: itemId.includes('bow') ? 'Arma de Caçador' : 'Arma de Combate',
      description: itemId.includes('bow')
        ? 'Arco de disparo recurvo. Permite alvejar monstros e feras à distância com flechas precisas.'
        : 'Lâmina ou cajado forjado para combate corporal e mágico. Aumenta o dano de ataque.',
      actionHint: 'Pressione a tecla para alternar entre equipar e desequipar',
    };
  }

  if (itemId.includes('axe')) {
    return {
      title: item.name,
      category: 'Ferramenta de Lenhador',
      description:
        'Machado de corte afiado. Utilizado para cortar árvores e troncos caídos nos bosques.',
      actionHint: 'Equipe na mão para cortar madeira com tecla [E]',
    };
  }

  if (itemId.includes('pickaxe')) {
    return {
      title: item.name,
      category: 'Ferramenta de Mineração',
      description:
        'Picareta reforçada. Utilizada para minerar rochas e veios de ferro na Pedreira do Lago.',
      actionHint: 'Equipe na mão para quebrar rochas com tecla [E]',
    };
  }

  if (itemId.includes('sickle')) {
    return {
      title: item.name,
      category: 'Ferramenta de Colheita',
      description:
        'Foice curva de colheita. Eficiente para colher trigo silvestre e juncos ao redor do lago.',
      actionHint: 'Equipe na mão para colher plantas com tecla [E]',
    };
  }

  if (itemId.includes('hoe')) {
    return {
      title: item.name,
      category: 'Ferramenta Agrícola',
      description:
        'Enxada de aço. Utilizada para preparar a terra e arar canteiros de cultivo na fazenda.',
      actionHint: 'Equipe na mão para arar terra com tecla [E]',
    };
  }

  if (itemId.includes('watering_can')) {
    return {
      title: item.name,
      category: 'Utensílio de Irrigação',
      description:
        'Regador de fazenda. Rega canteiros plantados acelerando o crescimento dos vegetais.',
      actionHint: 'Equipe na mão para regar mudas com tecla [E]',
    };
  }

  return {
    title: item.name,
    category: item.tool ? 'Ferramenta' : 'Recurso / Material',
    description: `Item inventariado (Pilha máxima: ${item.stack}). Pode ser utilizado em receitas ou forja.`,
    actionHint: item.tool
      ? 'Pressione para equipar na mão'
      : 'Item guardado no atalho',
  };
}

export function Hotbar({
  characterClass,
  energy = 100,
  inventory,
  equipment,
  cooldowns = {},
  onUseSkill,
  onEquip,
  onConsume,
  onUnequip,
}: HotbarProps) {
  const [now, setNow] = useState(() => Date.now());
  const [hoveredSlot, setHoveredSlot] = useState<HoveredSlotData | null>(null);
  const [isLocked, setIsLocked] = useState(true);
  const [activePage, setActivePage] = useState<1 | 2>(1);

  // Atualiza suavemente o cronômetro visual de cooldown a cada 100ms
  useEffect(() => {
    const hasActive = Object.values(cooldowns).some(
      (time) => typeof time === 'number' && time > now,
    );
    if (!hasActive) return;

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 100);

    return () => clearInterval(interval);
  }, [cooldowns, now]);

  const equippedToolId = equipment.find((e) => e.slot === 'tool')?.itemId;
  const isMage = characterClass === 'mage';
  const isWarrior = characterClass === 'warrior';
  const isHunter = characterClass === 'hunter';
  const resourceLabel = isMage ? 'Mana' : isWarrior ? 'Fúria' : isHunter ? 'Foco' : 'Energia';

  // Habilidades ativas configuradas para a classe atual
  const activeSkills = skillsForClass(characterClass);

  // Slots 5 a 8: Itens rápidos da mochila (índices 0 a 3 do inventário)
  const itemSlots = Array.from({ length: 4 }, (_, i) => {
    const inventoryIndex = i;
    const keyNumber = i + 5;
    const item = inventory.find((s) => s.index === inventoryIndex);
    const isEquipped = item && item.itemId === equippedToolId;
    return {
      inventoryIndex,
      keyNumber,
      item,
      isEquipped,
    };
  });

  const handleClickItem = (slotIndex: number, item?: Slot) => {
    if (!item) return;
    if (item.itemId === 'roasted_turnip') {
      onConsume(slotIndex);
    } else if (ITEMS[item.itemId]?.tool) {
      if (item.itemId === equippedToolId) {
        onUnequip();
      } else {
        onEquip(slotIndex);
      }
    }
  };

  return (
    <div
      className="hotbar-container mmorpg-action-dock"
      aria-label="Barra de ações MMORPG de Brumavale"
      onMouseLeave={() => setHoveredSlot(null)}
    >
      {/* Tooltip Rico Flutuante Medieval */}
      {hoveredSlot && (
        <div
          className="hotbar-rich-tooltip"
          role="tooltip"
          aria-live="polite"
        >
          {hoveredSlot.type === 'skill' ? (() => {
            const config = COMBAT_SKILLS[hoveredSlot.skillId];
            const readyAt = cooldowns[hoveredSlot.skillId] ?? 0;
            const remainingMs = Math.max(0, readyAt - now);
            const isCooling = remainingMs > 0;
            const cost = config.energyCost ?? 0;
            const insufficient = energy < cost;
            const remainingSec = (remainingMs / 1000).toFixed(1);

            return (
              <>
                <div className="tooltip-header">
                  <strong className="tooltip-title">
                    {config.icon} {config.name}
                  </strong>
                  <span className="tooltip-badge">
                    {isMage ? 'Magia Arcana' : 'Habilidade de Combate'}
                  </span>
                </div>
                <div className="tooltip-meta">
                  {cost > 0 ? (
                    <span className={insufficient ? 'meta-warn' : 'meta-stat'}>
                      ✨ {cost} {resourceLabel}
                    </span>
                  ) : (
                    <span className="meta-stat">Livre de Custo</span>
                  )}
                  <span className="meta-stat">
                    ⏳ Recarga: {config.cooldownMs / 1000}s
                  </span>
                  <span className="meta-stat">
                    🎯 Alcance: {config.range}px
                  </span>
                </div>
                <p className="tooltip-desc">{config.description}</p>
                {isCooling && (
                  <div className="tooltip-status-cooling">
                    ⏳ Recarregando: {remainingSec}s restantes
                  </div>
                )}
                {insufficient && !isCooling && (
                  <div className="tooltip-status-warn">
                    ⚠️ {resourceLabel} insuficiente para acionar
                  </div>
                )}
                <div className="tooltip-footer">
                  <span>Atalho: Tecla [{hoveredSlot.keyNumber}]</span>
                  <span>Clique ou Tecla para acionar</span>
                </div>
              </>
            );
          })() : (() => {
            const info = hoveredSlot.item
              ? getItemTooltipInfo(hoveredSlot.item.itemId)
              : null;
            return (
              <>
                <div className="tooltip-header">
                  <strong className="tooltip-title">
                    {info ? info.title : 'Slot Rápido Vazio'}
                  </strong>
                  {info && <span className="tooltip-badge">{info.category}</span>}
                </div>
                {info && <p className="tooltip-desc">{info.description}</p>}
                {hoveredSlot.isEquipped && (
                  <div className="tooltip-status-equipped">
                    ⚔️ Equipado atualmente na mão
                  </div>
                )}
                <div className="tooltip-footer">
                  <span>Atalho: Tecla [{hoveredSlot.keyNumber}]</span>
                  {info && <span>{info.actionHint}</span>}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* ======================================================================
          BARRA DE AÇÕES MMORPG: CORPO CENTRAL MULTI-LINHAS
          ====================================================================== */}
      <div className="mmorpg-hotbar-frame">
        <MetalCorners />

        {/* 1. Mini-Barra Utilitária de Topo (Utility Strip) */}
        <div className="hotbar-utility-strip" aria-label="Controles da barra de ações">
          <div className="utility-strip-left">
            <span className="utility-page-label">PÁG</span>
            <button
              type="button"
              className={`utility-page-btn ${activePage === 1 ? 'active' : ''}`}
              onClick={() => setActivePage(1)}
              title="Barra Principal (Página 1)"
              aria-label="Página 1"
            >
              1
            </button>
            <button
              type="button"
              className={`utility-page-btn ${activePage === 2 ? 'active' : ''}`}
              onClick={() => setActivePage(2)}
              title="Barra Secundária (Página 2)"
              aria-label="Página 2"
            >
              2
            </button>
          </div>

          <div className="utility-strip-center">
            <span className="utility-badge-hint" title="Descanso na fogueira recupera vida fora de combate">
              💤 [Z] Descanso
            </span>
          </div>

          <div className="utility-strip-right">
            <button
              type="button"
              className={`hotbar-lock-btn ${isLocked ? 'locked' : 'unlocked'}`}
              onClick={() => setIsLocked((prev) => !prev)}
              title={isLocked ? 'Barra de Ações Travada (Clique para destravar)' : 'Barra Destravada'}
              aria-label={isLocked ? 'Barra travada' : 'Barra destravada'}
            >
              {isLocked ? '🔒' : '🔓'}
            </button>
          </div>
        </div>

        {/* 2. Grade de Ações: Linhas Empilhadas no estilo MMORPG Clássico */}
        <div className="mmorpg-action-grid">
          {/* LINHA 1: Habilidades de Classe (Teclas 1 a 4) */}
          <div className="action-grid-row combat-row" role="group" aria-label="Habilidades de Combate">
            {activeSkills.map((skillId, idx) => {
              const keyNumber = idx + 1;
              const config = COMBAT_SKILLS[skillId];
              const readyAt = cooldowns[skillId] ?? 0;
              const remainingMs = Math.max(0, readyAt - now);
              const isCooling = remainingMs > 0;
              const cost = config.energyCost ?? 0;
              const insufficient = energy < cost;
              const remainingSec = (remainingMs / 1000).toFixed(1);

              const totalDuration = config.cooldownMs || 1000;
              const cooldownPct = Math.min(100, Math.max(0, (remainingMs / totalDuration) * 100));

              return (
                <button
                  key={skillId}
                  type="button"
                  disabled={isCooling || insufficient}
                  className={`hotbar-slot mmorpg-slot skill-slot ${isCooling ? 'cooling' : ''} ${insufficient ? 'out-of-resource' : ''}`}
                  onClick={() => onUseSkill?.(skillId)}
                  onMouseEnter={() =>
                    setHoveredSlot({ type: 'skill', skillId, keyNumber })
                  }
                  title={`${config.name} [${keyNumber}]\n${config.description}`}
                  aria-label={`Habilidade ${keyNumber}: ${config.name}`}
                >
                  {/* Badge de Tecla no Canto Superior Esquerdo */}
                  <span className="slot-keybind">{keyNumber}</span>

                  {/* Indicador de Custo de Recurso no Topo Direito */}
                  {cost > 0 && (
                    <span className="slot-cost-badge">
                      {cost}
                    </span>
                  )}

                  {/* Ícone da Habilidade */}
                  {isRogueSkill(skillId) ? (
                    <span
                      className="rogue-skill-icon"
                      style={{
                        backgroundPosition: `${(ROGUE_SKILL_IDS.indexOf(skillId) % 2) * 100}% ${Math.floor(ROGUE_SKILL_IDS.indexOf(skillId) / 2) * 100}%`,
                      }}
                    />
                  ) : (
                    <span className="slot-skill-icon">{config.icon}</span>
                  )}

                  {/* Alerta de Recurso Insuficiente */}
                  {insufficient && !isCooling && (
                    <span className="slot-resource-short">
                      {isMage ? 'Sem MP' : 'Sem EN'}
                    </span>
                  )}

                  {/* Varredura Radial Cônica de Recarga */}
                  {isCooling && (
                    <div
                      className="slot-cooldown-sweep"
                      style={{
                        background: `conic-gradient(rgba(10, 8, 18, 0.88) ${cooldownPct}%, transparent 0deg)`,
                      }}
                    >
                      <span className="slot-cooldown-timer">{remainingSec}s</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Divisor Ornamental Entre Linhas */}
          <div className="mmorpg-row-divider" />

          {/* LINHA 2: Itens Rápidos da Mochila e Consumíveis (Teclas 5 a 8) */}
          <div className="action-grid-row quick-items-row" role="group" aria-label="Itens Rápidos e Consumíveis">
            {itemSlots.map(({ inventoryIndex, keyNumber, item, isEquipped }) => (
              <button
                key={keyNumber}
                type="button"
                className={`hotbar-slot mmorpg-slot item-slot ${item ? 'has-item' : 'empty'} ${isEquipped ? 'equipped' : ''}`}
                onClick={() => handleClickItem(inventoryIndex, item)}
                onMouseEnter={() =>
                  setHoveredSlot({
                    type: 'item',
                    item,
                    keyNumber,
                    isEquipped: !!isEquipped,
                    inventoryIndex,
                  })
                }
                title={
                  item
                    ? `${ITEMS[item.itemId].name} [${keyNumber}]${isEquipped ? ' · Equipado' : ''}`
                    : `Slot Vazio [${keyNumber}]`
                }
                aria-label={`Item ${keyNumber}: ${item ? ITEMS[item.itemId].name : 'Vazio'}`}
              >
                {/* Badge de Tecla no Canto Superior Esquerdo */}
                <span className="slot-keybind">{keyNumber}</span>

                {item ? (
                  <>
                    <ItemIcon item={item.itemId} />
                    {item.quantity > 1 && (
                      <span className="slot-item-qty">{item.quantity}</span>
                    )}
                    {isEquipped && <span className="slot-equipped-badge">E</span>}
                  </>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
