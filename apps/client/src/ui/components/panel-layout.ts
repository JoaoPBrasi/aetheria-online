import { useEffect, useState, type CSSProperties } from 'react';
import type { CharacterView } from './character-sheet';

const storageKey = 'aetheria:panel-layouts';
const defaults = {
  bag: { x: 50, y: 20, width: 365, height: 520 },
  equipment: { x: 50, y: 20, width: 500, height: 650 },
};
const fields = [
  { key: 'x', label: 'Posição horizontal', min: 0, max: 100 },
  { key: 'y', label: 'Posição vertical', min: 0, max: 100 },
  { key: 'width', label: 'Largura', min: 280, max: 820 },
  { key: 'height', label: 'Altura máxima', min: 280, max: 900 },
] as const;

function readLayouts() {
  const layouts = structuredClone(defaults);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    for (const view of ['bag', 'equipment'] as const) {
      for (const { key, min, max } of fields) {
        const value = saved?.[view]?.[key];
        if (typeof value === 'number' && Number.isFinite(value)) {
          layouts[view][key] = Math.min(max, Math.max(min, value));
        }
      }
    }
  } catch {
    // Usa o layout padrão quando o armazenamento estiver indisponível.
  }
  return layouts;
}

export function usePanelLayout(view: CharacterView | null) {
  const [editing, setEditing] = useState(false);
  const [layouts, setLayouts] = useState(readLayouts);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(layouts));
    } catch {
      // Mantém a configuração na sessão atual.
    }
  }, [layouts]);
  useEffect(() => {
    if (!view) setEditing(false);
  }, [view]);

  const config = view ? layouts[view] : undefined;
  const style: CSSProperties | undefined = config && {
    inset: 'auto',
    left: `${config.x}%`,
    top: `${config.y}%`,
    width: `min(${config.width}px, calc(100vw - 16px))`,
    maxHeight: `min(${config.height}px, calc(100dvh - 16px))`,
    transform: `translate(-${config.x}%, -${config.y}%)`,
  };
  return {
    editing,
    setEditing,
    style,
    fields: config
      ? fields.map((field) => ({ ...field, value: config[field.key] }))
      : [],
    update(key: keyof typeof defaults.bag, value: number) {
      if (view)
        setLayouts((previous) => ({
          ...previous,
          [view]: { ...previous[view], [key]: value },
        }));
    },
    reset() {
      if (view)
        setLayouts((previous) => ({ ...previous, [view]: defaults[view] }));
    },
  };
}
