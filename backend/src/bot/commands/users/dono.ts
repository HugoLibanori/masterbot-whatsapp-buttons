import contato from './contato.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';

import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { createText } from '../../../utils/utils.js';
import * as types from '../../../types/BaileysTypes/index.js';

const command: Command = {
  name: 'dono',
  description: 'Exibe o dono do grupo ou o responsável pelo bot no privado.',
  category: 'admins',
  aliases: ['dono'], // não mude o index 0 do array pode dar erro no guia dos comandos.
  group: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    if (!messageContent.isGroup) {
      return contato.exec(sock, message, messageContent, args, dataBot, textMessage);
    }
    const { grupo, id_chat } = messageContent;
    const { owner } = { ...grupo };

    if (owner)
      await sock.replyWithMentions(
        id_chat,
        createText(textMessage.grupo.dono.msgs.resposta, owner.replace('@s.whatsapp.net', '')),
        [owner],
        message,
      );
    else await sock.replyText(id_chat, textMessage.grupo.dono.msgs.sem_dono, message);
  },
};

export default command;
