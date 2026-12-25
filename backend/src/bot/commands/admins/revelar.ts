import { randomBytes } from 'node:crypto';
import * as types from '../../../types/BaileysTypes/index.js';

import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { commandErrorMsg, downloadMediaSafe, unwrapMessage } from '../../../utils/utils.js';
import { hasDownloadableMediaKey, mediaDownloadFailure } from '../../../utils/mediaHelper.js';
import { BotData } from '../../../configs/configBot/BotData.js';
import { typeMessages } from '../../messages/contentMessage.js';

export interface PendingReveal {
  id: string;
  session: string;
  id_chat: string;
  promptId: string;
  requesterJids: string[];
  bufferMedia: Buffer;
  caption: string;
  mediaType: string;
  mimetype: string;
  createdAt: number;
}

const timeoutMs = 2 * 60 * 1000;
export const pendingReveals = new Map<string, PendingReveal>();

// Nunca derive um telefone dos dígitos de um LID.
function senderJids(content: MessageContent) {
  return [content.sender, content.senderLid].filter(
    (jid) => !!jid && /^\d+@(?:s\.whatsapp\.net|lid)$/.test(jid),
  );
}

async function deliverReveal(
  sock: ISocket,
  pending: PendingReveal,
  destination: 'pv' | 'grupo',
  originMessage: types.MyWAMessage,
): Promise<boolean> {
  // Consome a escolha antes do primeiro await, inclusive se chegarem dois cliques.
  if (!pendingReveals.delete(pending.id)) return false;

  const isPv = destination === 'pv';
  const targetChat = isPv ? pending.requesterJids[0] : pending.id_chat;
  const { mediaType, bufferMedia, caption, mimetype } = pending;
  try {
    const sent = await sock.replyFileBuffer(
      mediaType,
      targetChat,
      bufferMedia,
      mediaType === typeMessages.AUDIO ? '' : caption,
      isPv ? undefined : originMessage,
      mimetype,
    );
    if (!sent?.key?.id) throw new Error('Envio sem identificação');
  } catch {
    // Uma falha pode ocorrer após a entrega. Não repetir nem trocar de destino.
    const notice = isPv
      ? 'Não consegui confirmar o envio privado. A mídia não foi encaminhada ao grupo.'
      : 'Não consegui confirmar o envio da mídia no grupo.';
    await sock.sendText(pending.id_chat, notice);
    return false;
  }

  // Erros de confirmação não devem provocar um segundo envio da mídia.
  await sock.sendReact(originMessage.key, '✅', pending.id_chat).catch(() => {});
  return true;
}

function findPrompt(session: string, chat: string, promptId?: string) {
  if (!promptId) return;
  for (const item of pendingReveals.values()) {
    if (item.session === session && item.id_chat === chat && item.promptId === promptId) return item;
  }
}

async function chooseDestination(
  sock: ISocket,
  content: MessageContent,
  msg: types.MyWAMessage,
  destination: 'pv' | 'grupo',
  requestId?: string,
  promptId?: string,
): Promise<boolean> {
  const { id_chat } = content;
  const pending = requestId
    ? pendingReveals.get(requestId)
    : findPrompt(sock.session_name, id_chat, promptId);

  if (
    !pending ||
    pending.session !== sock.session_name ||
    pending.id_chat !== id_chat ||
    (promptId && pending.promptId !== promptId) ||
    Date.now() - pending.createdAt >= timeoutMs
  ) {
    await sock.sendText(
      id_chat,
      'Solicitação inválida ou expirada. Use os botões da solicitação atual.',
    );
    return false;
  }
  if (!senderJids(content).some((jid) => pending.requesterJids.includes(jid))) {
    await sock.sendText(id_chat, 'Somente quem solicitou a mídia pode escolher o destino.');
    return false;
  }
  return deliverReveal(sock, pending, destination, msg);
}

export const handlePendingReveal = async (
  sock: ISocket,
  messageContent: MessageContent,
  msg: types.MyWAMessage,
): Promise<boolean> => {
  const { id_chat, interaction } = messageContent;
  if (!id_chat?.endsWith('@g.us') || !pendingReveals.size) return true;

  if (interaction) {
    if (messageContent.command !== `${BotData.get()?.prefix}revelar`) return true;
    const match = messageContent.textReceived.match(/^(pv|grupo)\s+(\w+)$/i);
    if (!match) return true;
    await chooseDestination(
      sock,
      messageContent,
      msg,
      match[1].toLowerCase() === 'pv' ? 'pv' : 'grupo',
      match[2],
      interaction.quotedId,
    );
    return false;
  }

  // Uma resposta solta, como "2" durante um jogo, não autoriza publicação.
  const reply = messageContent.message?.extendedTextMessage;
  const promptId = reply?.contextInfo?.stanzaId;
  if (!promptId) return true;
  const text = reply?.text?.trim().toLowerCase() || '';
  const isPv = ['1', 'pv', 'privado', 'particular'].includes(text);
  if (!isPv && text !== '2' && text !== 'grupo') return true;
  const pending = findPrompt(sock.session_name, id_chat, promptId);
  if (!pending) return true;
  await chooseDestination(sock, messageContent, msg, isPv ? 'pv' : 'grupo', pending.id, promptId);
  return false;
};

