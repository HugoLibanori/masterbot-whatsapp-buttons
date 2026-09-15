import * as types from '../../types/BaileysTypes/index.js';
import { schedule } from './rateLimiter.js';
import { unwrapMessage } from '../../utils/mediaHelper.js';
import { jidNormalizedUser } from '@innovatorssoft/baileys';

export async function deleteMessage(
  sock: types.MyWASocket,
  chatId: string,
  message: any,
  quotedMsg = false,
) {
  let messageDeleted: types.MyWAMessageKey | undefined;

  if (quotedMsg) {
    const rawMsg = message?.message || message;
    const unwrapped = unwrapMessage(rawMsg) || rawMsg;

    // Procura contextInfo em qualquer tipo de mensagem ou aninhamento
    const contextInfo =
      unwrapped?.extendedTextMessage?.contextInfo ||
      unwrapped?.imageMessage?.contextInfo ||
      unwrapped?.videoMessage?.contextInfo ||
      unwrapped?.documentMessage?.contextInfo ||
      unwrapped?.stickerMessage?.contextInfo ||
      unwrapped?.audioMessage?.contextInfo ||
      unwrapped?.contactMessage?.contextInfo ||
      unwrapped?.locationMessage?.contextInfo ||
      (Object.values(unwrapped || {}).find(
        (v: any) => v && typeof v === 'object' && v.contextInfo,
      ) as any)?.contextInfo;

    const stanzaId = contextInfo?.stanzaId;
    const participantRaw = contextInfo?.participant;

    if (!stanzaId) {
      console.warn('[deleteMessage] StanzaId não encontrado na mensagem citada.');
      return;
    }

    const participant = participantRaw ? jidNormalizedUser(participantRaw) : undefined;

    // Identifica se a mensagem citada foi enviada pelo bot
    const botRawCandidates = [
      sock.user?.id,
      sock.user?.lid,
      (sock as any).authState?.creds?.me?.id,
      (sock as any).authState?.creds?.me?.lid,
    ].filter(Boolean) as string[];

    const botJids = botRawCandidates.map((s) => jidNormalizedUser(s));
    const botDigits = botRawCandidates.map((s) => s.replace(/\D+/g, '')).filter(Boolean);

    let isFromMe = false;
    if (!participant) {
      isFromMe = true;
    } else {
      const partDigit = participant.replace(/\D+/g, '');
      isFromMe =
        botJids.includes(participant) ||
        (Boolean(partDigit) && botDigits.includes(partDigit)) ||
        botJids.some((b) => b.split('@')[0] === participant.split('@')[0]);
    }

    const remoteJid = chatId || message?.key?.remoteJid;

    if (isFromMe) {
      messageDeleted = {
        remoteJid,
        fromMe: true,
        id: stanzaId,
      };
    } else {
      messageDeleted = {
        remoteJid,
        fromMe: false,
        id: stanzaId,
        participant: participantRaw || participant,
      };
    }
  } else {
    if (message?.id && ('fromMe' in message || 'remoteJid' in message)) {
      messageDeleted = message;
    } else if (message?.key) {
      messageDeleted = message.key;
    } else {
      messageDeleted = message;
    }
  }

  if (!messageDeleted || !messageDeleted.id) {
    console.warn('[deleteMessage] Chave da mensagem para apagar é inválida:', messageDeleted);
    return;
  }

  // Deletar mensagem é ação de moderação urgente: tenta envio direto e imediato no socket
  try {
    return await sock.sendMessage(chatId, { delete: messageDeleted });
  } catch (err) {
    return await schedule(() => sock.sendMessage(chatId, { delete: messageDeleted }));
  }
}
