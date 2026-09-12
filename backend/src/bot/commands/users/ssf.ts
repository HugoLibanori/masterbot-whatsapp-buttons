import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { typeMessages } from '../../messages/contentMessage.js';
import {
  createTransparentSticker,
  removeBackground,
  getRemoveBgApiKey,
} from '../../api/sticker.js';
import * as userController from '../../controllers/UserController.js';
import { downloadMediaSafe, unwrapMessage } from '../../../utils/utils.js';
import sharp from 'sharp';

const command: Command = {
  name: 'ssf',
  description: 'Cria figurinha sem fundo.',
  category: 'users',
  minType: 'vip',
  aliases: ['ssf'],
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ) => {
    const { id_chat, quotedMsg, type, contentQuotedMsg, media, sender } = messageContent;
    try {
      const apiKey = getRemoveBgApiKey(dataBot);
      if (!apiKey) {
        await sock.replyText(id_chat, textMessage.utilidades.rbg.msgs.sem_api_key, message);
        return;
      }

      const pack: string | null = await userController.getPack(sender!);
      const author: string | null = await userController.getAuthor(sender!);
      const { seconds } = { ...media };
      const { author_sticker, pack_sticker } = dataBot;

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
        await sock.sendText(id_chat, textMessage.figurinhas.ssf.msgs.erro_imagem);
        return;
      }

      await sock.sendReact(message.key, '🕒', id_chat);
      await sock.sendText(id_chat, textMessage.figurinhas.ssf.msgs.espera);

      let bufferMidia = await downloadMediaSafe(dataMsg.message, dataMsg.type);
      if (!bufferMidia || bufferMidia.length === 0) {
        throw { erro: 'Não foi possível baixar a imagem enviada.' };
      }

      if (isSticker) {
        bufferMidia = await sharp(bufferMidia).png().toBuffer();
      }

      const bufferBg = await removeBackground(bufferMidia, apiKey);

      const resultadoSticker = await createTransparentSticker(bufferBg, {
        pack: pack?.trim() || pack_sticker?.trim() || 'M@ste® Bot',
        autor: author?.trim() || author_sticker?.trim() || 'M@ste® Bot Stickers',
      });

      await sock.sendSticker(id_chat, resultadoSticker);
      await sock.sendReact(message.key, '✅', id_chat);
    } catch (error: any) {
      console.error('[SSF] Erro:', error);
      await sock.sendReact(message.key, '❌', id_chat);
      const msgErro =
        error?.erro ||
        error?.message ||
        textMessage.figurinhas.ssf.msgs.erro_remover ||
        'Houve um erro ao remover o fundo da imagem.';
      await sock.replyText(id_chat, `[❗] ${msgErro}`, message);
    }
  },
};

export default command;
