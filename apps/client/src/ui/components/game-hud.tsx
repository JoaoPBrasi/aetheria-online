import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  hasTool,
  isFood,
  ITEMS,
  interaction,
  nearbyFarmTarget,
  cropStatusLabel,
  PROFESSION_NAMES,
  levelForXp,
  combatLevel,
  TALENT_XP,
  XP_PER_LEVEL,
  WORLD_REGIONS,
  SIGNPOSTS,
  type Signpost,
  TREASURE_CHESTS,
  TILE_SIZE,
  basicAttackRange,
  isNearRestCampfire,
  CRAFTING_STATIONS,
  craftingStationRange,
  type CraftingStationId,
  type Cosmetics,
  cycleNextTarget,
  COMBAT_SKILLS,
  DEFAULT_WARRIOR_BUILD,
  warriorSkillHint,
  skillsForClass, isRogueSkill,
  type SkillId,
  type FoodId,
  type PartyCommand,
} from '@aetheria/shared';
import { gameBridge } from '../../game/managers/game-bridge';
import type { WorldConnection } from '../../game/networking/world-connection';
import { audioManager } from '../../game/audio/audio-manager';
import { AudioModal } from './audio-modal';
import { ChatBox } from './chat-box';
import { GameplayPanel } from './gameplay-panel';
import { CraftingPanel } from './crafting-panel';
import { DialogueModal } from './dialogue-modal';
import { CastBar } from './cast-bar';
import { Hotbar } from './hotbar';
import { WarriorCombatBar, WarriorConsumableBar } from './warrior-combat-bar';
import {
  readWarriorConsumables,
  saveWarriorConsumables,
  type ConsumableIndex,
  type WarriorConsumables,
} from '../warrior-consumables';
import { Minimap } from './minimap';
import { TargetFrame } from './target-frame';
import { QuestTracker } from './quest-tracker';
import { QuestJournal } from './quest-journal';
import { SeedPicker } from './seed-picker';
import { CharacterSheet } from './character-sheet';
import { usePanelLayout } from './panel-layout';
import { TalentPanel } from './talent-panel';
import { PartyFrames, PartyInviteNotice, PartyPanel } from './party-panel';
import { CharacterIdentityPanel } from './character-identity-panel';
import { CharacterStatusPanel } from './character-status-panel';
import { MobileControls } from './mobile-controls';
import { ShopModal } from './shop-modal';
import { ZoneBanner } from './zone-banner';
import { SignpostModal } from './signpost-modal';
import { soloGuide } from '../solo-guide';
import {
  activeQuests,
  readHiddenQuests,
  saveHiddenQuests,
} from '../quest-tracking';
export function GameHud({
  connection,
  name,
  look,
  characterId,
  ready,
  onExit,
}: {
  connection: WorldConnection | null;
  name: string;
  look: Cosmetics;
  characterId: string;
  ready: boolean | null;
  onExit: () => void;
}) {
  const s = useSyncExternalStore(gameBridge.subscribe, gameBridge.getSnapshot);
  const region =
    s.position &&
    WORLD_REGIONS.find(
      (r) =>
        s.position!.x / TILE_SIZE >= r.x &&
        s.position!.x / TILE_SIZE < r.x + r.w &&
        s.position!.y / TILE_SIZE >= r.y &&
        s.position!.y / TILE_SIZE < r.y + r.h,
    );
  const [panel, setPanel] = useState<
    | 'bag'
    | 'equipment'
    | 'skills'
    | 'talents'
    | 'farm'
    | 'seeds'
    | 'crafting'
    | 'dialogue'
    | 'quests'
    | 'party'
    | 'audio'
    | 'shop'
    | null
  >(null);
  const characterPanel = panel === 'bag' || panel === 'equipment';
  const layout = usePanelLayout(characterPanel ? panel : null);
  const showModal =
    panel !== 'dialogue' &&
    panel !== 'audio' &&
    panel !== 'seeds' &&
    panel !== 'shop';
  const [hiddenQuests, setHiddenQuests] = useState(() =>
    readHiddenQuests(characterId),
  );
  const toggleQuest = (questId: string) => {
    const next = hiddenQuests.includes(questId)
      ? hiddenQuests.filter((id) => id !== questId)
      : [...hiddenQuests, questId];
    setHiddenQuests(next);
    saveHiddenQuests(characterId, next);
  };
  const [craftStation, setCraftStation] =
    useState<CraftingStationId>('workbench-plaza');
  const [dialogueNpc, setDialogueNpc] = useState<string | null>(null);
  const [activeSignpost, setActiveSignpost] = useState<Signpost | null>(null);
  const [seedPlotId, setSeedPlotId] = useState<string>();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const sendParty = (command: PartyCommand) => connection?.sendParty(command);
  const [skillCooldowns, setSkillCooldowns] = useState<
    Partial<Record<SkillId, number>>
  >({});
  const [quickSlots, setQuickSlots] = useState(() => readWarriorConsumables(characterId));
  const assignQuickSlot = (index: ConsumableIndex, item: FoodId | null) => {
    const next: WarriorConsumables = [...quickSlots];
    next[index] = item;
    setQuickSlots(next);
    saveWarriorConsumables(characterId, next);
  };
  const useQuickSlot = (index: ConsumableIndex) => {
    const item = quickSlots[index];
    const state = gameBridge.getSnapshot();
    if (!item || panel || state.gameplay?.class !== 'warrior' || (state.health ?? 0) <= 0) return;
    if (item === 'roasted_turnip' && (state.health ?? 100) >= (state.maxHealth ?? 100)) return;
    const slot = state.gameplay.inventory.find((entry) => entry.itemId === item);
    if (slot) connection?.action({ kind: 'consume', from: slot.index });
  };

  const triggerSkill = (skillId: SkillId) => {
    const config = COMBAT_SKILLS[skillId];
    if (!config) return;
    if (isRogueSkill(skillId)) {
      const snap = gameBridge.getSnapshot();
      if (snap.actionPending || (snap.health ?? 0) <= 0) return;
      if ((snap.energy ?? 100) < (config.energyCost ?? 0)) { gameBridge.update({ gameplayError: 'Energia insuficiente.' }); return; }
      if (skillId === 'shadow_strike' && !snap.currentTargetId) { gameBridge.update({ gameplayError: 'Selecione um monstro vivo.' }); return; }
      audioManager.unlockAudio();
      connection?.action({ kind: 'skill', skillId, ...(skillId === 'shadow_strike' ? { targetId: snap.currentTargetId } : {}) });
      return;
    }

    const now = Date.now();
    const readyAt = skillCooldowns[skillId] ?? 0;
    if (now < readyAt) {
      const waitSec = ((readyAt - now) / 1000).toFixed(1);
      audioManager.playSfx('ui_click');
      gameBridge.update({
        feedback: `${config.name} em recarga (${waitSec}s).`,
        feedbackAt: now,
      });
      return;
    }

    const snap = gameBridge.getSnapshot();

    if (config.type !== 'heal' && config.type !== 'buff') {
      const targetId = snap.currentTargetId;
      if (!targetId) {
        audioManager.playSfx('ui_click');
        gameBridge.update({
          feedback: `Selecione um monstro alvo para usar ${config.name} (Clique ou Tab).`,
          feedbackAt: now,
        });
        return;
      }

      if (snap.position && snap.monsters) {
        const targetMonster = snap.monsters.find((m) => m.id === targetId);
        if (targetMonster) {
          const dist = Math.hypot(
            targetMonster.x - snap.position.x,
            targetMonster.y - snap.position.y,
          );
          if (dist > config.range) {
            audioManager.playSfx('ui_click');
            gameBridge.update({
              feedback: `Alvo muito distante para ${config.name} (${Math.round(dist)}px / ${config.range}px).`,
              feedbackAt: now,
            });
            return;
          }
        }
      }

      audioManager.unlockAudio();
      if (skillId !== 'cleave') audioManager.playSfx('strike');
      setSkillCooldowns((prev) => ({
        ...prev,
        [skillId]: now + config.cooldownMs,
      }));
      connection?.action({
        kind: 'skill',
        skillId,
        targetId,
      });
      return;
    }

    audioManager.unlockAudio();
    audioManager.playSfx('heal');
    setSkillCooldowns((prev) => ({
      ...prev,
      [skillId]: now + config.cooldownMs,
    }));
    connection?.action({
      kind: 'skill',
      skillId,
      targetId: snap.currentTargetId ?? undefined,
    });
  };

  const handlePlayerAttack = () => {
    const snap = gameBridge.getSnapshot();
    if (snap.status !== 'connected' || (snap.health ?? 0) <= 0) return;
    if (snap.gameplay?.class === 'warrior') {
      gameBridge.warriorCommand?.({ kind: 'attack' }, true);
      return;
    }

    audioManager.unlockAudio();
    audioManager.playSfx('strike');
    gameBridge.animateCharacter?.({ kind: 'attack' });

    let targetId = snap.currentTargetId;
    let monster = snap.monsters?.find(
      (m) => m.id === targetId && m.state !== 'dead' && m.health > 0,
    );

    // Se não houver alvo ativo ou se o alvo já foi derrotado, foca o monstro vivo mais próximo
    if (!monster && snap.monsters && snap.position) {
      const nextId = cycleNextTarget(snap.monsters, null, snap.position, 500);
      if (nextId) {
        targetId = nextId;
        monster = snap.monsters.find((m) => m.id === nextId);
        gameBridge.selectTarget(nextId);
      }
    }

    if (monster && snap.position) {
      const monsterName = monster.id.includes('orc')
        ? 'Orc'
        : monster.id.includes('skeleton')
          ? 'Esqueleto'
          : 'Slime do Campo';
      const dist = Math.hypot(
        monster.x - snap.position.x,
        monster.y - snap.position.y,
      );
      const pClass = snap.gameplay?.class;
      const attackRange = basicAttackRange(pClass);
      if (dist <= attackRange) {
        connection?.action({ kind: 'attack', targetId: monster.id });
        gameBridge.update({
          feedback: `Golpeando ${monsterName}!`,
          feedbackAt: Date.now(),
        });
        return;
      }

      // Habilidades de alcance conforme a classe
      if (pClass === 'rogue' && dist <= 140) {
        triggerSkill('shadow_strike');
        return;
      }
      if (pClass === 'mage' && dist <= COMBAT_SKILLS.magic_dart.range) {
        triggerSkill('magic_dart');
        return;
      }

      // Alvo fora de alcance
      gameBridge.update({
        feedback: `Aproxime-se de ${monsterName} (${Math.round(dist)}px / ${pClass === 'mage' ? COMBAT_SKILLS.magic_dart.range : attackRange}px) para acertar!`,
        feedbackAt: Date.now(),
      });
      return;
    }

    gameBridge.update({
      feedback:
        'Golpe no ar! Aproxime-se de um monstro ou use "Alvo" para focar.',
      feedbackAt: Date.now(),
    });
  };
  const cast = useSyncExternalStore(
    gameBridge.subscribeCast,
    gameBridge.getCast,
  );
  const casting = cast?.status === 'channeling';
  const close = useRef<HTMLButtonElement>(null);
  const audioSettings = useSyncExternalStore(
    audioManager.subscribe,
    audioManager.getSnapshot,
  );
  const guide =
    s.status === 'connected' && s.position && s.quests
      ? soloGuide(
          s.quests,
          s.position,
          hiddenQuests,
          s.gameplay,
          s.plots,
          s.worldTime,
        )
      : undefined;
  const position = s.position;
  const threatened =
    position &&
    s.monsters?.some(
      (monster) =>
        monster.state === 'windup' &&
        monster.targetId === characterId &&
        Math.hypot(position.x - monster.x, position.y - monster.y) <=
          (monster.telegraph?.range ?? monster.attackRange) + 9,
    );
  const nearby = gameBridge.getNearbyInteraction();
  useEffect(() => {
    gameBridge.update({ inputBlocked: !!panel });
    if (panel) close.current?.focus();
    return () => gameBridge.update({ inputBlocked: false });
  }, [panel]);
  useEffect(() => {
    const act: NonNullable<typeof gameBridge.interact> = (target, options) => {
      const now = gameBridge.getSnapshot();
      const fromFarmPanel = panel === 'farm' && options?.fromFarmPanel;
      const crop = options?.crop;
      const fromSeedPicker =
        panel === 'seeds' && !!crop && target === seedPlotId;
      if (
        now.status !== 'connected' ||
        now.actionPending ||
        ((panel || now.inputBlocked) && !fromFarmPanel && !fromSeedPicker) ||
        !now.gameplay ||
        !now.position
      )
        return;

      const currentCast = gameBridge.getCast();
      if (currentCast && currentCast.status === 'channeling') return;

      const item = interaction(
        now.gameplay,
        now.position,
        now.plots ?? [],
        now.resources ?? {},
        now.worldTime ?? 0,
        crop,
        target ??
          now.currentTargetId ??
          nearbyFarmTarget(now.plots ?? [], now.farmTarget, now.position),
        now.monsters ?? [],
        now.forage,
      );
      if (fromFarmPanel && !item?.plot) return;
      if (fromSeedPicker && item?.payload.operation !== 'plant') {
        setPanel(null);
        gameBridge.update({
          feedback: 'A parcela precisa estar preparada para plantar.',
          feedbackAt: Date.now(),
        });
        return;
      }
      if (item?.plot) {
        gameBridge.update({ farmTarget: item.plot.id });
        if (target && !item.enabled) {
          gameBridge.update({ feedback: item.label, feedbackAt: Date.now() });
          return;
        }
        if (
          item.enabled &&
          item.payload.operation === 'plant' &&
          !fromSeedPicker
        ) {
          audioManager.unlockAudio();
          audioManager.playSfx('ui_open');
          setSeedPlotId(item.plot.id);
          setPanel('seeds');
          return;
        }
      }

      if (typeof target === 'string' && target.startsWith('signpost-')) {
        const post = SIGNPOSTS.find((p) => p.id === target);
        if (post && now.position) {
          const dist = Math.hypot(
            post.x - now.position.x,
            post.y - now.position.y,
          );
          if (dist <= 140) {
            audioManager.unlockAudio();
            audioManager.playSfx('ui_open');
            setActiveSignpost(post);
            return;
          } else {
            audioManager.playSfx('ui_click');
            gameBridge.update({
              feedback: `Aproxime-se de ${post.name} para lê-la (${Math.round(dist)}px / 140px).`,
              feedbackAt: Date.now(),
            });
            return;
          }
        }
      }

      if (typeof target === 'string' && target.startsWith('chest-')) {
        const chest = TREASURE_CHESTS.find((c) => c.id === target);
        if (chest && now.position) {
          const dist = Math.hypot(
            chest.x - now.position.x,
            chest.y - now.position.y,
          );
          if (dist > 80) {
            audioManager.playSfx('ui_click');
            gameBridge.update({
              feedback: `Aproxime-se de ${chest.name} para abri-lo (${Math.round(dist)}px / 76px).`,
              feedbackAt: Date.now(),
            });
            return;
          }
        }
      }

      if (!item && target && CRAFTING_STATIONS.some((st) => st.id === target)) {
        const station = CRAFTING_STATIONS.find((st) => st.id === target);
        if (station && now.position) {
          const dist = Math.hypot(
            station.x - now.position.x,
            station.y - now.position.y,
          );
          if (dist > craftingStationRange(station.type)) {
            audioManager.playSfx('ui_click');
            gameBridge.update({
              feedback: `Aproxime-se de ${station.name} para utilizá-la.`,
              feedbackAt: Date.now(),
            });
            return;
          }
        }
      }
      if (item?.enabled) {
        audioManager.unlockAudio();
        if (item.payload.kind === 'attack' && now.gameplay.class === 'warrior') {
          if (typeof item.payload.targetId === 'string') gameBridge.selectTarget(item.payload.targetId);
          gameBridge.warriorCommand?.({ kind: 'attack' }, true);
        } else if (item.payload.kind === 'gather') {
          const nodeName =
            typeof item.payload.node === 'string' ? item.payload.node : '';
          const isWood =
            nodeName.startsWith('wood') || nodeName.includes('tree');
          const isIron = nodeName.includes('iron');
          const isStone =
            nodeName.startsWith('stone') || nodeName.includes('quarry');
          const isSickle = nodeName.includes('fiber');

          let label = 'Coletando Recursos…';
          let icon = '🌿';
          let durationMs = 1500;
          let sfx: 'chop' | 'mine' | 'gather' = 'gather';

          if (isWood) {
            label = 'Derrubando Árvore…';
            icon = '🪓';
            durationMs = 2500;
            sfx = 'chop';
          } else if (isIron) {
            label = 'Extraindo Minério de Ferro…';
            icon = '⛏️';
            durationMs = 3000;
            sfx = 'mine';
          } else if (isStone) {
            label = 'Minerando Pedra…';
            icon = '⛏️';
            durationMs = 2500;
            sfx = 'mine';
          } else if (isSickle) {
            label = 'Ceifando Fibras…';
            icon = '🌾';
            durationMs = 1500;
            sfx = 'gather';
          }

          audioManager.playSfx(sfx);
          gameBridge.animateCharacter?.(item.payload);
          gameBridge.startCast({
            label,
            icon,
            durationMs,
            payload: item.payload,
            onComplete: () => {
              connection?.action(item.payload);
            },
          });
        } else if (item.payload.kind === 'farm') {
          if (fromFarmPanel || fromSeedPicker) setPanel(null);
          const op = item.payload.operation;
          let label = 'Trabalho Agrícola…';
          let icon = '🌱';
          let durationMs = 1500;

          if (op === 'prepare') {
            label = 'Lavrando o Solo…';
            icon = '🌱';
            durationMs = 1500;
          } else if (op === 'water') {
            label = 'Regando a Plantação…';
            icon = '💧';
            durationMs = 1500;
          } else if (op === 'plant') {
            label = 'Plantando Sementes…';
            icon = '🌾';
            durationMs = 1200;
          } else if (op === 'harvest') {
            label = 'Colhendo Vegetais…';
            icon = '🥕';
            durationMs = 1500;
          }

          audioManager.playSfx('gather');
          gameBridge.animateCharacter?.(item.payload);
          gameBridge.startCast({
            label,
            icon,
            durationMs,
            payload: item.payload,
            onComplete: () => {
              connection?.action(item.payload);
            },
          });
        } else if (item.payload.kind === 'craft') {
          audioManager.playSfx('craft');
          gameBridge.animateCharacter?.(item.payload);
          gameBridge.startCast({
            label: 'Fabricando Item…',
            icon: '🔨',
            durationMs: 2500,
            payload: item.payload,
            onComplete: () => {
              connection?.action(item.payload);
            },
          });
        } else if (item.payload.kind === 'open_crafting') {
          audioManager.playSfx('ui_open');
          setCraftStation(item.payload.stationId as CraftingStationId);
          setPanel('crafting');
        } else if (item.payload.kind === 'open_dialogue') {
          audioManager.playSfx('ui_open');
          setDialogueNpc(item.payload.npcId as string);
          setPanel('dialogue');
        } else if (item.payload.kind === 'read_signpost') {
          audioManager.playSfx('ui_open');
          const post = SIGNPOSTS.find(
            (p) => p.id === (item.payload as { signpostId: string }).signpostId,
          );
          if (post) setActiveSignpost(post);
        } else if (item.payload.kind === 'open_chest') {
          const chestId = (item.payload as { chestId: string }).chestId;
          const isOpened = now.quests?.some(
            (q) => q.questId === `chest:${chestId}` && q.status === 'completed',
          );
          if (isOpened) {
            gameBridge.update({
              feedback: 'Este baú já foi saqueado!',
              feedbackAt: Date.now(),
            });
            return;
          }
          audioManager.playSfx('craft');
          gameBridge.startCast({
            label: 'Abrindo Baú de Tesouro…',
            icon: '🎁',
            durationMs: 1200,
            payload: item.payload,
            onComplete: () => {
              connection?.action(item.payload);
            },
          });
        } else {
          connection?.action(item.payload);
        }
      }
    };
    gameBridge.interact = act;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) {
          setMenuOpen(false);
          return;
        }
        if (activeSignpost) {
          setActiveSignpost(null);
          return;
        }
        if (panel) setPanel(null);
        else if (gameBridge.getSnapshot().currentTargetId) gameBridge.selectTarget(null);
        return;
      }
      // Deixa Espaço e Enter ativarem os botões da lista normalmente.
      if (panel === 'seeds') return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable=true]')
      )
        return;
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if ((panel === 'talents' || panel === 'party') && k === ' ' &&
          e.target instanceof HTMLElement && e.target.closest('button')) return;
      const warriorState = gameBridge.getSnapshot();
      if (!panel && !e.ctrlKey && !e.altKey && !e.metaKey && warriorState.gameplay?.class === 'warrior') {
        if (!e.shiftKey && (k === '1' || k === '2')) {
          e.preventDefault();
          useQuickSlot(k === '1' ? 0 : 1);
          return;
        }
        if (k === ' ') {
          e.preventDefault();
          gameBridge.warriorCommand?.({ kind: 'dodge' });
          return;
        }
        const slots = (warriorState.gameplay.warriorBuild ?? DEFAULT_WARRIOR_BUILD).skills;
        const skill = k === 'q' ? slots[0] : k === 'f' ? slots[2] :
          k === 'e' && !warriorSkillHint(slots[1], warriorState.warriorCombat, Date.now()) &&
          (slots[1] !== 'step_cut' || !gameBridge.getNearbyInteraction()) ? slots[1] : undefined;
        if (skill) {
          e.preventDefault();
          gameBridge.warriorCommand?.({ kind: 'skill', skill });
          return;
        }
      }
      const otherClass = warriorState.gameplay?.class !== 'warrior';
      if (!panel && otherClass && e.shiftKey && /^Digit[1-3]$/.test(e.code)) {
        const skill = skillsForClass(warriorState.gameplay?.class)[Number(e.code.slice(-1)) + 3];
        if (skill) { e.preventDefault(); triggerSkill(skill); return; }
      }
      const num = parseInt(k, 10);
      if (!panel && otherClass && !isNaN(num) && num >= 1 && num <= 8) {
        e.preventDefault();
        if (num >= 1 && num <= 4) {
          const skillId = skillsForClass(gameBridge.getSnapshot().gameplay?.class)[num - 1];
          if (skillId) triggerSkill(skillId);
        } else {
          // Teclas 5 a 8 acionam itens da mochila (slots 0 a 3 do inventário)
          const inventoryIndex = num - 5;
          const currentSnap = gameBridge.getSnapshot().gameplay;
          if (currentSnap) {
            const slotItem = currentSnap.inventory.find(
              (i) => i.index === inventoryIndex,
            );
            const equippedTool = currentSnap.equipment.find(
              (eq) => eq.slot === 'tool',
            )?.itemId;
            if (slotItem && isFood(slotItem.itemId)) {
              connection?.action({ kind: 'consume', from: inventoryIndex });
            } else if (slotItem && ITEMS[slotItem.itemId]?.tool) {
              if (slotItem.itemId === equippedTool) {
                connection?.action({ kind: 'unequip' });
              } else {
                connection?.action({ kind: 'equip', from: inventoryIndex });
              }
            }
          }
        }
        return;
      }
      if (k === 'm') {
        e.preventDefault();
        setMenuOpen(false);
        audioManager.unlockAudio();
        audioManager.toggleMute();
        return;
      }
      if (
        k === 'b' ||
        k === 'c' ||
        k === 'l' ||
        k === 'h' ||
        k === 'n' ||
        k === 'j' ||
        (k === 'p' && !e.ctrlKey && !e.altKey && !e.metaKey) ||
        k === 'o'
      ) {
        e.preventDefault();
        setMenuOpen(false);
        audioManager.unlockAudio();
        const next =
          k === 'b'
            ? 'bag'
            : k === 'c'
              ? 'equipment'
              : k === 'l'
                ? 'skills'
                : k === 'h'
                  ? 'farm'
                  : k === 'n'
                    ? 'talents'
                    : k === 'j'
                      ? 'quests'
                      : k === 'p' ? 'party' : 'audio';
        setPanel((p) => {
          const res = p === next ? null : next;
          audioManager.playSfx(res ? 'ui_open' : 'ui_close');
          return res;
        });
      }
      if (k === 'tab' && !panel) {
        e.preventDefault();
        const snap = gameBridge.getSnapshot();
        const nextId = cycleNextTarget(
          snap.monsters ?? [],
          snap.currentTargetId,
          snap.position,
          400,
        );
        if (nextId) {
          audioManager.unlockAudio();
          audioManager.playSfx('ui_click');
          gameBridge.selectTarget(nextId);
        }
        return;
      }
      if (k === 'e' || k === ' ') {
        e.preventDefault();
        if (k === ' ') {
          handlePlayerAttack();
        } else {
          act();
        }
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      gameBridge.interact = undefined;
    };
  }, [connection, panel, seedPlotId, menuOpen, activeSignpost, quickSlots]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
    };
  }, [menuOpen]);
  return (
    <div className="game-hud medieval-hud" data-combat-style={s.gameplay?.class}>
      <TargetFrame />
      <div className="hud-hero-dock">
        <CharacterIdentityPanel
          name={name}
          characterClass={s.gameplay?.class}
          onOpenCharacterSheet={() =>
            setPanel((p) => (p === 'equipment' ? null : 'equipment'))
          }
        />
        <CharacterStatusPanel
          health={s.health ?? 100}
          maxHealth={s.maxHealth ?? 100}
          energy={s.energy ?? 100}
          maxEnergy={100}
          gold={s.gameplay?.gold ?? 0}
          xp={
            s.gameplay?.skills.find((skill) => skill.profession === 'warrior')
              ?.xp ?? 0
          }
          characterClass={s.gameplay?.class}
          status={s.status}
          playerCount={s.players}
          poisonUntil={s.poisonUntil}
          stealthUntil={s.stealthUntil}
          foodBuff={s.foodBuff}
          foodBuffUntil={s.foodBuffUntil}
        />
        {s.partyState?.party && <PartyFrames party={s.partyState.party} selfId={s.selfSessionId} />}
      </div>
      <Minimap
        objective={guide?.mapMarker}
        position={s.position}
        regionName={region?.name}
        nearby={s.nearby}
        monsters={s.monsters}
        onExit={onExit}
      />
      <QuestTracker
        quests={activeQuests(s.quests ?? []).filter(
          (q) => !hiddenQuests.includes(q.questId),
        )}
        onOpenJournal={() => setPanel('quests')}
        onUntrack={toggleQuest}
      />
      {!panel && guide && (
        <div className="solo-guide" data-testid="solo-guide">
          <strong>{guide.title}</strong>
          <span className="solo-guide-route">{guide.route}</span>
          <small>{guide.hint}</small>
        </div>
      )}
      {!panel && threatened && (
        <div className="combat-warning" data-testid="enemy-windup">
          {s.gameplay?.class === 'warrior' ? 'Observe o aviso · Espaço para esquivar' : 'Recue do círculo!'}
        </div>
      )}
      {s.combatText &&
        s.combatAt !== undefined &&
        (s.worldTime ?? 0) - s.combatAt < 1400 && (
          <div
            className="combat-feedback"
            data-testid="combat-feedback"
            aria-live="polite"
          >
            {s.combatText}
          </div>
        )}
      <div className="hud-context" aria-live="polite">
        {s.status !== 'connected' ? (
          <p>Reconectando… As ações estão pausadas.</p>
        ) : panel === 'seeds' && s.gameplay && seedPlotId ? (
          <SeedPicker
            plotId={seedPlotId}
            gameplay={s.gameplay}
            disabled={!!s.actionPending}
            onChoose={(crop) => gameBridge.interact?.(seedPlotId, { crop })}
            onClose={() => setPanel(null)}
          />
        ) : nearby ? (
          <>
            <small>
              {nearby.name}
              {nearby.plot
                ? ` · ${cropStatusLabel(nearby.plot, s.worldTime ?? 0)}`
                : ''}
            </small>
            <button
              data-testid="context-action"
              disabled={
                !nearby.enabled || s.actionPending || !!panel || casting
              }
              onClick={() => gameBridge.interact?.()}
            >
              <kbd>E</kbd>
              {casting
                ? 'Canalizando…'
                : s.actionPending
                  ? 'Trabalhando…'
                  : nearby.label}
            </button>
            {s.position &&
              (s.health ?? 100) < (s.maxHealth ?? 100) &&
              isNearRestCampfire(s.position) && (
                <p>Fogueira · recupere vida fora de combate</p>
              )}
          </>
        ) : s.position && isNearRestCampfire(s.position) ? (
          <p>Fogueira · recupere vida fora de combate</p>
        ) : null}
      </div>
      {s.feedback &&
        !!s.feedbackAt &&
        (s.worldTime ?? 0) - s.feedbackAt < 2500 &&
        !s.gameplayError && (
          <div className="hud-toast success" role="status">
            {s.feedback}
          </div>
        )}
      {s.gameplayError && (
        <div className="hud-toast" role="alert">
          {s.gameplayError}
        </div>
      )}
      <CastBar />
      {s.gameplay && (s.gameplay.class === 'warrior' ? (
        <div className="hotbar-container warrior-action-dock" aria-label="Barra de ações do Guerreiro">
          <WarriorCombatBar
            status={s.warriorCombat}
            now={s.worldTime ?? Date.now()}
            build={s.gameplay.warriorBuild ?? DEFAULT_WARRIOR_BUILD}
            onSkill={(skill) => gameBridge.warriorCommand?.({ kind: 'skill', skill })}
          />
          <WarriorConsumableBar
            slots={quickSlots}
            inventory={s.gameplay.inventory}
            busy={!!panel || s.status !== 'connected' || !!s.actionPending || !!s.questPending || (s.health ?? 0) <= 0}
            fullHealth={(s.health ?? 100) >= (s.maxHealth ?? 100)}
            onConsume={useQuickSlot}
            onAssign={() => { setMenuOpen(false); setPanel('bag'); }}
          />
        </div>
      ) : (
        <Hotbar
          inventory={s.gameplay.inventory}
          equipment={s.gameplay.equipment}
          characterClass={s.gameplay?.class}
          energy={s.energy}
          cooldowns={s.gameplay?.class === 'rogue' ? s.gameplay.rogueState?.cooldowns : skillCooldowns}
          onUseSkill={triggerSkill}
          onConsume={(fromIndex) =>
            connection?.action({ kind: 'consume', from: fromIndex })
          }
          onEquip={(fromIndex) =>
            connection?.action({ kind: 'equip', from: fromIndex })
          }
          onUnequip={() => connection?.action({ kind: 'unequip' })}
        />
      ))}
      <MobileControls
        onGuard={s.gameplay?.class === 'warrior' ? held => gameBridge.warriorCommand?.({ kind: 'guard', held }, true) : undefined}
        onDodge={s.gameplay?.class === 'warrior' ? () => gameBridge.warriorCommand?.({ kind: 'dodge' }, true) : undefined}
        onInteract={() => gameBridge.interact?.()}
        onAttack={handlePlayerAttack}
        onToggleMenu={() => setMenuOpen((v) => !v)}
        menuOpen={menuOpen}
        onCycleTarget={() => {
          const snap = gameBridge.getSnapshot();
          const nextId = cycleNextTarget(
            snap.monsters ?? [],
            snap.currentTargetId,
            snap.position,
            400,
          );
          if (nextId) {
            audioManager.unlockAudio();
            audioManager.playSfx('ui_click');
            gameBridge.selectTarget(nextId);
          }
        }}
      />
      <div ref={menuRef} className="hud-menu-system">
        <button
          type="button"
          className={`hud-menu-trigger-btn ${menuOpen ? 'active' : ''}`}
          aria-label="Menu principal de atalhos (Esc)"
          aria-expanded={menuOpen}
          onClick={() => {
            audioManager.unlockAudio();
            audioManager.playSfx('ui_click');
            setMenuOpen((v) => !v);
          }}
        >
          <span className="trigger-icon">📜</span>
          <span className="trigger-label">Menu</span>
          <kbd className="trigger-kbd">Esc</kbd>
        </button>

        <nav
          className={`hud-dock hud-menu-popover ${menuOpen ? 'mobile-open menu-open' : 'mobile-collapsed menu-collapsed'}`}
          aria-label="Atalhos do jogo"
        >
          <div className="hud-menu-popover-title">
            <span>PAINÉIS & ATALHOS</span>
          </div>
          <div className="hud-menu-popover-list">
            <button type="button" aria-label="Abrir grupo" aria-expanded={panel === 'party'}
              onClick={() => { setMenuOpen(false); setPanel((p) => p === 'party' ? null : 'party'); }}>
              <span className="item-icon" aria-hidden="true">♟</span>
              <span className="item-text">Grupo</span>
              <kbd>P</kbd>
            </button>
            <button type="button" onClick={() => {
              setPanel(characterPanel ? panel : 'bag');
              layout.setEditing(true);
              setMenuOpen(false);
            }}>Configurar interface</button>
            <button
              type="button"
              aria-label="Abrir talentos"
              aria-expanded={panel === 'talents'}
              onClick={() => {
                setMenuOpen(false);
                audioManager.unlockAudio();
                audioManager.playSfx('ui_click');
                setPanel((p) => (p === 'talents' ? null : 'talents'));
              }}
            >
              <span className="item-icon">✦</span>
              <span className="item-text">Talentos</span>
              <kbd>N</kbd>
            </button>
            <button
              type="button"
              aria-label="Abrir mochila"
              aria-expanded={panel === 'bag'}
              onClick={() => {
                setMenuOpen(false);
                audioManager.unlockAudio();
                audioManager.playSfx('ui_click');
                setPanel((p) => (p === 'bag' ? null : 'bag'));
              }}
            >
              <span className="item-icon">▦</span>
              <span className="item-text">Mochila</span>
              <kbd>B</kbd>
            </button>
            <button
              type="button"
              aria-label="Abrir equipamentos"
              aria-expanded={panel === 'equipment'}
              onClick={() => {
                setMenuOpen(false);
                audioManager.unlockAudio();
                audioManager.playSfx('ui_click');
                setPanel((p) => (p === 'equipment' ? null : 'equipment'));
              }}
            >
              <span className="item-icon">⚔</span>
              <span className="item-text">Herói</span>
              <kbd>C</kbd>
            </button>
            <div className="dock-divider" />
            <button
              type="button"
              aria-label="Abrir ofícios"
              aria-expanded={panel === 'skills'}
              onClick={() => {
                setMenuOpen(false);
                audioManager.unlockAudio();
                audioManager.playSfx('ui_click');
                setPanel((p) => (p === 'skills' ? null : 'skills'));
              }}
            >
              <span className="item-icon">⚒</span>
              <span className="item-text">Ofícios</span>
              <kbd>L</kbd>
            </button>
            <button
              type="button"
              aria-label="Abrir horta"
              aria-expanded={panel === 'farm'}
              onClick={() => {
                setMenuOpen(false);
                audioManager.unlockAudio();
                audioManager.playSfx('ui_click');
                setPanel((p) => (p === 'farm' ? null : 'farm'));
              }}
            >
              <span className="item-icon">♧</span>
              <span className="item-text">Horta</span>
              <kbd>H</kbd>
            </button>
            <div className="dock-divider" />
            <button
              type="button"
              aria-label="Abrir diário de missões"
              aria-expanded={panel === 'quests'}
              onClick={() => {
                setMenuOpen(false);
                audioManager.unlockAudio();
                audioManager.playSfx('ui_click');
                setPanel((p) => (p === 'quests' ? null : 'quests'));
              }}
            >
              <span className="item-icon">◇</span>
              <span className="item-text">Missões</span>
              <kbd>J</kbd>
            </button>
            <button
              type="button"
              aria-label={
                audioSettings.muted
                  ? 'Áudio silenciado (clique para opções, botão direito ou tecla M para desmutar)'
                  : 'Opções de áudio (clique para opções, botão direito ou tecla M para silenciar)'
              }
              aria-expanded={panel === 'audio'}
              className={audioSettings.muted ? 'dock-muted-btn' : ''}
              onClick={() => {
                setMenuOpen(false);
                audioManager.unlockAudio();
                audioManager.playSfx('ui_click');
                setPanel((p) => (p === 'audio' ? null : 'audio'));
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                audioManager.toggleMute();
              }}
            >
              <span className="item-icon">
                {audioSettings.muted ? '🔇' : '🔊'}
              </span>
              <span className="item-text">
                {audioSettings.muted ? 'Mudo' : 'Som'}
              </span>
              <kbd>{audioSettings.muted ? 'M' : 'O'}</kbd>
            </button>
          </div>
        </nav>
      </div>
      <div className="hud-status">
        <span data-testid="database-status">
          {ready ? 'Disponível' : 'Indisponível'}
        </span>
        <span>{s.fps} FPS</span>
        <span data-testid="world-position">
          {s.position?.x}, {s.position?.y} ·{' '}
          {s.motion === 'walking' ? 'Andando' : 'Parado'}
        </span>
      </div>
      {s.partyState?.invite && <PartyInviteNotice invite={s.partyState.invite}
        now={s.worldTime ?? Date.now()} onCommand={sendParty} />}
      {s.partyError && panel !== 'party' && <div className="hud-toast" role="alert">{s.partyError}</div>}
      <ChatBox connection={connection} inParty={!!s.partyState?.party} />
      {panel === 'audio' && <AudioModal onClose={() => setPanel(null)} />}
      {panel && showModal && (
        <div
          className={`hud-modal ${characterPanel ? 'character-window ' + panel + '-window' : panel === 'quests' ? 'quest-journal-window' : panel === 'party' ? 'party-window' : ''}`}
          style={layout.style}
          role="dialog"
          aria-modal="true"
          aria-label={
            panel === 'talents'
              ? 'Talentos'
              : panel === 'party' ? 'Grupo'
              : panel === 'bag'
                ? 'Mochila'
                : panel === 'equipment'
                  ? 'Equipamentos'
                  : panel === 'skills'
                    ? 'Ofícios'
                    : panel === 'quests'
                      ? 'Diário de missões'
                      : panel === 'crafting'
                        ? 'Criação e Forja'
                        : 'Horta'
          }
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              const buttons = e.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled):not([tabindex="-1"]),input,select',
              );
              const visible = Array.from(buttons).filter(
                (button) => button.getClientRects().length > 0,
              );
              const first = visible[0],
                last = visible[visible.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last?.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first?.focus();
              }
            }
          }}
        >
          <header>
            {characterPanel ? (
              <span>{panel === 'bag' ? 'Inventário' : 'Personagem'}</span>
            ) : (
              <span>
                EXPLORADOR /{' '}
                {panel === 'talents'
                  ? 'TALENTOS'
                  : panel === 'party' ? 'GRUPO'
                  : panel === 'skills'
                    ? 'OFÍCIOS'
                    : panel === 'farm'
                      ? 'AGRICULTURA'
                      : panel === 'quests'
                        ? 'DIÁRIO DE MISSÕES'
                        : (CRAFTING_STATIONS.find(
                            (st) => st.id === craftStation,
                          )?.name.toUpperCase() ?? 'ESTAÇÃO DE TRABALHO')}
              </span>
            )}
            <button
              ref={close}
              aria-label="Fechar painel"
              onClick={() => setPanel(null)}
            >
              ✕ <kbd>ESC</kbd>
            </button>
          </header>
          {characterPanel && layout.editing && (
            <fieldset className="hud-layout-settings">
              <legend>Configurar interface</legend>
              <label>
                Painel
                <select value={panel} onChange={(event) =>
                  setPanel(event.target.value === 'bag' ? 'bag' : 'equipment')
                }>
                  <option value="bag">Inventário</option>
                  <option value="equipment">Personagem</option>
                </select>
              </label>
              {layout.fields.map(({ key, label, min, max, value }) => (
                <label key={key}>
                  {label}
                  <input type="range" min={min} max={max} value={value}
                    onChange={(event) => layout.update(key, event.currentTarget.valueAsNumber)}
                  />
                </label>
              ))}
              <button type="button" onClick={layout.reset}>Restaurar padrão</button>
              <button type="button" onClick={() => layout.setEditing(false)}>Concluir</button>
            </fieldset>
          )}
          {panel === 'talents' ? (
            s.gameplay && (
              <TalentPanel
                gameplay={s.gameplay}
                busy={
                  s.status !== 'connected' ||
                  !!s.actionPending ||
                  !!s.questPending
                }
                onAllocate={(talent) =>
                  connection?.action({ kind: 'allocate_talent', talent })
                }
                onBuild={(build) => connection?.action({ kind: 'warrior_build', build })}
                error={s.gameplayError ?? undefined}
              />
            )
          ) : panel === 'party' ? (
            <>
              {s.partyError && <p className="party-panel-error" role="alert">{s.partyError}</p>}
              <PartyPanel party={s.partyState?.party} players={s.partyPlayers ?? []}
                selfId={s.selfSessionId} pendingLoot={s.gameplay?.pendingLoot} onCommand={sendParty} />
            </>
          ) : panel === 'quests' ? (
            <QuestJournal
              quests={s.quests ?? []}
              hiddenIds={hiddenQuests}
              onToggle={toggleQuest}
            />
          ) : characterPanel ? (
            <CharacterSheet
              view={panel}
              connection={connection}
              name={name}
              look={look}
              quickItems={s.gameplay?.class === 'warrior' ? { slots: quickSlots, onAssign: assignQuickSlot } : undefined}
            />
          ) : panel === 'farm' ? (
            <GameplayPanel connection={connection} section="farm" />
          ) : panel === 'crafting' ? (
            <CraftingPanel
              key={craftStation}
              connection={connection}
              stationId={craftStation}
              onClose={() => setPanel(null)}
            />
          ) : (
            <section className="lifeskills">
              <h2>Ofícios & ferramentas</h2>
              <p>
                Não é preciso trocar de ferramenta. Basta carregá-la na mochila
                ou mantê-la equipada.
              </p>
              <div className="tool-belt">
                {(
                  ['axe', 'pickaxe', 'sickle', 'hoe', 'watering_can'] as const
                ).map((t) => (
                  <div
                    key={t}
                    className={
                      s.gameplay && hasTool(s.gameplay, t)
                        ? 'available'
                        : 'missing'
                    }
                  >
                    <span>⚒</span>
                    <strong>{ITEMS[t].name}</strong>
                    <small>
                      {s.gameplay && hasTool(s.gameplay, t)
                        ? 'Pronta para usar'
                        : 'Não disponível'}
                    </small>
                  </div>
                ))}
              </div>
              <h3>Seu progresso</h3>
              {s.gameplay?.skills.map((p) => {
                const warrior = p.profession === 'warrior' && s.gameplay?.class === 'warrior';
                const level = warrior ? combatLevel(p.xp) : levelForXp(p.xp);
                return (
                  <p key={p.profession}>
                    {PROFESSION_NAMES[p.profession]}{' '}
                    <b>Nível {level}</b>
                    <progress
                      aria-label={PROFESSION_NAMES[p.profession]}
                      max={warrior ? TALENT_XP : XP_PER_LEVEL * level ** 2}
                      value={warrior ? p.xp % TALENT_XP : p.xp}
                    />
                    <small>{p.xp} XP</small>
                  </p>
                );
              })}
            </section>
          )}
        </div>
      )}
      {panel === 'dialogue' && (
        <DialogueModal
          npcId={dialogueNpc ?? 'elder-eldrin'}
          onClose={() => {
            setPanel(null);
            setDialogueNpc(null);
          }}
          onOpenShop={() => {
            setDialogueNpc(null);
            setPanel('shop');
          }}
        />
      )}
      {panel === 'shop' && (
        <ShopModal connection={connection} onClose={() => setPanel(null)} />
      )}
      <ZoneBanner region={region} />
      {activeSignpost && (
        <SignpostModal
          signpost={activeSignpost}
          onClose={() => setActiveSignpost(null)}
        />
      )}
    </div>
  );
}
