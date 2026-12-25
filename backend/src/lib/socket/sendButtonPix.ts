import { randomBytes } from 'node:crypto';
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

// A Web só reconhece payment_info com um pedido, mesmo para uma chave sem valor fixo.
const testNotice = 'Teste de exibição do Pix. Não faça pagamento.';

function pixPaymentParams() {
  const zero = { value: 0, offset: 1 };
  const reference = randomBytes(6).toString('hex').toUpperCase();
  return {
    reference_id: reference,
    currency: 'BRL',
    type: 'physical-goods',
    total_amount: zero,
    order: {
      order_type: 'ORDER_WITHOUT_AMOUNT',
      status: 'payment_requested',
      subtotal: zero,
      items: [{ retailer_id: `custom-item-${reference}`, name: '', amount: zero, quantity: 0 }],
    },
    payment_settings: [
      {
        type: 'pix_static_code',
        pix_static_code: {
          merchant_name: pixRecipient.merchantName,
          key: pixRecipient.key,
          key_type: 'EVP',
        },
      },
      { type: 'cards', cards: { enabled: false } },
    ],
    external_payment_configurations: [
      { type: 'payment_instruction', payment_instruction: testNotice },
    ],
    additional_note: '',
  };
}

// O teste envia apenas payment_info para distinguir o cartão do botão de cópia de !pix.
export async function sendPaymentInfo(sock: MyWASocket, chatId: string, withImage: boolean) {
  const header = withImage ? { image: await readFile(pixBanner) } : undefined;
  return schedule(() =>
    sock.sendMessage(chatId, {
      interactive: {
        header,
        body: `🧪 ${testNotice}`,
        nativeFlow: {
          buttons: [{ name: 'payment_info', params: pixPaymentParams() }],
        },
      },
    }),
  );
}
