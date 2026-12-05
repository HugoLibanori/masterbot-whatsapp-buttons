import type { MyButtonPix, MyWASocket } from '../../types/BaileysTypes/index.js';
import { sendInteractiveMessage } from './sendInteractiveMessage.js';
import { updatePresence } from './updatePresence.js';

export async function sendButtonPix(sock: MyWASocket, chatId: string, options: MyButtonPix) {
  const { text, interactiveButtons } = options;
  if (text === undefined || !interactiveButtons.length) {
    throw new Error('sendButtonPix: text and interactiveButtons are required');
  }

  await updatePresence(sock, chatId, 'composing');
  return sendInteractiveMessage(sock, chatId, {
    body: { text },
    nativeFlowMessage: { buttons: interactiveButtons, messageParamsJson: '{}' },
  });
}
