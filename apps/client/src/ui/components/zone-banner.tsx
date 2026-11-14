import { useEffect, useRef, useState } from 'react';
import type { WorldRegion } from '@aetheria/shared';

export function ZoneBanner({ region }: { region?: WorldRegion | null }) {
  const [displayedRegion, setDisplayedRegion] = useState<WorldRegion | null>(null);
  const [visible, setVisible] = useState(false);
  const lastRegionIdRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!region || region.id === lastRegionIdRef.current) return;

    lastRegionIdRef.current = region.id;
    setDisplayedRegion(region);
    setVisible(true);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setVisible(false);
    }, 3800);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [region]);

  if (!displayedRegion || !visible) return null;

  const dangerLabels = {
    safe: { label: 'Área Segura · Santuário', class: 'danger-safe', icon: '🛡️' },
    low: { label: 'Terras Selvagens · Perigo Baixo', class: 'danger-low', icon: '⚔️' },
    medium: { label: 'Zona Hostil · Perigo Moderado', class: 'danger-medium', icon: '💀' },
  }[displayedRegion.danger];

  return (
    <aside
      className="zone-banner"
      role="status"
      aria-live="polite"
      data-testid="zone-banner"
    >
      <div className="zone-banner-flourish-top">
        <span className="flourish-line" />
        <span className="flourish-emblem">{displayedRegion.icon}</span>
        <span className="flourish-line" />
      </div>
      <h2 className="zone-banner-title">{displayedRegion.name}</h2>
      <p className="zone-banner-subtitle">{displayedRegion.subtitle}</p>
      <div className={`zone-banner-badge ${dangerLabels.class}`}>
        <span>{dangerLabels.icon}</span>
        <span>{dangerLabels.label}</span>
      </div>
      <div className="zone-banner-flourish-bottom">
        <span className="flourish-diamond">✦</span>
      </div>
    </aside>
  );
}
