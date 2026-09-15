import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'sairgrupos',
  description: 'Faz o bot sair de todos os grupos cadastrados.',
  category: 'owner',
  aliases: ['sairgrupos', 'sairdetodos'],
  group: false,
  admin: false,
  owner: true,
  isBotAdmin: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat } = messageContent;
    try {
      const grupos = await grupoController.getAllGroups(sock);
      if (!grupos || !grupos.length) {
        await sock.replyText(id_chat, 'ℹ️ O bot não está em nenhum grupo no momento.', message);
        return { status: true };
      }

      await sock.replyText(
        id_chat,
        `⏳ Saindo de *${grupos.length}* grupo(s)... Aguarde um momento.`,
        message,
      );

      let count = 0;
      for (const gp of grupos) {
        try {
          await sock.groupLeave(gp.id_grupo);
          await grupoController.removeGroupBd(gp.id_grupo);
          count++;
          await new Promise((resolve) => setTimeout(resolve, 1200));
        } catch (e) {
          console.error(`Erro ao sair do grupo ${gp.id_grupo}:`, e);
        }
      }

      await sock.replyText(
        id_chat,
        `✅ O bot saiu com sucesso de *${count}* grupo(s)!`,
        message,
      );
      return { status: true };
    } catch (err: any) {
      console.error('Erro no comando sairgrupos:', err);
      await sock.replyText(id_chat, '❌ Erro ao sair de todos os grupos.', message);
      return { status: false };
    }
  },
};

export default command;
