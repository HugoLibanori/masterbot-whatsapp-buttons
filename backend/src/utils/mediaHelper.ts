import https from 'https';
import { Agent } from 'undici';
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

const mediaIPv4Dispatcher = new Agent({ connect: { family: 4 } });
const mediaNetworkCodes = new Set([
  'EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH',
  'ENETUNREACH', 'EPIPE', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
  'TimeoutError',
]);

function mediaNetworkCode(error: unknown, depth = 0): string | undefined {
  if (!error || typeof error !== 'object' || depth >= 4) return;
  const { code, name, cause, errors } = error as {
    code?: string; name?: string; cause?: unknown; errors?: unknown[];
  };
  if (code && mediaNetworkCodes.has(code)) return code;
  if (name === 'TimeoutError') return name;
  return mediaNetworkCode(cause, depth + 1) ??
    (Array.isArray(errors) ? errors.slice(0, 4).map((item) => mediaNetworkCode(item, depth + 1)).find(Boolean) : undefined);
}

async function withMediaConnection<T>(
  download: (options: { options: RequestInit }) => Promise<T>,
): Promise<T> {
  try {
    return await download({ options: { signal: AbortSignal.timeout(30000) } });
  } catch (error) {
    if (!mediaNetworkCode(error)) throw error;
    const options = { signal: AbortSignal.timeout(30000), dispatcher: mediaIPv4Dispatcher };
    return download({ options });
  }
}

class MediaRefreshError extends Error {
  constructor(readonly initialStatus: number | undefined, readonly cause: unknown) {
    super('Falha na renovação do link de mídia');
  }
}

export function mediaDownloadFailure(error: unknown): { status?: number; reason: string } {
  if (error instanceof MediaRefreshError) {
    const failure = mediaDownloadFailure(error.cause);
    return {
      status: failure.status,
      reason: `renovação após HTTP ${error.initialStatus ?? 'desconhecido'}: ${failure.reason}`,
    };
  }
  const failure = error as { message?: string; status?: number; output?: { statusCode?: number } } | null;
  const status = failure?.output?.statusCode ?? failure?.status;
  const message = failure?.message;
  const networkCode = mediaNetworkCode(error);
  const reason = message?.startsWith('Failed to fetch stream from ') ? 'resposta do servidor de mídia'
    : message === 'Invalid media directPath' || message === 'Invalid media URL' ? 'caminho de mídia inválido'
    : message === 'No valid media URL or directPath present in message' ? 'citação sem link de mídia'
    : message === 'Media URL is not on a WhatsApp media host' || message === 'Media redirect is not allowed'
      ? 'endereço de mídia rejeitado pela Baileys'
    : message === 'Cannot derive from empty media key' ? 'citação sem chave de mídia'
    : message === 'Media MAC mismatch' || message === 'Media file is truncated or malformed'
      || message === 'Media file is empty' ? 'arquivo de mídia inválido'
    : networkCode ? `falha de rede (${networkCode})`
    : message === 'fetch failed' ? 'falha de conexão sem código de rede'
    : message === 'Timed Out' ? 'tempo limite da Baileys'
    : 'falha ao obter a mídia';
  return { status, reason };
}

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

  const target: WAMessage = messageInput.message
    ? messageInput
    : { key: {}, message: messageInput };
  const canRefresh = mediaSocket && target.key?.id && target.key.remoteJid;
  const download = (message: WAMessage) => {
    // Restore protobuf defaults for media that supplies a directPath without a url.
    const normalized = message.message
      ? { ...message, message: proto.Message.fromObject(message.message) }
      : message;
    return withMediaConnection((options) => downloadMediaMessage(normalized, 'buffer', options));
  };

  try {
    const buffer = await download(target);
    if (buffer.length) return buffer;
  } catch (error) {
    if (canRefresh) {
      const { status, reason } = mediaDownloadFailure(error);
      const shouldRefresh = status === 404 || status === 410 ||
        (status === 400 && (reason === 'resposta do servidor de mídia' ||
          reason === 'caminho de mídia inválido' || reason === 'citação sem link de mídia'));
      if (!shouldRefresh) throw error;
      let refreshed: WAMessage;
      try {
        refreshed = await mediaSocket.updateMediaMessage(structuredClone(target));
      } catch (refreshError) {
        throw new MediaRefreshError(status, refreshError);
      }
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

    const result = await withMediaConnection(async (options) => {
      const stream = await downloadContentFromMessage(mediaObj, mediaType as any, options);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    });
    if (result && result.length > 0) {
      return result;
    }
  }

  throw new Error('Não foi possível extrair nem baixar a mídia.');
};
