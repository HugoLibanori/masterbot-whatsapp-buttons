import * as types from '../../types/BaileysTypes/index.js';
import { schedule } from './rateLimiter.js';

export async function readMessage(
  sock: types.MyWASocket,
  id_msg: types.MyWAMessage | types.MyWAMessageKey,
): Promise<void> {
  return await schedule(() => sock.readMessages(['key' in id_msg ? id_msg.key : id_msg]));
}
