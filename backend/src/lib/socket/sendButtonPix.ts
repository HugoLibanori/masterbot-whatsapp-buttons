import { readFile } from 'node:fs/promises';
import { isJidGroup } from 'baileys';
import type { MyButtonPix, MyWASocket } from '../../types/BaileysTypes/index.js';
import { sendInteractiveMessage } from './sendInteractiveMessage.js';

const pixBanner = new URL('../../../src/bot/midia/pix.jpg', import.meta.url);

export async function sendButtonPix(sock: MyWASocket, chatId: string, options: MyButtonPix) {
  const { text, key, merchantName, mentions } = options;
  if (!key.trim()) throw new Error('Chave Pix não configurada.');

  // No privado, sem mídia, o Baileys troca o botão no celular por um cartão de oferta.
  const image = isJidGroup(chatId) ? undefined : await readFile(pixBanner).catch(() => undefined);
  const body = `${text}\n\n*Recebedor* — ${merchantName}\n*Chave Pix*\n${key}`;
  return sendInteractiveMessage(
    sock,
    chatId,
    {
      interactive: {
        header: image ? { image } : undefined,
        body,
        footer: 'Confira o recebedor no app do banco antes de pagar.',
        nativeFlow: {
          copyButtonFormat: 'auto',
          buttons: [{ type: 'cta_copy', text: 'Copiar chave Pix', code: key }],
        },
      },
      mentions,
    },
    body,
  );
}
