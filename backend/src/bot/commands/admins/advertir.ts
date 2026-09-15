import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';

import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import * as userController from '../../controllers/UserController.js';
import { createText } from '../../../utils/utils.js';

const command: Command = {
  name: 'advertencia',
  description: 'Adverti um membro.',
  category: 'admins',
  aliases: ['advertir', 'warn'], // não mude o index 0 do array pode dar erro no guia dos comandos.
  group: true,
  admin: true,
  owner: false,
  isBotAdmin: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const {
      id_chat,
      grupo: {
        id_group,
        dataBd: { admins },
        mentionedJid,
      },
      contentQuotedMsg,
      quotedMsg,
      numberBot,
    } = messageContent;

    let user: string | undefined;

    if (mentionedJid && mentionedJid.length > 0) {
      user = mentionedJid[0];
    } else if (quotedMsg && contentQuotedMsg) {
      user = contentQuotedMsg.sender;
    }

    if (!user) {
      return await sock.replyText(
        id_chat,
        `⚠️ Marque ou responda a mensagem de quem você deseja advertir. Ex: *!advertir @usuario*`,
        message,
      );
    }

    if (user === numberBot)
      return await sock.replyText(
        id_chat,
        createText(textMessage.grupo.advertir.msgs.erro_advertir),
        message,
      );

    if (!admins.includes(user)) {
      await userController.changeWarning(user, 1);
      const warning = (await userController.getUserWarning(user)) || 1;
      const cleanUser = user.replace(/:[0-9]+/, '').replace(/@.+/, '');

      if (warning >= 3) {
        await sock.removerParticipant(id_group, user);
        await sock.sendTextWithMentions(
          id_chat,
          `⚠️ *@${cleanUser}* recebeu a 3ª advertência!\n❌ *Limite máximo atingido! Usuário banido do grupo.*`,
          [user],
        );
        await userController.resetWarn(user);
      } else {
        await sock.sendTextWithMentions(
          id_chat,
          `⚠️ *@${cleanUser}* foi advertido por um administrador!\n📊 Advertências: *${warning}/3*\n❗ Ao atingir 3 advertências você será banido automaticamente.`,
          [user],
        );
      }
    } else {
      await sock.replyText(id_chat, createText(textMessage.grupo.advertir.admin), message);
    }
  },
};

export default command;
