import { prepareWAMessageMedia } from 'baileys';
import type { MyButtons, MyWASocket } from '../../types/BaileysTypes/index.js';
import { quickReplyButtons, sendInteractiveMessage } from './sendInteractiveMessage.js';
import { updatePresence } from './updatePresence.js';

export async function replyButtonsWithImage(
  sock: MyWASocket,
  chatId: string,
  options: MyButtons,
  buffer: Buffer,
) {
  const { caption, buttons, footer, mentions } = options;
  await updatePresence(sock, chatId, 'composing');
  const { imageMessage } = await prepareWAMessageMedia({ image: buffer }, {
    upload: sock.waUploadToServer,
  });
  return sendInteractiveMessage(sock, chatId, {
    body: { text: caption || '' },
    footer: footer ? { text: footer } : undefined,
    header: { hasMediaAttachment: true, imageMessage },
    contextInfo: mentions?.length ? { mentionedJid: mentions } : undefined,
    nativeFlowMessage: { buttons: quickReplyButtons(buttons), messageParamsJson: '' },
  }, buttons);
}
