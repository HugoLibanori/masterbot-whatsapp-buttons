import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { createText } from '../../../utils/utils.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'topativos',
  description: 'Mostra os membros mais ativos do grupo.',
  category: 'admins',
  aliases: ['topativos', 'top', 'ativos'],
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
      return await sock.sendText(id_chat, textMessage.grupo.ibanir.msgs.erro_contador);
    }

    let qtd = 10;
    if (args.length > 0) {
      const parsed = parseInt(args[0], 10);
      if (!isNaN(parsed) && parsed > 0) {
        qtd = Math.min(parsed, 50);
      }
    }

    const userActive = await grupoController.getActiveParticipants(id_chat, qtd);
    if (!userActive || userActive.length === 0) {
      return await sock.sendText(
        id_chat,
        '📊 Nenhum membro com mensagens contabilizadas neste grupo ainda.',
      );
    }

    const mentions: string[] = [];
    let respText = createText(
      textMessage.grupo.topativos.msgs.resposta_titulo,
      userActive.length.toString(),
    );

    for (let i = 0; i < userActive.length; i++) {
      let medalha = '';
      switch (i + 1) {
        case 1:
          medalha = '🥇';
          break;
        case 2:
          medalha = '🥈';
          break;
        case 3:
          medalha = '🥉';
          break;
        default:
          medalha = '🔹';
      }

      respText += createText(
        textMessage.grupo.topativos.msgs.resposta_itens,
        medalha,
        String(i + 1),
        userActive[i].id_usuario.replace(/@s.whatsapp.net/g, ''),
        userActive[i].msg.toString(),
      );
      mentions.push(userActive[i].id_usuario);
    }

    respText += `╠\n╚═〘 ${name?.trim() || 'MasterBot'}® 〙`;
    await sock.sendTextWithMentions(id_chat, respText, mentions);
  },
};

export default command;
