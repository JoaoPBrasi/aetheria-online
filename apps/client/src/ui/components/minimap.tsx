import { useEffect, useRef, useState } from 'react';
import {
  MAP_SIZE,
  PLAZA_CAMPFIRE,
  TILE_SIZE,
  WORLD_SPAWN,
  TREASURE_CHESTS,
  CEMETERY_ANCHOR,
  QUARRY_MINE,
  worldTiles,
} from '@aetheria/shared';
import {
  projectToRadar,
  formatCoordinates,
  clampZoom,
  TERRAIN_COLORS,
} from '../minimap-math';

export interface MinimapMarker {
  id: string;
  name: string;
  x: number;
  y: number;
  color: string;
  symbol: string;
}

// Marcos fixos essenciais de Brumavale para navegação no radar
const STATIC_LANDMARKS: MinimapMarker[] = [
  {
    id: 'eldrin',
    name: 'Ancião Eldrin',
    x: 1040,
    y: 980,
    color: '#f5d475',
    symbol: '⭐',
  },
  {
    id: 'bonfire',
    name: 'Fogueira Central',
    ...PLAZA_CAMPFIRE,
    color: '#f59842',
    symbol: '🔥',
  },
  {
    id: 'forge',
    name: 'Forja do Ferreiro',
    x: 1152,
    y: 1168,
    color: '#a3b8cc',
    symbol: '🔨',
  },
  {
    id: 'farm',
    name: 'Fazenda Comunitária',
    x: 432,
    y: 1328,
    color: '#9ed670',
    symbol: '🌾',
  },
  {
    id: 'quarry',
    name: 'Mina da Pedreira do Lago',
    x: (QUARRY_MINE.x + QUARRY_MINE.w / 2) * TILE_SIZE,
    y: (QUARRY_MINE.y + QUARRY_MINE.h) * TILE_SIZE,
    color: '#d1c7bd',
    symbol: '⛏️',
  },
  {
    id: 'slimes',
    name: 'Prado dos Slimes',
    x: 1540,
    y: 1720,
    color: '#70e09b',
    symbol: '⚔️',
  },
  {
    id: 'cemetery',
    name: 'Cemitério da Vigia',
    ...CEMETERY_ANCHOR,
    color: '#8b839c',
    symbol: '🪦',
  },
  {
    id: 'lake-pier',
    name: 'Píer dos Junços',
    x: 2240,
    y: 960,
    color: '#5dbcd2',
    symbol: '⚓',
  },
];

interface MinimapProps {
  objective?: 'farm';
  position?: { x: number; y: number };
  regionName?: string;
  nearby?: { name: string; x: number; y: number }[];
  monsters?: { id: string; x: number; y: number }[];
  onExit?: () => void;
}

