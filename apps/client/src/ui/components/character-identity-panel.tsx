import { CLASSES, type CharacterClass } from '@aetheria/shared';

export interface CharacterIdentityPanelProps {
  name: string;
  characterClass?: string;
  onOpenCharacterSheet: () => void;
}

/**
 * Obtém os dados de exibição da classe (nome, ícone e título).
 */
function getClassDisplay(characterClass?: string): {
  name: string;
  icon: string;
  title: string;
} {
  const normalized = characterClass?.toLowerCase() ?? '';

  if (normalized === 'mage' || normalized === 'mago') {
    return { name: 'Mago', icon: '✨', title: 'Erudito Arcano' };
  }
  if (normalized === 'warrior' || normalized === 'guerreiro') {
    return { name: 'Guerreiro', icon: '⚔️', title: 'Defensor de Brumavale' };
  }
  if (normalized === 'rogue' || normalized === 'ladino') {
    return { name: 'Ladino', icon: '🗡️', title: 'Batedor das Sombras' };
  }
  if (
    normalized === 'hunter' ||
    normalized === 'caçador' ||
    normalized === 'cacador'
  ) {
    return { name: 'Caçador', icon: '🏹', title: 'Rastreador da Floresta' };
  }
  if (normalized === 'priest' || normalized === 'sacerdote') {
    return { name: 'Sacerdote', icon: '🌟', title: 'Guardião da Luz' };
  }

  if (normalized in CLASSES) {
    const def = CLASSES[normalized as CharacterClass];
    return {
      name: def.name,
      icon: def.icon,
      title: def.title,
    };
  }

  return {
    name: 'Aventureiro',
    icon: '🛡️',
    title: 'Explorador de Brumavale',
  };
}

/**
 * Painel de identificação pura do herói de Brumavale.
 * Focado exclusivamente em:
 * 1. Nome do personagem (destaque com tipografia medieval dourada)
 * 2. Classe do personagem (ex: 'Classe: Mago', 'Classe: Guerreiro', etc.)
 * 3. Ícone temático da classe
 */
export function CharacterIdentityPanel({
  name,
  characterClass,
  onOpenCharacterSheet,
}: CharacterIdentityPanelProps) {
  const classDisplay = getClassDisplay(characterClass);

  return (
    <div
      role="button"
      tabIndex={0}
      className="character-identity-panel"
      aria-label={`Identidade do herói: ${name}, Classe: ${classDisplay.name}. Pressione Enter ou clique para abrir a ficha de equipamentos e atributos.`}
      title="Ficha do Personagem & Equipamentos (Atalho: C)"
      onClick={onOpenCharacterSheet}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenCharacterSheet();
        }
      }}
    >
      <div className="identity-panel-inner">
        {/* Ícone ornamental de brasão da classe */}
        <div className="identity-crest-wrapper" aria-hidden="true">
          <span className="identity-class-crest">{classDisplay.icon}</span>
        </div>

        {/* Informações textuais de identificação */}
        <div className="identity-text-details">
          <h2 className="identity-character-name" title={name}>
            {name}
          </h2>
          <div className="identity-character-class-line" title={classDisplay.title}>
            <span className="identity-class-prefix">Classe:</span>
            <span className="identity-class-value">{classDisplay.name}</span>
          </div>
        </div>

        {/* Indicador de ação / atalho sutil */}
        <div className="identity-action-indicator" title="Atalho C">
          <kbd className="identity-shortcut-badge">C</kbd>
        </div>
      </div>
    </div>
  );
}
