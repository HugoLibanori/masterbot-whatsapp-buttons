import { isLidUser, isPnUser } from 'baileys';
import type { Command } from '../../../interfaces/index.js';

const command: Command = {
  name: 'payment',
  description: 'Testa o cartão Pix nativo no privado do dono.',
  category: 'owner',
  aliases: ['payment', 'payment_info'],
  owner: true,

  async exec(sock, message, { id_chat, isGroup, isOwnerBot }, args, dataBot) {
    if (!isOwnerBot) return;
    if (isGroup || (!isPnUser(id_chat) && !isLidUser(id_chat))) {
      return sock.sendText(id_chat, 'Faça o teste do cartão Pix no privado do bot.');
    }

    const withImage = ['imagem', 'image'].includes(args[0]?.toLowerCase());
    const prefix = dataBot.prefix || '!';
    if (args.length > 1 || (args.length === 1 && !withImage)) {
      return sock.sendText(id_chat, `Use *${prefix}payment* ou *${prefix}payment imagem*.`);
    }

    const variant = withImage ? 'com imagem' : 'sem imagem';
    const sent = await sock.sendPaymentInfo(id_chat, withImage).catch(() => undefined);
    const status = sent?.key?.id
      ? 'Confira se o cartão Pix apareceu no celular e na Web. Não faça pagamento.'
      : 'Não consegui confirmar o envio do cartão Pix pela Baileys.';
    await sock.sendText(id_chat, `🧪 Pix v2 ${variant} — ${status}`);
  },
};

export default command;
