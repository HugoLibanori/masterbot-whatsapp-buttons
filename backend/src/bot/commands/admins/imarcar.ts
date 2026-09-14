import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { createText } from '../../../utils/utils.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'imarcar',
  description: 'Marca membros inativos do grupo com menos de X mensagens.',
  category: 'admins',
  aliases: ['imarcar', 'inativos'],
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
    const { id_chat, grupo } = messageContent;
    const { dataBd } = { ...grupo };
    const { name } = dataBot;

    if (!dataBd?.contador?.status) {
      return await sock.sendText(id_chat, textMessage.grupo.imarcar.msgs.erro_contador);
    }

    let qtd = 1;
    if (args.length > 0) {
      const parsed = parseInt(args[0], 10);
      if (isNaN(parsed) || parsed < 1 || parsed > 100) {
        return await sock.sendText(
          id_chat,
          '⚠️ Por favor, informe uma quantidade válida de mensagens entre 1 e 100. Ex: !imarcar 5',
        );
      }
      qtd = parsed;
    }

    const userInactive = await grupoController.getInactiveParticipants(id_chat, qtd);
    const qtdInactive = userInactive.length;

    if (qtdInactive > 0) {
      const mentions: string[] = [];
      let respText = createText(
        textMessage.grupo.imarcar.msgs.resposta_titulo,
        qtd.toString(),
        qtdInactive.toString(),
      );
      respText += `═════════════════\n╠\n`;

      for (const usuario of userInactive) {
        respText += createText(
          textMessage.grupo.imarcar.msgs.resposta_itens,
          usuario.id_usuario.replace(/@s.whatsapp.net/g, ''),
          usuario.msg.toString(),
        );
        mentions.push(usuario.id_usuario);
      }
      respText += `╠\n╚═〘 ${name?.trim() || 'MasterBot'}® 〙`;
      await sock.sendTextWithMentions(id_chat, respText, mentions);
    } else {
      await sock.sendText(id_chat, textMessage.grupo.imarcar.msgs.sem_inativo);
    }
  },
};

export default command;