const command: Command = {
  name: 'revelar',
  description: 'Revela mensagem de visualização única.',
  category: 'admins',
  aliases: ['revelar'],
  group: true,
  admin: true,
  owner: false,
  isBotAdmin: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[] = [],
    dataBot?: Partial<Bot>,
  ): Promise<CommandReturn> => {
    const { id_chat, quotedMsg, contentQuotedMsg, command, isGroup } = messageContent;

    if (!isGroup || !id_chat?.endsWith('@g.us')) return { status: false };

    const action = args[0]?.toLowerCase().trim();
    if (['pv', 'particular', 'privado', 'grupo'].includes(action)) {
      const promptId =
        messageContent.interaction?.quotedId ||
        messageContent.message?.extendedTextMessage?.contextInfo?.stanzaId;
      const status = await chooseDestination(
        sock,
        messageContent,
        message,
        action === 'grupo' ? 'grupo' : 'pv',
        args[1],
        promptId ?? undefined,
      );
      return { status };
    }

    if (!quotedMsg || !contentQuotedMsg) {
      return await sock.replyText(id_chat, commandErrorMsg(command), message);
    }
    if (!contentQuotedMsg.message_vunica) {
      return await sock.replyText(
        id_chat,
        'A mensagem citada não foi identificada como visualização única.',
        message,
      );
    }

    const requesterJids = senderJids(messageContent);
    if (!requesterJids.length) {
      return await sock.replyText(id_chat, 'Não consegui identificar o solicitante.', message);
    }

    const typeQuoted = contentQuotedMsg.type || messageContent.typeQuetedMessage;
    let isImage = typeQuoted === typeMessages.IMAGE || typeQuoted === 'imageMessage';
    let isVideo = typeQuoted === typeMessages.VIDEO || typeQuoted === 'videoMessage';
    let isAudio = typeQuoted === typeMessages.AUDIO || typeQuoted === 'audioMessage';

    if (!isImage && !isVideo && !isAudio) {
      const inner = unwrapMessage(
        contentQuotedMsg.message?.message || contentQuotedMsg.contentVunica,
      );
      if (inner?.imageMessage) {
        isImage = true;
      } else if (inner?.videoMessage) {
        isVideo = true;
      } else if (inner?.audioMessage) {
        isAudio = true;
      }
    }

    if (!isImage && !isVideo && !isAudio) {
      return await sock.replyText(
        id_chat,
        '[❗] - Responda a uma mensagem de visualização única (foto, vídeo ou áudio) para revelar.',
        message,
      );
    }

    const quotedMedia = contentQuotedMsg.message?.message ?? contentQuotedMsg.contentVunica;
    if (!hasDownloadableMediaKey(quotedMedia)) {
      const cacheReason = {
        matched: 'mensagem original selecionada',
        missing: 'mensagem original ausente do cache',
        'missing-key': 'mensagem original recebida sem chave de mídia',
        unmatched: 'mensagem original não corresponde à citação',
      }[contentQuotedMsg.mediaCache ?? 'missing'];
      console.warn('[revelar] Mídia indisponível:', cacheReason);
      return await sock.replyText(
        id_chat,
        '❌ A mensagem disponível para o bot veio sem a chave necessária para baixar a mídia.',
        message,
      );
    }

    await sock.sendReact(message.key, '🕒', id_chat);

    let bufferMedia: Buffer;
    try {
      bufferMedia = await downloadMediaSafe(
        contentQuotedMsg.message || contentQuotedMsg.contentVunica,
        isVideo ? 'video' : isAudio ? 'audio' : 'image',
        await sock.getInstance(),
      );
    } catch (error) {
      const { status, reason } = mediaDownloadFailure(error);
      console.error('[revelar] Falha no download:', status ?? 'sem código HTTP', reason);
      await sock.sendReact(message.key, '❌', id_chat);

      return await sock.replyText(
        id_chat,
        '❌ Não foi possível baixar nem revelar a mídia de visualização única. Ela pode já ter sido apagada ou expirada pelo WhatsApp.',
        message,
      );
    }

    const caption = contentQuotedMsg.caption
      ? `🔓 *Mídia revelada:*\n${contentQuotedMsg.caption}`
      : '🔓 *Mídia de visualização única revelada!*';

    const mediaType = isVideo
      ? typeMessages.VIDEO
      : isAudio
        ? typeMessages.AUDIO
        : typeMessages.IMAGE;
    const mimetype =
      contentQuotedMsg.mimetype ||
      (isVideo ? 'video/mp4' : isAudio ? 'audio/ogg; codecs=opus' : 'image/jpeg');

    const requestId = randomBytes(12).toString('hex');
    const prefix = dataBot?.prefix?.trim() || '!';
    const tagUser = `@${requesterJids[0].split('@')[0]}`;
    const textPrompt =
      `👁️ *REVELAR MENSAGEM*\n\n` +
      `Olá ${tagUser}, onde você gostaria de receber a mídia revelada?\n\n` +
      `1️⃣ *No Privado (PV)* — Enviarei direto no seu particular\n` +
      `2️⃣ *No Grupo* — Enviarei aqui no grupo para todos\n\n` +
      `_Em até 2 minutos, use os botões ou responda diretamente a esta mensagem com *1* (privado) ou *2* (grupo)._`;

    const buttons = [
      {
        buttonId: `${prefix}revelar pv ${requestId}`,
        buttonText: { displayText: '🔒 No Privado (PV)' },
      },
      {
        buttonId: `${prefix}revelar grupo ${requestId}`,
        buttonText: { displayText: '👥 No Grupo' },
      },
    ];

    const prompt = await sock.sendButtons(id_chat, {
      text: textPrompt,
      footer: 'Master Bot • Escolha onde revelar',
      buttons,
      mentions: [requesterJids[0]],
    });
    const promptId = prompt?.key?.id;
    if (!promptId) return { status: false };

    pendingReveals.set(requestId, {
      id: requestId,
      session: sock.session_name,
      id_chat,
      promptId,
      requesterJids,
      bufferMedia,
      caption,
      mediaType,
      mimetype,
      createdAt: Date.now(),
    });
    setTimeout(() => pendingReveals.delete(requestId), timeoutMs).unref();
    return { status: true };
  },
};

export default command;
