import * as types from '../../../types/BaileysTypes/index.js';

import { commandErrorMsg, downloadMediaSafe, unwrapMessage } from '../../../utils/utils.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { typeMessages } from '../../messages/contentMessage.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';

const command: Command = {
  name: 'fotogrupo',
  description: 'Altera a foto do grupo.',
  category: 'admins',
  aliases: ['fotogrupo', 'photogroup', 'fg'], // não mude o index 0 do array pode dar erro no guia dos comandos.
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
  ) => {
    const { id_chat, quotedMsg, type, contentQuotedMsg, media, messageMedia, command } =
      messageContent;
    const { seconds } = { ...media };

    const dataMsg = {
      type: quotedMsg ? contentQuotedMsg?.type : type,
      message: quotedMsg ? (contentQuotedMsg?.message ?? message) : message,
      seconds: quotedMsg ? contentQuotedMsg?.seconds : seconds,
    };

    // Detecta se é imagem enviada com legenda, citada ou encapsulada
    let isImage = dataMsg.type === typeMessages.IMAGE || dataMsg.type === 'imageMessage';
    if (!isImage) {
      const inner = unwrapMessage(dataMsg.message?.message || dataMsg.message);
      if (inner?.imageMessage) {
        dataMsg.type = typeMessages.IMAGE;
        isImage = true;
      }
    }

    if (!isImage) {
      return await sock.replyText(
        id_chat,
        '❌ Envie uma foto com a legenda *!fotogrupo* ou responda a uma foto com *!fotogrupo*.',
        message,
      );
    }

    try {
      await sock.sendReact(message.key, '⏳', id_chat);

      const bufferPhoto = await downloadMediaSafe(dataMsg.message, 'image');
      if (!bufferPhoto || bufferPhoto.length === 0) {
        await sock.sendReact(message.key, '❌', id_chat);
        return await sock.replyText(id_chat, '❌ Não foi possível baixar a imagem enviada.', message);
      }

      await sock.changeProfilePhoto(id_chat, bufferPhoto);
      await sock.sendReact(message.key, '✅', id_chat);
      await sock.replyText(
        id_chat,
        textMessage?.grupo?.fotogrupo?.msgs?.sucesso || '✅ Foto do grupo alterada com sucesso!',
        message,
      );
    } catch (err: any) {
      console.error('Erro ao alterar foto do grupo:', err);
      await sock.sendReact(message.key, '❌', id_chat);
      await sock.replyText(
        id_chat,
        '❌ Erro ao alterar a foto do grupo. Verifique se o bot tem permissão de Administrador.',
        message,
      );
    }
  },
};

export default command;