export function Minimap({
  objective,
  position,
  regionName,
  nearby = [],
  monsters = [],
  onExit,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(0.08); // Escala balanceada para visão de radar
  const [isExpanded, setIsExpanded] = useState(false);

  const playerPos = position ?? WORLD_SPAWN;
  const canvasSize = isExpanded ? 190 : 136;

  // Pré-renderiza a matriz do mapa de Brumavale (96×96) em um canvas auxiliar cacheado
  useEffect(() => {
    const cache = document.createElement('canvas');
    cache.width = MAP_SIZE;
    cache.height = MAP_SIZE;
    const ctx = cache.getContext('2d');
    if (!ctx) return;

    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const terrain = worldTiles[y]?.[x] ?? 0;
        ctx.fillStyle = TERRAIN_COLORS[terrain] ?? '#3d5c38';
        ctx.fillRect(x, y, 1, 1);
      }
    }

    cacheCanvasRef.current = cache;
  }, []);

  // Renderiza o radar dinâmico no canvas principal
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = width / 2 - 5;

    ctx.clearRect(0, 0, width, height);

    // 1. Recorte circular do radar
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.clip();

    // Fundo escuro de cartografia
    ctx.fillStyle = '#14241d';
    ctx.fillRect(0, 0, width, height);

    // 2. Renderiza o terreno de fundo escalado
    const cache = cacheCanvasRef.current;
    if (cache) {
      ctx.imageSmoothingEnabled = false;
      const scale = zoom * TILE_SIZE; // pixels na tela por tile

      // Posição do canto superior esquerdo do mapa relativo ao centro do radar
      const mapScreenX = centerX - (playerPos.x / TILE_SIZE) * scale;
      const mapScreenY = centerY - (playerPos.y / TILE_SIZE) * scale;
      const mapScreenWidth = MAP_SIZE * scale;
      const mapScreenHeight = MAP_SIZE * scale;

      ctx.drawImage(
        cache,
        mapScreenX,
        mapScreenY,
        mapScreenWidth,
        mapScreenHeight,
      );
    }

    // Anéis concêntricos graduados do radar náutico
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius * 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius * 0.7, 0, Math.PI * 2);
    ctx.stroke();

    // Linhas cardeais cruzadas suaves
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.moveTo(centerX, centerY - radius);
    ctx.lineTo(centerX, centerY + radius);
    ctx.moveTo(centerX - radius, centerY);
    ctx.lineTo(centerX + radius, centerY);
    ctx.stroke();

    // 3. Marcadores de Baús de Tesouro (🎁)
    TREASURE_CHESTS.forEach((chest) => {
      const proj = projectToRadar(chest, playerPos, zoom, radius);
      const px = centerX + proj.x;
      const py = centerY + proj.y;

      // Ponto dourado com aura
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(px, py, proj.isClamped ? 3 : 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (!proj.isClamped) {
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎁', px, py - 9);
      }
    });

    // 4. Marcadores de Marcos Fixos / NPCs
    STATIC_LANDMARKS.forEach((m) => {
      const proj = projectToRadar(m, playerPos, zoom, radius);
      const px = centerX + proj.x;
      const py = centerY + proj.y;

      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(px, py, proj.isClamped ? 3 : 4, 0, Math.PI * 2);
      ctx.fill();

      if (m.id === objective) {
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffe099';
        ctx.stroke();
      }

      if (!proj.isClamped) {
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.symbol, px, py - 9);
      }
    });

    // 5. Marcadores de Monstros (pontos vermelhos)
    monsters.forEach((mob) => {
      const proj = projectToRadar(mob, playerPos, zoom, radius);
      if (!proj.isClamped) {
        const px = centerX + proj.x;
        const py = centerY + proj.y;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
    });

    // 6. Marcadores de Outros Jogadores Conectados (pontos verdes)
    nearby.forEach((other) => {
      const proj = projectToRadar(other, playerPos, zoom, radius);
      const px = centerX + proj.x;
      const py = centerY + proj.y;
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // 7. Marcador do Jogador Local (Centro)
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(centerX, centerY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Pulso sutil do jogador
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    // 8. Borda Ornamental Medieval de Latão & Rosa dos Ventos
    ctx.strokeStyle = '#c29352';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Anel externo de acabamento
    ctx.strokeStyle = '#4a2d18';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius + 2, 0, Math.PI * 2);
    ctx.stroke();

    // 4 Pontos Cardeais da Rosa dos Ventos: Norte (N), Sul (S), Leste (L), Oeste (O)
    ctx.fillStyle = '#ffe099';
    ctx.font = 'bold 9px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Norte
    ctx.fillText('N', centerX, 12);
    // Sul
    ctx.fillText('S', centerX, height - 12);
    // Leste
    ctx.fillText('L', width - 12, centerY);
    // Oeste
    ctx.fillText('O', 12, centerY);
  }, [playerPos, zoom, nearby, monsters, objective, canvasSize]);

  return (
    <div className={`minimap-shell ${isExpanded ? 'expanded' : ''}`}>
      <div className="minimap-header">
        <div className="minimap-location-info">
          <span className="minimap-realm">AETHERIA / BRUMAVALE</span>
          <strong className="minimap-region-name" data-testid="world-region">
            {regionName ?? 'Vila de Brumavale'}
          </strong>
        </div>
        <div className="minimap-actions">
          <button
            className="minimap-btn"
            title="Aproximar Zoom (+)"
            aria-label="Aproximar Zoom"
            onClick={() => setZoom((z) => clampZoom(z + 0.03))}
          >
            +
          </button>
          <button
            className="minimap-btn"
            title="Afastar Zoom (-)"
            aria-label="Afastar Zoom"
            onClick={() => setZoom((z) => clampZoom(z - 0.03))}
          >
            −
          </button>
          <button
            className="minimap-btn"
            title={isExpanded ? 'Recolher mapa' : 'Expandir mapa'}
            aria-label={isExpanded ? 'Recolher mapa' : 'Expandir mapa'}
            onClick={() => setIsExpanded((v) => !v)}
          >
            {isExpanded ? '⤡' : '⤢'}
          </button>
        </div>
      </div>

      <div className="minimap-body">
        <canvas
          ref={canvasRef}
          width={canvasSize}
          height={canvasSize}
          className="minimap-canvas"
        />
        <div className="minimap-coords">
          {formatCoordinates(playerPos.x, playerPos.y)}
        </div>
      </div>

      {onExit && (
        <button className="minimap-exit-btn" onClick={onExit}>
          Sair da sala
        </button>
      )}
    </div>
  );
}
