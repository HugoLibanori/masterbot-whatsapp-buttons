import { readFile } from 'node:fs/promises';
import { isJidGroup } from 'baileys';
import type { MyButtonPix, MyWASocket } from '../../types/BaileysTypes/index.js';
import { pixRecipient } from '../../configs/configBot/pix.js';
import { schedule } from './rateLimiter.js';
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

// Teste isolado: uma resposta em texto ou cta_copy mascararia a falha do cartão.
export async function sendPaymentInfo(sock: MyWASocket, chatId: string, withImage: boolean) {
  const header = withImage ? { image: await readFile(pixBanner) } : undefined;
  const pix = {
    merchant_name: pixRecipient.merchantName,
    key: pixRecipient.key,
    key_type: 'EVP',
  };

  return schedule(() =>
    sock.sendMessage(chatId, {
      interactive: {
        header,
        body: '🧪 Teste de exibição do Pix. Não faça pagamento.',
        nativeFlow: {
          buttons: [
            {
              name: 'payment_info',
              params: {
                payment_settings: [{ type: 'pix_static_code', pix_static_code: pix }],
              },
            },
          ],
        },
      },
    }),
  );
}
