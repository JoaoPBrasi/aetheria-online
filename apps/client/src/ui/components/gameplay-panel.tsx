import { useState, useSyncExternalStore } from 'react';
import {
  ITEMS,
  RESOURCES,
  WEAPON_DAMAGE,
  isFood,
  foodDescription,
  interaction,
  PROFESSION_NAMES,
  levelForXp,
  XP_PER_LEVEL,
  getEquipmentSlot,
} from '@aetheria/shared';
import { gameBridge } from '../../game/managers/game-bridge';
import type { WorldConnection } from '../../game/networking/world-connection';
import { FarmingPanel } from './farming-panel';
import { ItemIcon } from './medieval-art';
import type { WarriorConsumableSettings } from '../warrior-consumables';
export function GameplayPanel({
  connection,
  section = 'all',
  quickItems,
}: {
  connection: WorldConnection | null;
  section?: 'all' | 'bag' | 'farm';
  quickItems?: WarriorConsumableSettings;
}) {
  const state = useSyncExternalStore(
    gameBridge.subscribe,
    gameBridge.getSnapshot,
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [destination, setDestination] = useState(1);
  const [quantity, setQuantity] = useState(1);
  const snapshot = state.gameplay;
  if (!snapshot)
    return state.status === 'connected' ? (
      <section className="gameplay-panel">
        <p>{state.gameplayError ?? 'Carregando mochila…'}</p>
        <button onClick={() => connection?.refresh()}>Carregar mochila</button>
      </section>
    ) : null;
  const disabled =
    state.status !== 'connected' || state.actionPending || state.questPending;
  const source = snapshot.inventory.find((s) => s.index === selected);
  const consumable = source && isFood(source.itemId) ? source.itemId : undefined;
  return (
    <section
      className={`gameplay-panel${section === 'bag' ? ' inventory-paper' : ''}`}
      aria-label={
        section === 'bag' ? 'Itens da mochila' : 'Inventário e profissões'
      }
    >
      {section !== 'farm' && (
        <>
          {section !== 'bag' && (
            <h2>
              Mochila <small>24 espaços</small>
            </h2>
          )}
          <div className="inventory-grid">
            {Array.from({ length: 24 }, (_, index) => {
              const item = snapshot.inventory.find((s) => s.index === index);
              return (
                <button
                  key={index}
                  type="button"
                  className={`medieval-slot${item ? ' inventory-slot-filled' : ''}`}
                  aria-pressed={selected === index}
                  aria-label={`Slot ${index + 1}${item ? `: ${ITEMS[item.itemId].name}, ${item.quantity}` : ': vazio'}`}
                  title={
                    item ? ITEMS[item.itemId].name : `Slot ${index + 1} vazio`
                  }
                  onClick={() => {
                    setSelected(index);
                    setQuantity(1);
                  }}
                >
                  <small aria-hidden="true">{index + 1}</small>
                  {item ? (
                    <>
                      <ItemIcon item={item.itemId} />
                      {item.quantity > 1 && (
                        <strong aria-hidden="true">{item.quantity}</strong>
                      )}
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="inventory-capacity">
            <span>Espaços ocupados</span>
            <strong>{snapshot.inventory.length} / 24</strong>
          </div>
          <div className="inventory-selection">
            {source ? (
              <div className="inventory-item-title">
                <ItemIcon item={source.itemId} />
                <strong>{ITEMS[source.itemId].name}</strong>
                {source.quantity > 1 && <span>×{source.quantity}</span>}
              </div>
            ) : (
              <p>Selecione um item para usar, equipar ou mover.</p>
            )}
            {(source?.itemId === 'sword' ||
              source?.itemId === 'iron_sword') && (
              <p>
                {WEAPON_DAMAGE[source.itemId]} de dano base por golpe. Equipe
                para usar esta espada. Sem espada equipada, o personagem saca a
                melhor da mochila ao atacar.
              </p>
            )}
            {source && isFood(source.itemId) && (
              <p>{foodDescription(source.itemId)}</p>
            )}
            {consumable && quickItems && (
              <div className="inventory-quick-assign" role="group" aria-label="Colocar no atalho">
                <span>Colocar no atalho</span>
                {([0, 1] as const).map((index) => {
                  const assigned = quickItems.slots[index] === consumable;
                  return (
                    <button type="button" key={index} aria-pressed={assigned}
                      aria-label={`${assigned ? 'Remover do atalho' : 'Colocar no atalho'} ${index + 1}`}
                      onClick={() => quickItems.onAssign(index, assigned ? null : consumable)}>
                      <kbd>{index + 1}</kbd>
                    </button>
                  );
                })}
              </div>
            )}
            {source && (
              <div className="inventory-controls">
                <label>
                  Quantidade
                  <input
                    aria-label="Quantidade a mover"
                    type="number"
                    min={1}
                    max={source?.quantity ?? 1}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                  />
                </label>
                <label>
                  Slot de destino
                  <input
                    aria-label="Slot de destino"
                    type="number"
                    min={1}
                    max={24}
                    value={destination}
                    onChange={(e) => setDestination(Number(e.target.value))}
                  />
                </label>
                <button
                  disabled={
                    disabled ||
                    !Number.isInteger(quantity) ||
                    quantity < 1 ||
                    quantity > source.quantity ||
                    !Number.isInteger(destination) ||
                    destination < 1 ||
                    destination > 24
                  }
                  onClick={() =>
                    connection?.action({
                      kind: 'transfer',
                      from: selected,
                      to: destination - 1,
                      quantity,
                    })
                  }
                >
                  Mover / dividir
                </button>
                {(ITEMS[source.itemId].tool ||
                  getEquipmentSlot(source.itemId)) && (
                  <button
                    disabled={disabled || !source}
                    onClick={() =>
                      connection?.action({ kind: 'equip', from: selected })
                    }
                  >
                    Equipar
                  </button>
                )}
                {isFood(source.itemId) && (
                  <button
                    type="button"
                    disabled={
                      disabled ||
                      (source.itemId === 'roasted_turnip' && (state.health ?? 100) >= (state.maxHealth ?? 100))
                    }
                    onClick={() =>
                      connection?.action({
                        kind: 'consume',
                        from: source.index,
                      })
                    }
                  >
                    {source.itemId === 'roasted_turnip' && (state.health ?? 100) >= (state.maxHealth ?? 100)
                      ? 'Vida cheia'
                      : `Comer ${ITEMS[source.itemId].name.toLowerCase()}`}
                  </button>
                )}
              </div>
            )}
          </div>
          {section !== 'bag' && (
            <p data-testid="equipped-tool">
              Ferramenta:{' '}
              {snapshot.equipment[0]
                ? ITEMS[snapshot.equipment[0].itemId].name
                : 'Nenhuma'}{' '}
              <button
                disabled={disabled || !snapshot.equipment.length}
                onClick={() => connection?.action({ kind: 'unequip' })}
              >
                Guardar ferramenta
              </button>
            </p>
          )}
        </>
      )}
      {section === 'all' && (
        <>
          <h3>Coleta</h3>
          <p>Aproxime-se de um recurso e use a ferramenta indicada.</p>
          <div className="resource-controls">
            {[...RESOURCES, ...(state.forage ?? [])].map((r) => {
              if (!state.position) return null;
              const target = interaction(
                snapshot,
                state.position,
                [],
                state.resources ?? {},
                state.worldTime ?? 0,
                undefined,
                r.id,
                [],
                state.forage,
              );
              if (!target) return null;
              return (
                <button
                  key={r.id}
                  disabled={disabled || !target.enabled}
                  onClick={() =>
                    connection?.action({ kind: 'gather', node: r.id })
                  }
                >
                  {target.label}
                </button>
              );
            })}
          </div>
          {state.gameplayError && <p role="alert">{state.gameplayError}</p>}
          {state.actionPending && (
            <p role="status">
              Confirmando operação…{' '}
              <button onClick={() => connection?.retryAction()}>
                Repetir solicitação
              </button>
            </p>
          )}
        </>
      )}
      {section !== 'bag' && <FarmingPanel connection={connection} />}
      {section === 'all' && (
        <>
          <h3>Profissões</h3>
          <ul>
            {snapshot.skills.map((s) => {
              const level = levelForXp(s.xp);
              return (
                <li key={s.profession}>
                  {PROFESSION_NAMES[s.profession]} · nível {level} · {s.xp} XP{' '}
                  <progress
                    aria-label={`Progresso de ${PROFESSION_NAMES[s.profession]}`}
                    value={s.xp - XP_PER_LEVEL * (level - 1) ** 2}
                    max={XP_PER_LEVEL * (level ** 2 - (level - 1) ** 2)}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
