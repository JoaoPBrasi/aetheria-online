import { useEffect } from 'react';
import type { Signpost, SignpostDirection } from '@aetheria/shared';

const ARROW_SYMBOLS: Record<SignpostDirection['dir'], string> = {
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  upleft: '↖',
  upright: '↗',
  downleft: '↙',
  downright: '↘',
};

export function SignpostModal({
  signpost,
  onClose,
}: {
  signpost: Signpost;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'e') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="signpost-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="signpost-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="signpost-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="signpost-header">
          <div className="signpost-badge">🪧</div>
          <div className="signpost-heading">
            <span className="signpost-sub">MARCO DE NAVEGAÇÃO</span>
            <h2 id="signpost-title">{signpost.name}</h2>
          </div>
          <button
            type="button"
            className="signpost-close-btn"
            onClick={onClose}
            aria-label="Fechar placa"
          >
            ✕
          </button>
        </header>

        <p className="signpost-desc">{signpost.description}</p>

        <div className="signpost-directions-grid">
          {signpost.directions.map((d, index) => (
            <div key={index} className={`signpost-dir-item dir-${d.dir}`}>
              <div className="signpost-dir-arrow">
                <span className="arrow-glyph">{ARROW_SYMBOLS[d.dir] ?? '•'}</span>
                <span className="arrow-label">{d.label}</span>
              </div>
              <div className="signpost-dir-content">
                <span className="dir-icon">{d.icon}</span>
                <div className="dir-details">
                  <strong className="dir-name">{d.destination}</strong>
                  <small className="dir-dist">aprox. {d.distance}</small>
                </div>
              </div>
            </div>
          ))}
        </div>

        <footer className="signpost-footer">
          <span>Pressione <strong>E</strong> ou <strong>Esc</strong> para fechar</span>
          <button type="button" className="signpost-ok-btn" onClick={onClose}>
            Prosseguir
          </button>
        </footer>
      </div>
    </div>
  );
}
