import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import {
  CreateCharacterSchema,
  CharacterSummarySchema,
  DEFAULT_COSMETICS,
  CLASSES,
  cosmeticsOf,
  type CharacterClass,
  type Cosmetics,
  type SessionResponse,
} from '@aetheria/shared';
import { gameBridge } from '../../game/managers/game-bridge';
import {
  createCharacter,
  resumeSession,
  newLocalIdentity,
  registerAccount,
  loginAccount,
  logoutSession,
  request,
} from '../../game/networking/api';
import { WorldConnection } from '../../game/networking/world-connection';
import { WorldPreview } from '../components/world-preview';
import { GameHud } from '../components/game-hud';
import {
  CharacterCustomizer,
  CharacterPortrait,
} from '../components/character-customizer';
function PreviewPosition() {
  const position = useSyncExternalStore(
    gameBridge.subscribe,
    () => gameBridge.getSnapshot().position,
  );
  return (
    <>
      {position?.x ?? 1040}, {position?.y ?? 1040} · Parado
    </>
  );
}

export function App() {
  const status = useSyncExternalStore(
    gameBridge.subscribe,
    () => gameBridge.getSnapshot().status,
  );
  const connectionError = useSyncExternalStore(
    gameBridge.subscribe,
    () => gameBridge.getSnapshot().error,
  );
  const [session, setSession] = useState<SessionResponse | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [ready, setReady] = useState<boolean | null>(null),
    [authMode, setAuthMode] = useState<'login' | 'register'>('login'),
    [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [showPassword, setShowPassword] = useState(false),
    [selectedClass, setSelectedClass] = useState<CharacterClass>('warrior'),
    [name, setName] = useState(''),
    [look, setLook] = useState<Cosmetics>(DEFAULT_COSMETICS),
    [editing, setEditing] = useState(false),
    [connection, setConnection] = useState<WorldConnection | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    const checkReadiness = async () => {
      let ready = false;
      try {
        const response = await fetch('/health/ready', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3500)]),
        });
        ready = response.ok && (await response.json())?.status === 'ready';
      } catch {
        // A próxima consulta acompanha a recuperação do servidor.
      }
      if (controller.signal.aborted) return;
      setReady(ready);
      retry = setTimeout(checkReadiness, ready ? 15000 : 2000);
    };
    void checkReadiness();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, []);

  useEffect(() => {
    // Tenta restaurar sessão existente automaticamente
    let active = true;
    void resumeSession()
      .then((s) => {
        if (!active) return;
        setSession(s);
        if (s.character) {
          setLook(cosmeticsOf(s.character));
          if (s.character.class && s.character.class in CLASSES) {
            setSelectedClass(s.character.class as CharacterClass);
          }
        }
      })
      .catch(() => {
        // Sem sessão prévia ativa, exibe a tela de login
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onBeforeUnload = () => {
      connection?.dispose();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      connection?.dispose();
    };
  }, [connection]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s =
        authMode === 'login'
          ? await loginAccount(username, password)
          : await registerAccount(username, password);
      setSession(s);
      setPassword('');
      if (s.character) {
        setLook(cosmeticsOf(s.character));
        if (s.character.class && s.character.class in CLASSES) {
          setSelectedClass(s.character.class as CharacterClass);
        }
      }
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na autenticação.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    connection?.dispose();
    setConnection(null);
    logoutSession();
    setSession(null);
    setEditing(false);
    setUsername('');
    setPassword('');
  };

  const loadGuest = async (fresh = false) => {
    setBusy(true);
    setError(null);
    try {
      const s = await (fresh ? newLocalIdentity() : resumeSession());
      setSession(s);
      setLook(cosmeticsOf(s.character ?? DEFAULT_COSMETICS));
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Servidor indisponível.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      if (session.character) {
        const c = CharacterSummarySchema.parse(
          await request('/api/character/appearance', session.token, look),
        );
        setSession({ ...session, character: c });
        setEditing(false);
      } else {
        const parsed = CreateCharacterSchema.safeParse({
          name,
          appearance: 'sage',
          class: selectedClass,
          ...look,
        });
        if (!parsed.success)
          throw new Error(
            parsed.error.issues[0]?.message ??
              'Use um nome de 3 a 20 caracteres: letras, números, espaços, _ ou -.',
          );
        setSession({
          ...session,
          character: await createCharacter(session.token, parsed.data),
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  const enter = () => {
    if (!session) return;
    connection?.dispose();
    const next = new WorldConnection();
    setConnection(next);
    void next.connect(session.token);
  };

  const playing =
    !!session?.character && (status === 'connected' || status === 'connecting');

  return (
    <main className={`app-shell ${playing ? 'playing' : 'lobby'}`}>
      <div className="layout">
        <section className="world-panel">
          <div className="world-frame">
            <WorldPreview look={playing ? session?.character ?? undefined : undefined} />
            {playing ? (
              <GameHud
                key={session!.character!.id}
                characterId={session!.character!.id}
                connection={connection}
                name={session!.character!.name}
                look={session!.character!}
                ready={ready}
                onExit={() => {
                  connection?.dispose();
                  setConnection(null);
                }}
              />
            ) : (
              <div className="lobby-overlay">
                <header className="lobby-brand">
                  <span>✦</span> AETHERIA <small>ONLINE · BRUMAVALE</small>
                </header>
                <a
                  href="/brumavale-study.html"
                  className="text-button"
                  style={{ color: '#efd39d', marginBottom: 12 }}
                >
                  Explorar novo Brumavale em construção →
                </a>
                {import.meta.env.DEV && (
                  <a href="/combat-arena.html" className="text-button" style={{ color: '#b9e6d0', marginBottom: 12 }}>
                    Experimentar combate com mira livre →
                  </a>
                )}
                <section className="lobby-card">
                  <div className="lobby-heading">
                    <span>UM MUNDO PARA CULTIVAR</span>
                    <h1>
                      {session && !session.character
                        ? 'Sua jornada começa aqui.'
                        : editing
                          ? 'Um novo visual. A mesma história.'
                          : session?.character
                            ? `Bem-vindo de volta, ${session.character.name}.`
                            : 'Encontre seu lugar em Aetheria.'}
                    </h1>
                    <p>
                      {session?.character && !editing
                        ? 'Explore, forje equipamentos e batalhe ao lado de outros heróis.'
                        : 'Explore, cultive e construa sua história com outros jogadores.'}
                    </p>
                  </div>

                  {!session && (
                    <div className="lobby-welcome">
                      <div
                        className="auth-tabs"
                        role="tablist"
                        aria-label="Acesso à conta"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={authMode === 'login'}
                          className={`auth-tab ${authMode === 'login' ? 'active' : ''}`}
                          onClick={() => {
                            setAuthMode('login');
                            setError(null);
                          }}
                        >
                          Entrar
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={authMode === 'register'}
                          className={`auth-tab ${authMode === 'register' ? 'active' : ''}`}
                          onClick={() => {
                            setAuthMode('register');
                            setError(null);
                          }}
                        >
                          Criar Conta
                        </button>
                      </div>

                      <form
                        className="auth-form"
                        onSubmit={(e) => void handleAuthSubmit(e)}
                      >
                        <div className="auth-field">
                          <label htmlFor="auth-username">Nome de Usuário</label>
                          <input
                            id="auth-username"
                            name="username"
                            type="text"
                            required
                            autoFocus
                            autoComplete="username"
                            spellCheck={false}
                            autoCorrect="off"
                            autoCapitalize="none"
                            minLength={3}
                            maxLength={30}
                            placeholder="Seu usuário"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            disabled={busy}
                          />
                        </div>

                        <div className="auth-field">
                          <label htmlFor="auth-password">Senha</label>
                          <div className="password-input-wrapper">
                            <input
                              id="auth-password"
                              name="password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              autoComplete={
                                authMode === 'login'
                                  ? 'current-password'
                                  : 'new-password'
                              }
                              spellCheck={false}
                              minLength={6}
                              maxLength={100}
                              placeholder="••••••••"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              disabled={busy}
                            />
                            <button
                              type="button"
                              className="password-toggle-btn"
                              aria-label={
                                showPassword ? 'Ocultar senha' : 'Exibir senha'
                              }
                              aria-pressed={showPassword}
                              onClick={() => setShowPassword((prev) => !prev)}
                              tabIndex={-1}
                            >
                              {showPassword ? '👁️' : '🔒'}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="primary-button"
                          disabled={busy || !username.trim() || !password}
                        >
                          {busy
                            ? 'Aguarde…'
                            : authMode === 'login'
                              ? 'Entrar no Mundo'
                              : 'Concluir Cadastro'}{' '}
                          <span>→</span>
                        </button>
                      </form>

                      <div className="guest-divider">
                        <span>ou</span>
                      </div>

                      <button
                        type="button"
                        className="text-button"
                        onClick={() => void loadGuest(false)}
                        disabled={busy}
                      >
                        Entrar como Visitante Local
                      </button>
                    </div>
                  )}

                  {session && (!session.character || editing) && (
                    <form onSubmit={(e) => void submit(e)}>
                      <fieldset disabled={busy} className="creator-fields">
                        {!session.character && (
                          <label className="name-field">
                            Nome do personagem
                            <input
                              id="character-name"
                              aria-label="Nome do personagem"
                              autoComplete="off"
                              minLength={3}
                              maxLength={20}
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Como devemos chamar você?"
                              required
                              autoFocus
                            />
                          </label>
                        )}
                        <CharacterCustomizer
                          look={look}
                          onChange={setLook}
                          selectedClass={session.character?.class ?? selectedClass}
                          onClassChange={setSelectedClass}
                          isCreating={!session.character}
                        />
                        <div className="creator-actions">
                          {editing && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => {
                                setLook(cosmeticsOf(session.character!));
                                setEditing(false);
                              }}
                            >
                              Cancelar
                            </button>
                          )}
                          <button type="submit" className="primary-button">
                            {busy
                              ? 'Salvando…'
                              : editing
                                ? 'Salvar aparência'
                                : 'Criar personagem'}{' '}
                            <span>→</span>
                          </button>
                        </div>
                      </fieldset>
                    </form>
                  )}

                  {session?.character && !editing && (
                    <div className="returning-player">
                      <div className="portrait-stage">
                        <CharacterPortrait
                          look={session.character}
                          characterClass={session.character.class}
                        />
                      </div>
                      <h2>{session.character.name}</h2>
                      <div className="character-class-badge">
                        {session.character.class &&
                        session.character.class in CLASSES
                          ? CLASSES[session.character.class as CharacterClass]
                              .name
                          : 'Aventureiro'}
                      </div>
                      <p>
                        Seu mundo e sua fazenda estão à sua espera em Brumavale.
                      </p>
                      <button
                        className="primary-button"
                        onClick={enter}
                        disabled={busy}
                      >
                        Entrar na vila <span>→</span>
                      </button>
                      <button
                        className="text-button"
                        onClick={() => {
                          setLook(cosmeticsOf(session.character!));
                          setEditing(true);
                        }}
                      >
                        Personalizar aparência
                      </button>
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={handleLogout}
                      >
                        Desconectar / Trocar de conta
                      </button>
                    </div>
                  )}

                  {(error || connectionError) && (
                    <p className="error-message" role="alert">
                      {error ?? connectionError}
                    </p>
                  )}

                  <footer className="lobby-status">
                    <span data-testid="database-status">
                      {ready === null
                        ? 'Verificando…'
                        : ready
                          ? 'Disponível'
                          : 'Indisponível'}
                    </span>
                    <span data-testid="connection-status">Desconectado</span>
                    <span data-testid="player-count">00 / 16</span>
                    <span data-testid="world-position">
                      <PreviewPosition />
                    </span>
                  </footer>
                </section>
                <p className="lobby-hint">
                  WASD · explorar &nbsp; E · interagir &nbsp; B · mochila
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
