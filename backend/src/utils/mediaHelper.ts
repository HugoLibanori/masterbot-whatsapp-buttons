import https from 'https';
import {
  downloadMediaMessage,
  downloadContentFromMessage,
  normalizeMessageContent,
  proto,
  type WAMessage,
  type WASocket,
} from 'baileys';

export const ipv4Agent = new https.Agent({ family: 4 });

/**
 * Verifica recursivamente se a mensagem era originalmente de visualização única
 */
export const isViewOnceMessage = (msg: any): boolean => {
  if (!msg || typeof msg !== 'object') return false;
  if (msg.viewOnce === true) return true;
  if (msg.viewOnceMessage || msg.viewOnceMessageV2 || msg.viewOnceMessageV2Extension) return true;
  if (msg.message && isViewOnceMessage(msg.message)) return true;
  if (msg.ephemeralMessage?.message && isViewOnceMessage(msg.ephemeralMessage.message)) return true;
  if (
    msg.imageMessage?.viewOnce === true ||
    msg.videoMessage?.viewOnce === true ||
    msg.audioMessage?.viewOnce === true
  ) {
    return true;
  }
  return false;
};

/**
 * Desembrulha recursivamente qualquer mensagem que esteja encapsulada
 * em ephemeralMessage, viewOnceMessage, viewOnceMessageV2, viewOnceMessageV2Extension,
 * documentWithCaptionMessage, etc.
 */
export const unwrapMessage = (rawMsg: any): any => {
  if (!rawMsg || typeof rawMsg !== 'object') return rawMsg;

  // Usa o normalizador nativo do Baileys primeiro
  let current = normalizeMessageContent(rawMsg) || rawMsg;

  // Garantia extra de desempacotamento recursivo caso haja múltiplos níveis
  let depth = 0;
  while (current && typeof current === 'object' && depth < 10) {
    depth++;
    if (current.ephemeralMessage?.message) {
      current = current.ephemeralMessage.message;
    } else if (current.viewOnceMessage?.message) {
      current = current.viewOnceMessage.message;
    } else if (current.viewOnceMessageV2?.message) {
      current = current.viewOnceMessageV2.message;
    } else if (current.viewOnceMessageV2Extension?.message) {
      current = current.viewOnceMessageV2Extension.message;
    } else if (current.documentWithCaptionMessage?.message) {
      current = current.documentWithCaptionMessage.message;
    } else {
      break;
    }

    const next = normalizeMessageContent(current);
    if (next && next !== current) {
      current = next;
    }
  }

  return current;
};

/**
 * Baixa mídia de mensagens diretas,
 * mensagens citadas (quoted) e visualização única (view-once).
 */
export const downloadMediaSafe = async (
  messageInput: any,
  preferredType?: unknown,
  mediaSocket?: Pick<WASocket, 'updateMediaMessage'>,
): Promise<Buffer> => {
  if (!messageInput) {
    throw new Error('Nenhuma mensagem fornecida para download.');
  }

  const downloadOptions = () => ({ options: { signal: AbortSignal.timeout(30000) } });
  const target: WAMessage = messageInput.message
    ? messageInput
    : { key: {}, message: messageInput };
  const canRefresh = mediaSocket && target.key?.id && target.key.remoteJid;
  const download = (message: WAMessage) =>
    downloadMediaMessage(message, 'buffer', downloadOptions());

  try {
    // Restore protobuf defaults for media that supplies a directPath without a url.
    const message = target.message
      ? { ...target, message: proto.Message.fromObject(target.message) }
      : target;
    const buffer = await download(message);
    if (buffer.length) return buffer;
  } catch (error) {
    if (canRefresh) {
      const failure = error as { status?: number; output?: { statusCode?: number } };
      const status = failure?.output?.statusCode ?? failure?.status;
      if (status !== 404 && status !== 410) throw error;
      const refreshed = await mediaSocket.updateMediaMessage(structuredClone(target));
      const buffer = await download(refreshed);
      if (buffer.length) return buffer;
      throw new Error('O WhatsApp retornou uma mídia vazia após atualizar o link.');
    }
  }

  // 2. Fallback: extrair o objeto de mídia diretamente e usar downloadContentFromMessage
  const unwrapped = unwrapMessage(messageInput?.message || messageInput);
  const mediaObj =
    unwrapped?.imageMessage ||
    unwrapped?.videoMessage ||
    unwrapped?.stickerMessage ||
    unwrapped?.audioMessage ||
    unwrapped?.documentMessage;

  if (mediaObj && (mediaObj.directPath || mediaObj.url) && mediaObj.mediaKey) {
    let mediaType = typeof preferredType === 'string' ? preferredType.replace('Message', '') : '';
    if (!mediaType || !['image', 'video', 'sticker', 'audio', 'document'].includes(mediaType)) {
      if (unwrapped?.imageMessage) mediaType = 'image';
      else if (unwrapped?.videoMessage) mediaType = 'video';
      else if (unwrapped?.stickerMessage) mediaType = 'sticker';
      else if (unwrapped?.audioMessage) mediaType = 'audio';
      else if (unwrapped?.documentMessage) mediaType = 'document';
      else mediaType = 'image';
    }

    const stream = await downloadContentFromMessage(
      mediaObj,
      mediaType as any,
      downloadOptions(),
    );
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const result = Buffer.concat(chunks);
    if (result && result.length > 0) {
      return result;
    }
  }

  throw new Error('Não foi possível extrair nem baixar a mídia.');
};
