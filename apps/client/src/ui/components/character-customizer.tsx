import {
  CLASSES,
  CHARACTER_CLASSES,
  MAGE_SKILLS,
  type MageSkillId,
  type CharacterClass,
  type Cosmetics,
} from '@aetheria/shared';
import { useState } from 'react';
import { CharacterPortrait } from './character-portrait';
import type { Facing } from '../../game/characters/animation';
import type { WarriorAnimation } from '../../game/characters/WarriorAnimations';
export { CharacterPortrait } from './character-portrait';

const palettes = {
  clothingColor: [
    '#c4d597',
    '#578ba7',
    '#b76a52',
    '#7d699a',
    '#d4ad63',
    '#384f59',
    '#8b4513',
    '#2d4a22',
  ],
  hairColor: [
    '#59422f',
    '#221e21',
    '#bf9253',
    '#cfbda7',
    '#a34c35',
    '#5e6f8a',
    '#8b3a62',
    '#d8cfc4',
  ],
  skinColor: [
    '#f7d9bc',
    '#e8b992',
    '#d49d70',
    '#b8794f',
    '#915433',
    '#6b3a20',
    '#4a2614',
    '#e2c6a6',
  ],
  eyeColor: [
    '#2b4d59',
    '#2e6f9e',
    '#2b7a4b',
    '#7a4928',
    '#382417',
    '#687a85',
    '#72498b',
    '#9e2b3e',
  ],
};

