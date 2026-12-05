import type { MyButtons, MyWASocket } from '../../types/BaileysTypes/index.js';
import { quickReplyButtons, sendInteractiveMessage } from './sendInteractiveMessage.js';
import { updatePresence } from './updatePresence.js';

export async function sendButtons(sock: MyWASocket, chatId: string, options: MyButtons) {
  const { text, buttons, footer, mentions } = options;
  if (!text || !buttons.length) throw new Error('sendButtons: text and buttons are required');

  await updatePresence(sock, chatId, 'composing');
  return sendInteractiveMessage(sock, chatId, {
    body: { text },
    footer: footer ? { text: footer } : undefined,
    contextInfo: mentions?.length ? { mentionedJid: mentions } : undefined,
    nativeFlowMessage: { buttons: quickReplyButtons(buttons), messageParamsJson: '' },
  }, buttons);
}
