import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { createText } from '../../../utils/utils.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'atividade',
  description: 'Mostra as estatísticas de mensagens de um membro ou de você mesmo.',
  category: 'admins',
  aliases: ['atividade'],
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
    const { id_chat, grupo, quotedMsg, contentQuotedMsg, sender } = messageContent;
    const { dataBd, mentionedJid } = { ...grupo };

    if (!dataBd?.contador?.status) {
      return await sock.sendText(id_chat, textMessage.grupo.atividade.msgs.erro_contador);
    }

    let targetUser = sender;
    if (quotedMsg && contentQuotedMsg?.sender) {
      targetUser = contentQuotedMsg.sender;
    } else if (mentionedJid && mentionedJid.length > 0) {
      targetUser = mentionedJid[0];
    }

    if (!targetUser) return;

    const userActivity = await grupoController.getUserActivity(id_chat, targetUser);
    if (!userActivity) {
      return await sock.replyText(
        id_chat,
        `📊 @${targetUser.replace('@s.whatsapp.net', '')} ainda não possui mensagens contabilizadas neste grupo.`,
        message,
      );
    }

    const respActivity = createText(
      textMessage.grupo.atividade.msgs.resposta,
      (userActivity.msg || 0).toString(),
      (userActivity.texto || 0).toString(),
      (userActivity.imagem || 0).toString(),
      (userActivity.video || 0).toString(),
      (userActivity.sticker || 0).toString(),
      (userActivity.audio || 0).toString(),
      (userActivity.outro || 0).toString(),
    );

    await sock.replyText(id_chat, respActivity, message);
  },
};

export default command;
