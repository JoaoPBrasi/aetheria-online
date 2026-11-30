import { afterEach, expect, it, vi } from 'vitest';
import { ArenaSeatService } from './arena-seat-service.js';

afterEach(() => vi.useRealTimers());

it('mantém arena indisponível sem modo de desenvolvimento', async () => {
  const query = vi.fn();
  const create = vi.fn();
  await expect(
    new ArenaSeatService(false, { query, create }).reserve('local'),
  ).rejects.toMatchObject({ status: 404 });
  expect(query).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
});

it('limita reservas repetidas e permite nova tentativa após dois segundos', async () => {
  vi.useFakeTimers();
  const query = vi.fn().mockResolvedValue([]);
  const create = vi.fn().mockResolvedValue({ sessionId: 'teste' });
  const service = new ArenaSeatService(true, { query, create });
  await expect(service.reserve('local')).resolves.toMatchObject({
    sessionId: 'teste',
  });
  await expect(service.reserve('local')).rejects.toMatchObject({ status: 429 });
  vi.advanceTimersByTime(2000);
  await expect(service.reserve('local')).resolves.toMatchObject({
    sessionId: 'teste',
  });
  expect(create).toHaveBeenCalledTimes(2);
});

it('inclui reservas simultâneas no limite e libera contador após falha', async () => {
  const query = vi.fn().mockResolvedValue(Array(32).fill({}));
  const create = vi.fn().mockResolvedValue({ sessionId: 'teste' });
  const service = new ArenaSeatService(true, { query, create });
  await expect(service.reserve('a')).rejects.toMatchObject({ status: 503 });
  expect(create).not.toHaveBeenCalled();
  query.mockResolvedValue(Array(31).fill({}));
  const results = await Promise.allSettled([
    service.reserve('b'),
    service.reserve('c'),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(create).toHaveBeenCalledTimes(1);
});
