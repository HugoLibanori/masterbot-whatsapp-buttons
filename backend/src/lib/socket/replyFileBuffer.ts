import * as types from '../../types/BaileysTypes/index.js';
import { typeMessages } from '../../bot/messages/contentMessage.js';
import { schedule } from './rateLimiter.js';

export async function replyFileBuffer(
  sock: types.MyWASocket,
  type: string,
  id_chat: string,
  buffer: Buffer,
  legenda: string,
  quotedMsg: types.MyWAMessage | undefined,
  mimetype = '',
): Promise<types.MyWAMessage | undefined> {
  const options = quotedMsg ? { quoted: quotedMsg } : undefined;
  if (type === typeMessages.VIDEO) {
    return await schedule(() =>
      sock.sendMessage(
        id_chat,
        { video: buffer, caption: legenda, mimetype },
        options,
      ),
    );
  } else if (type === typeMessages.IMAGE) {
    return await schedule(() =>
      sock.sendMessage(
        id_chat,
        { image: buffer, caption: legenda, ...(mimetype ? { mimetype } : {}) },
        options,
      ),
    );
  } else if (type === typeMessages.DOCUMENT || type === 'document') {
    return await schedule(() =>
      sock.sendMessage(
        id_chat,
        {
          document: buffer,
          mimetype: mimetype || 'application/octet-stream',
          fileName: 'imagem_sem_fundo.png',
          caption: legenda,
        },
        options,
      ),
    );
  } else if (type === typeMessages.AUDIO) {
    return await schedule(() =>
      sock.sendMessage(id_chat, { audio: buffer, mimetype }, options),
    );
  }
  return;
}
