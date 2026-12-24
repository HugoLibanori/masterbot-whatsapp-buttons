import type { MyButtonPix, MyWASocket } from '../../types/BaileysTypes/index.js';
import { sendInteractiveMessage } from './sendInteractiveMessage.js';

export async function sendButtonPix(sock: MyWASocket, chatId: string, options: MyButtonPix) {
  const { text, key, merchantName, mentions } = options;
  if (!key.trim()) throw new Error('Chave Pix não configurada.');

  // Em grupos e em clientes sem o botão, a chave continua visível e selecionável.
  const body = `${text}\n\n*Recebedor* — ${merchantName}\n*Chave Pix*\n${key}`;
  return sendInteractiveMessage(
    sock,
    chatId,
    {
      interactive: {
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
