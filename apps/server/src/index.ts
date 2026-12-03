import { createServer } from 'node:http';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { WORLD_ROOM, FARM_PLOTS } from '@aetheria/shared';
import { readEnvironment } from './config/env.js';
import { createHttpApp } from './config/http.js';
import { createDatabase } from './database/client.js';
import { IdentityRepository } from './repositories/identity-repository.js';
import { PresenceRegistry } from './services/presence-registry.js';
import { WorldRoom } from './rooms/world-room.js';
import { GameplayRepository } from './repositories/gameplay-repository.js';
import { GameplayService } from './services/gameplay-service.js';
import { CombatArenaRoom } from './rooms/combat-arena-room.js';
const env = readEnvironment();
const db = createDatabase(env.DATABASE_URL);
const identities = new IdentityRepository(db);
const presence = new PresenceRegistry();
let worldReady = false;
class ConfiguredWorldRoom extends WorldRoom {
  constructor() {
    super(
      identities,
      presence,
      env.DEV_IDENTITY_ENABLED,
      new GameplayService(
        new GameplayRepository(db, env.TREE_GROWTH_SECONDS * 1000),
      ),
    );
  }
}
const httpServer = createServer(
  createHttpApp(db, identities, env.DEV_IDENTITY_ENABLED, () => worldReady),
);
const server = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
  gracefullyShutdown: false,
  greet: false,
});
matchMaker.controller.exposedMethods = [];
server.define(WORLD_ROOM, ConfiguredWorldRoom);
if (env.DEV_IDENTITY_ENABLED) server.define('combat-arena', CombatArenaRoom);
try {
  await db.$connect();
  await db.$transaction(
    FARM_PLOTS.map((plot) =>
      db.farmPlot.upsert({
        where: { id: plot.id },
        create: plot,
        update: { mapId: plot.mapId, tileX: plot.tileX, tileY: plot.tileY },
      }),
    ),
  );
  await server.listen(env.PORT, env.HOST);
  await matchMaker.createRoom(WORLD_ROOM, {});
  worldReady = true;
  console.info(`Aetheria server ready on ${env.HOST}:${env.PORT}`);
} catch {
  console.error(
    'startup_failed: check database, migration and port configuration',
  );
  await db.$disconnect();
  process.exitCode = 1;
  await server.gracefullyShutdown(false);
}
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  worldReady = false;
  await server.gracefullyShutdown(false);
  await db.$disconnect();
}
process.on('SIGINT', () => {
  void shutdown();
});
process.on('SIGTERM', () => {
  void shutdown();
});
