import type { MyButtons, MyWASocket } from '../../types/BaileysTypes/index.js';
import { sendInteractiveMessage } from './sendInteractiveMessage.js';

export async function sendButtons(
  sock: MyWASocket,
  chatId: string,
  options: MyButtons,
  image?: Buffer,
) {
  const { buttons, footer, mentions, quoted } = options;
  const body = options.text || options.caption;
  if (!body || !buttons.length) throw new Error('Informe o texto e os botões da mensagem.');

  return sendInteractiveMessage(
    sock,
    chatId,
    {
      replyButtons: {
        body,
        footer,
        header: image ? { image } : undefined,
        buttons: buttons.map(({ buttonId, buttonText }) => ({
          id: buttonId,
          text: buttonText.displayText || buttonId,
        })),
      },
      mentions,
    },
    options.fallbackText || body,
    quoted,
  );
}
