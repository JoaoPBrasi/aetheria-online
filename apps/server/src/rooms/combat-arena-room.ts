import { Room, type Client } from '@colyseus/core';
import { ArenaCombatService } from '../services/arena-combat-service.js';

/** Sala de laboratório individual, disponível apenas quando a identidade de desenvolvimento está habilitada. */
export class CombatArenaRoom extends Room {
  maxClients = 1;
  private combat = new ArenaCombatService();
  private inputWindow = 0;
  private inputCount = 0;
  private restartedAt = -1000;
  private accumulator = 0;
  private snapshotAt = 0;
  private pingAt = -1000;

  onCreate() {
    this.autoDispose = true;
    this.onMessage('ping', (client, value: unknown) => {
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        Date.now() - this.pingAt < 200
      )
        return;
      this.pingAt = Date.now();
      client.send('pong', value);
    });
    this.onMessage('input', (_client, raw: unknown) => {
      const now = Date.now();
      if (now - this.inputWindow >= 1000) {
        this.inputWindow = now;
        this.inputCount = 0;
      }
      if (++this.inputCount <= 90) this.combat.receive(raw);
    });
    this.onMessage('restart', (client) => {
      if (Date.now() - this.restartedAt < 1000) return;
      this.restartedAt = Date.now();
      this.combat.restart();
      client.send('snapshot', this.combat.state);
    });
    this.setSimulationInterval((delta) => {
      this.accumulator += Math.min(delta, 100);
      const step = 1000 / 60;
      while (this.accumulator >= step) {
        this.combat.tick(step);
        this.accumulator -= step;
      }
      if (this.combat.state.time - this.snapshotAt >= 50) {
        this.snapshotAt = this.combat.state.time;
        this.broadcast('snapshot', this.combat.state);
      }
    }, 1000 / 60);
  }

  onJoin(client: Client) {
    client.send('snapshot', this.combat.state);
  }
}
