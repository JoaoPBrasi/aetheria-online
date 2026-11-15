import { useSyncExternalStore } from 'react';
import { questsForClass } from '@aetheria/shared';
import { gameBridge } from '../game/managers/game-bridge';
export function useClassQuests() {
  const snapshot = useSyncExternalStore(
    gameBridge.subscribe,
    gameBridge.getSnapshot,
  );
  return questsForClass(snapshot.gameplay?.class);
}
