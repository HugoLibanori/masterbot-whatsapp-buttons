import { pixRecipient } from '../../../configs/configBot/pix.js';
import type { Command } from '../../../interfaces/index.js';

const command: Command = {
  name: 'Pix',
  description: 'Envia a chave Pix do criador do bot.',
  category: 'users',
  aliases: ['pix'],

  async exec(sock, message, { id_chat, pushName }, args, dataBot, textMessage) {
    await sock.sendButtonPix(id_chat, {
      text: textMessage.utilidades.pix.msgs.resposta.replace('{p1}', () => pushName || 'Usuário'),
      ...pixRecipient,
    });
  },
};

export default command;
