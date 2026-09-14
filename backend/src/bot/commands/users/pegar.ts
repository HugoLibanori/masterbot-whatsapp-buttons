import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { XpDropService } from '../../../services/XpDropService.js';

const command: Command = {
  name: 'pegar',
  description: 'Resgata um Drop de XP ativo no grupo.',
  category: 'users',
  aliases: ['pegar', 'resgatar', 'claim'],
  group: true,
  admin: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat, sender, pushName } = messageContent;

    if (!dataBot?.xp?.status) {
      return await sock.sendText(
        id_chat,
        '❌ O sistema de XP está desativado no momento.',
      );
    }

    if (!sender) return;

    const result = await XpDropService.claimDrop(sock, id_chat, sender, pushName || undefined);
    if (result.success) {
      await sock.sendReact(message.key, '⚡', id_chat);
      await sock.sendTextWithMentions(id_chat, result.message, [sender]);
    } else {
      await sock.replyText(id_chat, result.message, message);
    }
  },
};

export default command;
