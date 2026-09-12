import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { typeMessages } from '../../messages/contentMessage.js';
import { removeBackground, getRemoveBgApiKey } from '../../api/sticker.js';
import { downloadMediaSafe, unwrapMessage } from '../../../utils/utils.js';
import sharp from 'sharp';

const command: Command = {
  name: 'rbg',
  description: 'Remove fundo de imagem e envia a imagem sem fundo',
  category: 'users',
  minType: 'vip',
  aliases: ['rbg'],
  group: false,
  admin: false,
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
    const { id_chat, quotedMsg, type, contentQuotedMsg, media } = messageContent;
    try {
      const apiKey = getRemoveBgApiKey(dataBot);
      if (!apiKey) {
        await sock.replyText(id_chat, textMessage.utilidades.rbg.msgs.sem_api_key, message);
        return;
      }

      const { seconds } = { ...media };

      const dataMsg = {
        type: quotedMsg ? contentQuotedMsg?.type : type,
        message: quotedMsg ? (contentQuotedMsg?.message ?? message) : message,
        seconds: quotedMsg ? contentQuotedMsg?.seconds : seconds,
        mimetype: quotedMsg ? contentQuotedMsg?.mimetype : media?.mimetype,
      };

      let isImage = dataMsg.type === typeMessages.IMAGE || dataMsg.type === 'imageMessage';
      let isSticker = dataMsg.type === typeMessages.STICKER || dataMsg.type === 'stickerMessage';

      if (!isImage && !isSticker) {
        const inner = unwrapMessage(dataMsg.message?.message || dataMsg.message);
        if (inner?.imageMessage) {
          dataMsg.type = typeMessages.IMAGE;
          isImage = true;
        } else if (inner?.stickerMessage) {
          dataMsg.type = typeMessages.STICKER;
          isSticker = true;
        }
      }

      if (!isImage && !isSticker) {
        await sock.sendText(id_chat, textMessage.utilidades.rbg.msgs.invalido);
        return;
      }

      await sock.sendReact(message.key, '🕒', id_chat);
      await sock.sendText(id_chat, textMessage.utilidades.rbg.msgs.espera);

      let bufferMidia = await downloadMediaSafe(dataMsg.message, dataMsg.type);
      if (!bufferMidia || bufferMidia.length === 0) {
        throw { erro: 'Não foi possível baixar a imagem enviada.' };
      }

      if (isSticker) {
        bufferMidia = await sharp(bufferMidia).png().toBuffer();
      }

      const bufferBg = await removeBackground(bufferMidia, apiKey);

      // Envia como imagem
      await sock.replyFileBuffer(
        typeMessages.IMAGE,
        id_chat,
        bufferBg,
        'Sua imagem sem fundo!',
        message,
        'image/png',
      );

      await sock.sendReact(message.key, '✅', id_chat);
    } catch (err: any) {
      console.error('[RBG] Erro:', err);
      await sock.sendReact(message.key, '❌', id_chat);
      const errMsg = err?.erro || err?.message || 'Houve um erro ao remover o fundo da imagem.';
      await sock.replyText(id_chat, `[❗] ${errMsg}`, message);
    }
  },
};

export default command;
