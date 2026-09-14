import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';

import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { commandErrorMsg } from '../../../utils/utils.js';
import { unwrapMessage } from '../../../utils/mediaHelper.js';

const command: Command = {
  name: 'apg',
  description: 'Apaga uma mensagem do grupo.',
  category: 'admins',
  aliases: ['apg'], // não mude o index 0 do array pode dar erro no guia dos comandos.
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
    const { quotedMsg, id_chat, command, grupo } = messageContent;

    if (!quotedMsg) return await sock.replyText(id_chat, commandErrorMsg(command), message);

    // Extrai informações da mensagem citada
    const rawMsg = message?.message;
    const unwrapped = unwrapMessage(rawMsg) || rawMsg;
    const contextInfo =
      unwrapped?.extendedTextMessage?.contextInfo ||
      unwrapped?.imageMessage?.contextInfo ||
      unwrapped?.videoMessage?.contextInfo ||
      unwrapped?.documentMessage?.contextInfo ||
      unwrapped?.stickerMessage?.contextInfo ||
      unwrapped?.audioMessage?.contextInfo ||
      (Object.values(unwrapped || {}).find(
        (v: any) => v && typeof v === 'object' && v?.contextInfo,
      ) as any)?.contextInfo;

    const participantRaw = contextInfo?.participant;
    const botNum = (dataBot?.number_bot || '').replace(/\D+/g, '');
    const partNum = (participantRaw || '').replace(/\D+/g, '');

    const isFromBot = !participantRaw || (Boolean(botNum) && Boolean(partNum) && botNum === partNum);

    // Se for mensagem de outro membro no grupo, o WhatsApp exige que o bot seja administrador
    if (!isFromBot && messageContent.isGroup && !grupo?.isBotAdmin) {
      return await sock.replyText(
        id_chat,
        '⚠️ *Para apagar mensagens de outros membros, o bot precisa ser administrador do grupo.* Promova o bot a admin e tente novamente.',
        message,
      );
    }

    try {
      // 1. Apaga a mensagem citada
      await sock.deleteMessage(id_chat, message, true);

      // 2. Se o bot for admin do grupo, apaga também o comando !apg para manter o chat limpo
      if (grupo?.isBotAdmin) {
        try {
          await sock.deleteMessage(id_chat, message, false);
        } catch {
          // Ignora se não conseguir apagar a mensagem do comando
        }
      }
    } catch (error) {
      console.error('[apg] Erro ao tentar apagar mensagem:', error);
      await sock.replyText(
        id_chat,
        '❌ *Não foi possível apagar a mensagem.* (Mensagens com mais de 2 dias não podem ser apagadas pelo WhatsApp).',
        message,
      );
    }
  },
};

export default command;
