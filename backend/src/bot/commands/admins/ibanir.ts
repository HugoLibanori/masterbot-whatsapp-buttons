import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { createText } from '../../../utils/utils.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'ibanir',
  description: 'Remove do grupo membros inativos com menos de X mensagens.',
  category: 'admins',
  aliases: ['ibanir'],
  group: true,
  admin: true,
  isBotAdmin: true,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat, grupo } = messageContent;
    const { dataBd } = { ...grupo };
    const { number_bot } = dataBot;
    const { admins } = { ...dataBd };

    if (!dataBd?.contador?.status) {
      return await sock.sendText(id_chat, textMessage.grupo.ibanir.msgs.erro_contador);
    }

    if (!args.length || isNaN(Number(args[0]))) {
      return await sock.sendText(
        id_chat,
        '⚠️ Por favor, informe a quantidade máxima de mensagens. Ex: *!ibanir 5* (remove quem tem menos de 5 mensagens).',
      );
    }

    const qtd = Number(args[0]);
    if (qtd > 50 || qtd < 1) {
      return await sock.sendText(id_chat, textMessage.grupo.ibanir.msgs.limite_qtd);
    }

    const userInactive = await grupoController.getInactiveParticipants(id_chat, qtd);
    let usersBan = 0;

    if (userInactive.length) {
      for (const usuario of userInactive) {
        if (!admins?.includes(usuario.id_usuario) && usuario.id_usuario !== number_bot) {
          try {
            await sock.removerParticipant(id_chat, usuario.id_usuario);
            usersBan++;
          } catch (banErr) {
            console.error(`[ibanir] Erro ao remover ${usuario.id_usuario}:`, banErr);
          }
        }
      }
    }

    if (usersBan > 0) {
      await sock.replyText(
        id_chat,
        createText(textMessage.grupo.ibanir.msgs.sucesso, usersBan.toString(), qtd.toString()),
        message,
      );
    } else {
      await sock.replyText(id_chat, textMessage.grupo.ibanir.msgs.sem_inativo, message);
    }
  },
};

export default command;
