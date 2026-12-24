import type { ListOptions } from 'baileys';
import type { MyWASocket } from '../../types/BaileysTypes/index.js';
import { sendInteractiveMessage } from './sendInteractiveMessage.js';

export function formatListText(list: ListOptions) {
  const sections = list.sections.map(({ title, rows }) => {
    const lines = rows.map((row) => `${row.title} — ${'id' in row ? row.id : row.rowId}`);
    return [title, ...lines].filter(Boolean).join('\n');
  });
  return [list.title, list.body, ...sections].filter(Boolean).join('\n\n');
}

export function sendList(sock: MyWASocket, chatId: string, list: ListOptions) {
  return sendInteractiveMessage(sock, chatId, { list }, formatListText(list));
}
