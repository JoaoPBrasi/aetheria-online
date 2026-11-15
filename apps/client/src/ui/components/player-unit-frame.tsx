import { useEffect, useRef, useState } from 'react';
import {
  type Cosmetics,
  CLASSES,
  type CharacterClass,
  levelForXp,
  XP_PER_LEVEL,
} from '@aetheria/shared';
import { CharacterPortrait } from './character-portrait';

interface PlayerUnitFrameProps {
  name: string;
  look: Cosmetics;
  characterClass?: string;
  health: number;
  maxHealth: number;
  energy: number;
  gold: number;
  xp: number;
  status: string;
  playerCount: number;
  poisonUntil?: number;
  stealthUntil?: number;
  onOpenCharacterSheet: () => void;
}

export function PlayerUnitFrame({
  name,
  look,
  characterClass,
  health,
  maxHealth,
  energy,
  gold,
  xp,
  status,
  playerCount,
  poisonUntil,
  stealthUntil,
  onOpenCharacterSheet,
}: PlayerUnitFrameProps) {
  const currentLevel = levelForXp(xp);
  const classDef = characterClass && characterClass in CLASSES
    ? CLASSES[characterClass as CharacterClass]
    : null;

  // Cálculo da porcentagem de vida e energia
  const healthPct = Math.max(0, Math.min(100, (health / (maxHealth || 100)) * 100));
  const energyPct = Math.max(0, Math.min(100, energy));

  // Ghost bar: guarda a vida exibida no rastro de dano
  const [ghostHealthPct, setGhostHealthPct] = useState(healthPct);
  const ghostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (healthPct < ghostHealthPct) {
      // Tomou dano: espera 500ms e encolhe o rastro suavemente
      if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
      ghostTimerRef.current = setTimeout(() => {
        setGhostHealthPct(healthPct);
      }, 500);
    } else {
      // Curou ou vida aumentou: atualiza rastro instantaneamente
      if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
      setGhostHealthPct(healthPct);
    }
    return () => {
      if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
    };
  }, [healthPct]);

  // Cálculo de XP para o próximo nível
  const currentLevelBaseXp = Math.pow(currentLevel - 1, 2) * XP_PER_LEVEL;
  const nextLevelBaseXp = Math.pow(currentLevel, 2) * XP_PER_LEVEL;
  const xpNeeded = nextLevelBaseXp - currentLevelBaseXp;
  const xpProgress = Math.max(0, xp - currentLevelBaseXp);

  const isPoisoned = (poisonUntil ?? 0) > Date.now();
  const isStealthed = (stealthUntil ?? 0) > Date.now();
  const poisonSec = Math.ceil(((poisonUntil ?? 0) - Date.now()) / 1000);

  return (
    <div className="hud-identity player-unit-frame" aria-label="Identidade do Jogador">
      {/* Moldura do Retrato Ornamental com Distintivo de Nível */}
      <div className="unit-frame-portrait-shell">
        <button
          type="button"
          className="hud-avatar unit-frame-avatar"
          title="Equipamentos & Atributos (C)"
          aria-label="Abrir ficha do personagem"
          onClick={onOpenCharacterSheet}
        >
          <CharacterPortrait look={look} animated={false} characterClass={characterClass} />
        </button>

        {/* Distintivo de Nível (Level Badge) em alto relevo */}
        <div
          className="hud-level-badge"
          title={`Nível ${currentLevel} · Progresso de XP: ${xpProgress} / ${xpNeeded} XP`}
          aria-label={`Nível ${currentLevel}`}
        >
          <span className="level-badge-inner">{currentLevel}</span>
        </div>
      </div>

      {/* Dados do Herói: Nome, Classe, Barras de Recursos e Status */}
      <div className="unit-frame-details">
        {/* Cabeçalho de Identidade */}
        <div className="unit-frame-header">
          <strong className="unit-frame-name" title={name}>{name}</strong>
          <span className="unit-frame-class" title={classDef?.description ?? 'Aventureiro de Brumavale'}>
            <span className="class-crest-icon">{classDef?.icon ?? '🛡️'}</span>
            {classDef?.title ?? 'Explorador de Brumavale'}
          </span>
        </div>

        {/* Barra de Vida (HP) com Efeito Ghost Bar e Gloss */}
        <div
          className="hud-health-bar unit-frame-health-bar"
          title={`Vida: ${health}/${maxHealth} HP`}
        >
          {/* Ghost Bar (Rastro de perda de vida) */}
          <div
            className="hud-health-ghost"
            style={{ width: `${ghostHealthPct}%` }}
            aria-hidden="true"
          />
          {/* Preenchimento principal de vida */}
          <div
            className="hud-health-fill"
            style={{ width: `${healthPct}%` }}
          />
          {/* Brilho volumétrico de chanfro */}
          <div className="hud-bar-gloss" aria-hidden="true" />
          <span className="hud-health-text" data-testid="player-health">
            {health} / {maxHealth} HP
          </span>
        </div>

        {/* Barra de Recursos de Classe (Energia / Mana) */}
        {characterClass === 'rogue' ? (
          <div
            className="rogue-energy-bar unit-frame-resource-bar resource-energy"
            role="progressbar"
            aria-label="Energia"
            aria-valuenow={energy}
            aria-valuemin={0}
            aria-valuemax={100}
            title={`Energia: ${energy} / 100`}
          >
            <i style={{ width: `${energyPct}%` }} />
            <div className="hud-bar-gloss" aria-hidden="true" />
            <span className="unit-frame-resource-text" data-testid="rogue-energy">
              {energy} / 100 Energia
            </span>
          </div>
        ) : characterClass === 'mage' ? (
          <div
            className="mage-mana-bar unit-frame-resource-bar resource-mana"
            role="progressbar"
            aria-label="Mana"
            aria-valuenow={energy}
            aria-valuemin={0}
            aria-valuemax={100}
            title={`Mana: ${energy} / 100`}
          >
            <i style={{ width: `${energyPct}%` }} />
            <div className="hud-bar-gloss" aria-hidden="true" />
            <span className="unit-frame-resource-text">
              {energy} / 100 Mana
            </span>
          </div>
        ) : (
          <div
            className="warrior-fury-bar unit-frame-resource-bar resource-vigor"
            role="progressbar"
            aria-label="Vigor"
            aria-valuenow={energy}
            aria-valuemin={0}
            aria-valuemax={100}
            title={`Vigor: ${energy} / 100`}
          >
            <i style={{ width: `${energyPct}%` }} />
            <div className="hud-bar-gloss" aria-hidden="true" />
            <span className="unit-frame-resource-text">
              {energy} / 100 Vigor
            </span>
          </div>
        )}

        {/* Buffs e Condições Ativas (se houver) */}
        {characterClass === 'rogue' && (
          <div className="rogue-buffs unit-frame-buffs">
            {isPoisoned && (
              <span className="buff-tag buff-poison">
                🧪 Veneno {poisonSec}s
              </span>
            )}
            {isStealthed ? (
              <span className="buff-tag buff-stealth">
                👤 Furtivo
              </span>
            ) : (
              <span className="buff-tag buff-passive">
                🗡️ Combo 3 golpes
              </span>
            )}
          </div>
        )}

        {/* Rodapé: Moedas de Ouro, Status do Servidor e Jogadores */}
        <div className="unit-frame-footer">
          <span className="hud-gold-counter unit-frame-gold-plaque" title="Moedas de Ouro acumuladas">
            <span className="gold-coin-icon">🪙</span>
            <strong className="gold-amount">{gold}</strong>
          </span>

          <small data-testid="connection-status" className="unit-frame-network">
            <span className={`status-dot ${status === 'connected' ? 'online' : 'connecting'}`} />
            {status === 'connected' ? 'Conectado' : 'Reconectando…'} ·{' '}
            <b data-testid="player-count">{playerCount} / 16</b>
          </small>
        </div>
      </div>
    </div>
  );
}