export function CharacterCustomizer({
  look,
  onChange,
  selectedClass,
  onClassChange,
  isCreating = true,
}: {
  look: Cosmetics;
  onChange: (look: Cosmetics) => void;
  selectedClass?: CharacterClass;
  onClassChange?: (newClass: CharacterClass) => void;
  isCreating?: boolean;
}) {
  const [direction, setDirection] = useState<Facing>('down');
  const [walking, setWalking] = useState(false);
  const [mageSpell, setMageSpell] = useState<MageSkillId>();
  const mage = selectedClass === 'mage';
  const warrior = selectedClass === 'warrior';
  const [warriorAnimation, setWarriorAnimation] = useState<WarriorAnimation>();

  return (
    <div className="character-workshop">
      {onClassChange && isCreating && (
        <fieldset className="class-selection-section">
          <legend>Escolha sua Classe Inicial</legend>
          <div className="class-cards-grid" role="radiogroup" aria-label="Classe inicial">
            {CHARACTER_CLASSES.filter((c) => c !== 'rogue').map((classId) => {
              const def = CLASSES[classId];
              const isSelected = (selectedClass ?? 'warrior') === classId;
              return (
                <button
                  type="button"
                  key={classId}
                  role="radio"
                  aria-checked={isSelected}
                  className={`class-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => onClassChange(classId)}
                >
                  <div className="class-card-icon">{def.icon}</div>
                  <div className="class-card-header">
                    <h4>{def.name}</h4>
                    <span className="class-card-title">{def.title}</span>
                  </div>
                  <p className="class-card-desc">{def.description}</p>
                  <div className="class-card-footer">
                    <span className="class-badge">
                      Atributos: {def.primaryAttributes}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="customizer-split">
        <div className="portrait-stage">
          <span>SEU EXPLORADOR</span>
          <CharacterPortrait
            characterClass={selectedClass}
            look={look}
            direction={direction}
            walking={walking}
            mageSpell={mage ? mageSpell : undefined}
            warriorAnimation={warrior ? warriorAnimation : undefined}
          />
          <div
            className="portrait-directions"
            role="group"
            aria-label="Direção da prévia"
          >
            {(
              [
                ['down', 'Frente'],
                ['left', 'Esquerda'],
                ['up', 'Costas'],
                ['right', 'Direita'],
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-label={`Ver de ${label.toLowerCase()}`}
                aria-pressed={direction === value}
                onClick={() => setDirection(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className="portrait-motion"
            type="button"
            aria-pressed={walking}
            onClick={() => {
              setWalking(!walking);
              setMageSpell(undefined);
              setWarriorAnimation(undefined);
            }}
          >
            {walking ? 'Parar caminhada' : 'Testar caminhada'}
          </button>
          {mage && (
            <label>
              Feitiço de demonstração
              <select value={mageSpell ?? ''} onChange={(event) => {
                setMageSpell((event.target.value || undefined) as MageSkillId | undefined);
                setWalking(false);
              }}>
                <option value="">Nenhum</option>
                {Object.values(MAGE_SKILLS).map((spell) => (
                  <option key={spell.id} value={spell.id}>{spell.name}</option>
                ))}
              </select>
            </label>
          )}
          {warrior && <label>
            Animação do Guerreiro
            <select value={warriorAnimation ?? ''} onChange={event => {
              setWarriorAnimation((event.target.value || undefined) as WarriorAnimation | undefined);
              setWalking(false);
            }}>
              <option value="">Repouso</option>
              <option value="run">Corrida</option>
              <option value="slice">Ataque</option>
              <option value="crush">Golpe pesado</option>
              <option value="shield_bash">Golpe de escudo</option>
              <option value="bulwark">Muralha</option>
              <option value="taunt">Provocação</option>
            </select>
          </label>}
          <small>O mesmo sprite utilizado no jogo</small>
        </div>

        <div className="color-options">
          <fieldset className="modular-options-group">
            <legend>{mage ? 'Visual do aprendiz' : warrior ? 'Visual do guerreiro' : 'Peças Modulares'}</legend>
            <div className="modular-controls-grid">
              <label>
                Corpo
                <select
                  aria-label="Corpo do personagem"
                  value={look.gender ?? 'male'}
                  onChange={(e) =>
                    onChange({
                      ...look,
                      gender: e.target.value as 'male' | 'female',
                    })
                  }
                >
                  <option value="male">Masculino</option>
                  <option value="female">Feminino</option>
                </select>
              </label>

              {!mage && !warrior && <><label>
                Cabelo
                <select
                  aria-label="Estilo de cabelo"
                  value={look.hairStyle === 'bun' ? 'long' : look.hairStyle}
                  onChange={(e) =>
                    onChange({
                      ...look,
                      hairStyle: e.target.value as Cosmetics['hairStyle'],
                    })
                  }
                >
                  <option value="short">Curto</option>
                  <option value="long">Rabo de Cavalo</option>
                  <option value="none">Nenhum (Careca)</option>
                </select>
              </label>

              <label>
                Traje
                <select
                  aria-label="Traje do personagem"
                  value={look.outfit ?? 'roupa-viajante'}
                  onChange={(e) =>
                    onChange({
                      ...look,
                      outfit: e.target.value,
                    })
                  }
                >
                  <option value="roupa-viajante">Roupa de Viajante</option>
                  <option value="armadura-couro">Armadura de Couro</option>
                  <option value="none">Nenhum (Apenas Base)</option>
                </select>
              </label>

              <label>
                Arma
                <select
                  aria-label="Arma empunhada"
                  value={look.weapon ?? 'espada'}
                  onChange={(e) =>
                    onChange({
                      ...look,
                      weapon: e.target.value,
                    })
                  }
                >
                  <option value="espada">Espada de Aço</option>
                  <option value="machado">Machado de Batalha</option>
                  <option value="cajado">Cajado Arcano</option>
                  <option value="none">Nenhuma (Desarmado)</option>
                </select>
              </label>
              </>}
            </div>
          </fieldset>

          {!mage && !warrior && <>
          {(
            [
              ['clothingColor', 'Cor da roupa'],
              ['hairColor', 'Cor do cabelo'],
              ['skinColor', 'Tom de pele'],
              ['eyeColor', 'Cor dos olhos'],
            ] as const
          ).map(([key, label]) => (
            <fieldset key={key}>
              <legend>{label}</legend>
              <div className="swatches">
                {palettes[key].map((color, n) => (
                  <button
                    type="button"
                    key={color}
                    aria-label={`${label} opção ${n + 1}`}
                    aria-pressed={look[key] === color}
                    style={{ background: color }}
                    onClick={() => onChange({ ...look, [key]: color })}
                  />
                ))}
                <input
                  aria-label={label}
                  type="color"
                  value={look[key] ?? palettes[key][0]}
                  onChange={(e) => onChange({ ...look, [key]: e.target.value })}
                />
              </div>
            </fieldset>
          ))}
          <button
            type="button"
            className="shuffle-look"
            onClick={() => {
              const r = crypto.getRandomValues(new Uint8Array(8));
              const genders: ('male' | 'female')[] = ['male', 'female'];
              const outfits = ['roupa-viajante', 'armadura-couro'];
              const hairStyles: Cosmetics['hairStyle'][] = ['short', 'long', 'none'];
              const weapons = ['espada', 'machado', 'cajado'];
              onChange({
                ...look,
                clothingColor: palettes.clothingColor[r[0]! % palettes.clothingColor.length]!,
                hairColor: palettes.hairColor[r[1]! % palettes.hairColor.length]!,
                skinColor: palettes.skinColor[r[2]! % palettes.skinColor.length]!,
                eyeColor: palettes.eyeColor[r[3]! % palettes.eyeColor.length]!,
                gender: genders[r[4]! % genders.length]!,
                outfit: outfits[r[5]! % outfits.length]!,
                hairStyle: hairStyles[r[6]! % hairStyles.length]!,
                weapon: weapons[r[7]! % weapons.length]!,
              });
            }}
          >
            Aleatorizar aparência
          </button>
          </>}
        </div>
      </div>
    </div>
  );
}
