import * as types from '../../types/BaileysTypes/index.js';
import { schedule } from './rateLimiter.js';
import { generateMessageIDV2 } from 'baileys';

export async function relayMessage(
  sock: types.MyWASocket,
  id_chat: string,
  message: types.MyWAMessageContent,
) {
  const msgId = generateMessageIDV2(sock.user?.id);
  await schedule(() => sock.relayMessage(id_chat, message, { messageId: msgId }));
}
