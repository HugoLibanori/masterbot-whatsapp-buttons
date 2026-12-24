import * as types from '../../types/BaileysTypes/index.js';
import NodeCache from 'node-cache';
import { schedule } from './rateLimiter.js';

// throttle presence updates per chat
const lastPresence = new NodeCache({ stdTTL: 8, useClones: false });

export async function updatePresence(
  sock: types.MyWASocket,
  chatId: string,
  status: 'composing' | 'recording' | 'paused',
): Promise<void> {
  if (!chatId || lastPresence.has(chatId)) return;
  lastPresence.set(chatId, true);

  await schedule(() => sock.sendPresenceUpdate(status, chatId));
  // Do NOT send 'paused' to reduce traffic
}
