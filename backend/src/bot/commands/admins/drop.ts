import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { XpDropService } from '../../../services/XpDropService.js';

const command: Command = {
  name: 'drop',
  description: 'Dispara uma Chuva de XP / Drop no grupo para quem pegar primeiro.',
  category: 'admins',
  aliases: ['drop', 'chuva', 'dropxp'],
  group: true,
  admin: true,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat } = messageContent;

    if (!dataBot?.xp?.status) {
      return await sock.sendText(
        id_chat,
        '❌ O sistema de XP está desativado no momento.',
      );
    }

    let amount = 50;
    if (args.length > 0) {
      const parsed = parseInt(args[0], 10);
      if (!isNaN(parsed) && parsed > 0 && parsed <= 500) {
        amount = parsed;
      }
    }

    const success = await XpDropService.triggerDrop(sock, id_chat, amount, 'admin');
    if (!success) {
      await sock.replyText(
        id_chat,
        '⚠️ Já existe um Drop de XP ativo aguardando resgate neste grupo!',
        message,
      );
    }
  },
};

export default command;
