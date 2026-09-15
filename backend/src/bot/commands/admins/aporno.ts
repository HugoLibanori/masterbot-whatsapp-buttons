import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';

import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'anti-porno',
  description: 'Ativa e desativa o anti-porno do grupo.',
  category: 'admins',
  aliases: ['aporno', 'ap', 'antiporno'], // não mude o index 0 do array pode dar erro no guia dos comandos.
  group: true,
  admin: true,
  isBotAdmin: true,
  minType: 'vip',
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat, grupo, textReceived, isOwnerBot } = messageContent;
    const { dataBd, id_group } = { ...grupo };

    // Apenas o dono do bot pode ativar/desativar o anti-porno
    if (!isOwnerBot) {
      const contatoDono = dataBot.name_admin ? `o criador (${dataBot.name_admin})` : 'o dono do bot';
      await sock.replyText(
        id_chat,
        `👑 *Recurso Adicional / Exclusivo!* 🚫\n\n` +
          `O sistema de moderação Anti-Pornô utiliza Inteligência Artificial avançada em tempo real e é gerenciado exclusivamente pelo dono do bot.\n\n` +
          `💬 Entre em contato com ${contatoDono} para contratar e ativar este recurso no seu grupo!`,
        message,
      );
      return { status: false };
    }

    let objTime = {
      start: '',
      end: '',
    };

    if (args.length > 0) {
      const [start, end] = textReceived.split(',');
      objTime = {
        start,
        end,
      };
    }

    const estadoNovo = !dataBd.antiporno.status;
    await grupoController.changeAntiPorno(id_group, estadoNovo, objTime);
    const resposta = estadoNovo
      ? textMessage.grupo.aporno.msgs.ligado
      : textMessage.grupo.aporno.msgs.desligado;

    await sock.replyText(id_chat, resposta, message);
  },
};

export default command;
