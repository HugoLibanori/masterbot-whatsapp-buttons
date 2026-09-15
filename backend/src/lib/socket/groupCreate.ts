import * as types from '../../types/BaileysTypes/index.js';
import { schedule } from './rateLimiter.js';

export async function groupCreate(sock: types.MyWASocket, subject: string, participants: string[]) {
  return await schedule(() => sock.groupCreate(subject, participants));
}
