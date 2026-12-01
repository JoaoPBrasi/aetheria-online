import { useEffect, useRef, useState } from 'react';
import { activeFoodBuff, combatLevel, levelForXp, TALENT_XP, XP_PER_LEVEL } from '@aetheria/shared';

export interface CharacterStatusPanelProps {
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy?: number;
  gold: number;
  xp: number;
  characterClass?: string;
  status: string;
  playerCount: number;
  poisonUntil?: number;
  stealthUntil?: number;
  foodBuff?: string;
  foodBuffUntil?: number;
}

/**
 * Painel de Recursos e Status do Herói.
 * Totalmente desacoplado da identidade, garantindo alinhamento e consistência visual.
 */
export function CharacterStatusPanel({
  health,
  maxHealth,
  energy,
  maxEnergy = 100,
  gold,
  xp,
  characterClass,
  status,
  playerCount,
  poisonUntil,
  stealthUntil,
  foodBuff = '',
  foodBuffUntil = 0,
}: CharacterStatusPanelProps) {
  // Cálculo de Nível e Progresso de XP
  const warrior = characterClass === 'warrior';
  const currentLevel = warrior ? combatLevel(xp) : levelForXp(xp);
  const currentLevelBaseXp = warrior ? (currentLevel - 1) * TALENT_XP : (currentLevel - 1) ** 2 * XP_PER_LEVEL;
  const nextLevelBaseXp = warrior ? currentLevel * TALENT_XP : currentLevel ** 2 * XP_PER_LEVEL;
  const xpNeeded = Math.max(1, nextLevelBaseXp - currentLevelBaseXp);
  const xpProgress = Math.max(0, xp - currentLevelBaseXp);
  const xpPct = Math.max(0, Math.min(100, (xpProgress / xpNeeded) * 100));

  // Cálculo de Vida
  const safeMaxHealth = Math.max(1, maxHealth || 100);
  const healthPct = Math.max(0, Math.min(100, (health / safeMaxHealth) * 100));

  // Ghost bar: transição de 500ms no dano recebido
  const [ghostHealthPct, setGhostHealthPct] = useState(healthPct);
  const ghostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (healthPct < ghostHealthPct) {
      if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
      ghostTimerRef.current = setTimeout(() => {
        setGhostHealthPct(healthPct);
      }, 500);
    } else {
      if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
      setGhostHealthPct(healthPct);
    }
    return () => {
      if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
    };
  }, [healthPct, ghostHealthPct]);

  // Identificação e cálculo de Recurso por Classe
  const normalizedClass = characterClass?.toLowerCase() ?? '';
  let resourceType: 'mana' | 'energy' | 'vigor' = 'vigor';
  let resourceName = 'Vigor';

  if (
    normalizedClass === 'mage' ||
    normalizedClass === 'mago' ||
    normalizedClass === 'priest' ||
    normalizedClass === 'sacerdote'
  ) {
    resourceType = 'mana';
    resourceName = 'Mana';
  } else if (
    normalizedClass === 'rogue' ||
    normalizedClass === 'ladino' ||
    normalizedClass === 'hunter' ||
    normalizedClass === 'caçador' ||
    normalizedClass === 'cacador'
  ) {
    resourceType = 'energy';
    resourceName = 'Energia';
  } else {
    resourceType = 'vigor';
    resourceName = 'Vigor';
  }

  const safeMaxEnergy = Math.max(1, maxEnergy || 100);
  const energyPct = Math.max(0, Math.min(100, (energy / safeMaxEnergy) * 100));

  // Buffs e estados temporários
  const isPoisoned = (poisonUntil ?? 0) > Date.now();
  const isStealthed = (stealthUntil ?? 0) > Date.now();
  const poisonSec = Math.ceil(((poisonUntil ?? 0) - Date.now()) / 1000);
  const now = Date.now();
  const meal = activeFoodBuff(foodBuff, foodBuffUntil, now);
  const mealSeconds = Math.max(0, Math.ceil((foodBuffUntil - now) / 1000));
  const mealTime = `${Math.floor(mealSeconds / 60)}:${String(mealSeconds % 60).padStart(2, '0')}`;
  const hasBuffs = meal || isPoisoned || isStealthed || normalizedClass === 'rogue';

  return (
    <div
      className="character-status-panel"
      role="region"
      aria-label="Status e Recursos do Personagem"
    >
      {/* 1. Indicador de Nível com linha nítida e barra sutil de XP */}
      <div className="status-level-row">
        <div className="status-level-badge-container">
          <span className="status-level-caption">{warrior ? 'NÍVEL DE COMBATE' : 'NÍVEL'}</span>
          <strong className="status-level-number">{currentLevel}</strong>
        </div>
        <div
          className="status-xp-track"
          title={`Progresso de XP: ${xpProgress} / ${xpNeeded} XP (${Math.round(xpPct)}%)`}
          aria-label={`Experiência: ${xpProgress} de ${xpNeeded}`}
        >
          <div
            className="status-xp-fill"
            style={{ width: `${xpPct}%` }}
          />
        </div>
        <span className="status-xp-percentage">{Math.round(xpPct)}%</span>
      </div>

      {/* Seção das Barras Principais (HP e Recurso com larguras simétricas) */}
      <div className="status-bars-group">
        {/* 2. Barra de Vida (HP) com gradiente vermelho rubi, ghost bar e gloss */}
        <div
          className="status-bar status-health-bar"
          role="progressbar"
          aria-label="Vida"
          aria-valuenow={health}
          aria-valuemin={0}
          aria-valuemax={safeMaxHealth}
          title={`Vida: ${health} / ${safeMaxHealth} HP`}
        >
          <div
            className="status-bar-ghost"
            style={{ width: `${ghostHealthPct}%` }}
            aria-hidden="true"
          />
          <div
            className="status-bar-fill health-fill"
            style={{ width: `${healthPct}%` }}
          />
          <div className="status-bar-gloss" aria-hidden="true" />
          <span className="status-bar-text" data-testid="player-health">
            {health} / {safeMaxHealth} HP
          </span>
        </div>

        {/* 3. Barra de Recursos (Mana / Energia / Vigor) com a mesma largura */}
        <div
          className={`status-bar status-resource-bar resource-${resourceType}`}
          role="progressbar"
          aria-label={resourceName}
          aria-valuenow={energy}
          aria-valuemin={0}
          aria-valuemax={safeMaxEnergy}
          title={`${resourceName}: ${energy} / ${safeMaxEnergy}`}
        >
          <div
            className={`status-bar-fill resource-fill fill-${resourceType}`}
            style={{ width: `${energyPct}%` }}
          />
          <div className="status-bar-gloss" aria-hidden="true" />
          <span
            className="status-bar-text"
            data-testid={resourceType === 'energy' ? 'rogue-energy' : undefined}
          >
            {energy} / {safeMaxEnergy} {resourceName}
          </span>
        </div>
      </div>

      {/* 4. Buffs Ativos */}
      {hasBuffs && (
        <div className="status-buffs-row" aria-label="Efeitos e buffs ativos">
          {meal && (
            <span className="status-buff-badge buff-passive" title={meal.description} data-testid="food-buff">
              🍲 {meal.label} {mealTime}
            </span>
          )}
          {isPoisoned && (
            <span className="status-buff-badge buff-poison" title="Efeito de Veneno Ativo">
              🧪 Veneno {poisonSec}s
            </span>
          )}
          {isStealthed ? (
            <span className="status-buff-badge buff-stealth" title="Furtividade Ativa">
              👤 Furtivo
            </span>
          ) : (
            normalizedClass === 'rogue' && (
              <span className="status-buff-badge buff-passive" title="Passiva do Ladino">
                🗡️ Combo 3
              </span>
            )
          )}
        </div>
      )}

      {/* 5. Rodapé utilitário organizado em linha única rigorosa */}
      <div className="status-footer-line">
        <div
          className="status-gold-plaque"
          title={`Moedas de Ouro: ${gold}`}
          aria-label={`${gold} moedas de ouro`}
        >
          <span className="gold-coin-icon" aria-hidden="true">🪙</span>
          <strong className="gold-amount">{gold}</strong>
        </div>

        <div
          data-testid="connection-status"
          className="status-connection-badge"
          title={status === 'connected' ? 'Conexão ativa com o servidor' : 'Tentando reconectar'}
        >
          <span
            className={`status-dot ${status === 'connected' ? 'online' : 'connecting'}`}
            aria-hidden="true"
          />
          <span className="status-connection-text">
            {status === 'connected' ? 'Conectado' : 'Reconectando…'} ·{' '}
            <b data-testid="player-count">{playerCount} / 16</b>
          </span>
        </div>
      </div>
    </div>
  );
}
