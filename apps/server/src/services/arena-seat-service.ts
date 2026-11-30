import { matchMaker } from '@colyseus/core';
import { ARENA_ROOM } from '@aetheria/shared';
import { AppError } from './errors.js';

export class ArenaSeatService {
  private requests = new Map<string, number>();
  private pending = 0;

  constructor(
    private enabled: boolean,
    private matchmaking = {
      query: () => matchMaker.query({ name: ARENA_ROOM }),
      create: () => matchMaker.create(ARENA_ROOM, {}),
    },
  ) {}

  async reserve(ip: string) {
    if (!this.enabled)
      throw new AppError(404, 'NOT_FOUND', 'Rota indisponível.');
    const now = Date.now();
    for (const [key, at] of this.requests)
      if (now - at >= 2000) this.requests.delete(key);
    if (this.requests.has(ip) || this.requests.size >= 256)
      throw new AppError(
        429,
        'ARENA_RATE_LIMIT',
        'Aguarde um instante antes de entrar novamente.',
      );
    this.requests.set(ip, now);
    this.pending++;
    try {
      const rooms = await this.matchmaking.query();
      if (rooms.length + this.pending > 32)
        throw new AppError(
          503,
          'ARENA_FULL',
          'As arenas de treino estão ocupadas.',
        );
      return await this.matchmaking.create();
    } finally {
      this.pending--;
    }
  }
}
