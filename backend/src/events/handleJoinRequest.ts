import {
  jidNormalizedUser,
  type InteractiveResponse,
  type RequestJoinAction,
  type RequestJoinMethod,
} from 'baileys';

import * as types from '../types/BaileysTypes/index.js';
import { ISocket } from 'types/MyTypes/index.js';

const joinRequestMessages: Record<string, types.MyWAMessageKey> = {};

export async function handleJoinRequest(
  sock: ISocket,
  event: {
    id: string;
    author: string;
    participant: string;
    action: RequestJoinAction;
    method: RequestJoinMethod;
  },
) {
  const { id: groupId, participant, action } = event;
  const key = `${sock.session_name}:${groupId}:${participant}`;

  const metadata = await sock.getGroupMetadata(groupId);

  const admins = metadata.participants
    .filter((member) => member.admin === 'admin' || member.admin === 'superadmin')
    .map((member) => member.id);

  const mentions = Array.from(new Set([participant, ...admins]));

  if (action === 'created') {
    const sentMsg = await sock.sendButtonsJoinRequets(groupId, {
      text: `👤 Usuário @${participant.replace(/@.+$/, '')} pediu para entrar no grupo.`,
      buttons: [
        {
          buttonId: `accept_${participant}`,
          buttonText: { displayText: 'Aceitar ✅' },
        },
        {
          buttonId: `reject_${participant}`,
          buttonText: { displayText: 'Recusar ❌' },
        },
      ],
      footer: 'Apenas administradores podem aceitar ou recusar.',
      mentions,
    });

    joinRequestMessages[key] = sentMsg.key;
  } else if (action === 'revoked' || action === 'rejected') {
    if (joinRequestMessages[key]) {
      await sock.deleteMessageJoinRequest(groupId, joinRequestMessages[key]);
      delete joinRequestMessages[key];
    }
  }
}

export async function handleResponseButtonsJoinRequest(
  sock: ISocket,
  msg: types.MyWAMessage,
  interaction: InteractiveResponse,
) {
  const groupId = msg.key.remoteJid;
  const match = /^(accept|reject)_(\d+@(?:lid|s\.whatsapp\.net))$/.exec(interaction.id || '');
  if (!match || !groupId?.endsWith('@g.us')) return;

  const [, choice, participant] = match;
  const key = `${sock.session_name}:${groupId}:${participant}`;
  const pending = joinRequestMessages[key];
  if (!pending?.id || interaction.quotedId !== pending.id) return;

  const metadata = await sock.getGroupMetadata(groupId);
  const senders = [msg.key.participant, msg.key.participantAlt]
    .filter((jid): jid is string => !!jid)
    .map((jid) => jidNormalizedUser(jid));
  const matches = (jid?: string) => !!jid && senders.includes(jidNormalizedUser(jid));
  const isAdmin =
    matches(metadata.owner) ||
    matches(metadata.ownerPn) ||
    metadata.participants.some(
      (member) =>
        (member.admin === 'admin' || member.admin === 'superadmin') &&
        [member.id, member.lid, member.phoneNumber].some(matches),
    );
  if (!isAdmin) {
    await sock.sendText(groupId, '[❗] Apenas administradores podem aceitar ou recusar.');
    return;
  }

  // A solicitação pode ter sido cancelada ou respondida durante a consulta.
  if (joinRequestMessages[key] !== pending) return;
  delete joinRequestMessages[key];
  const approve = choice === 'accept';
  try {
    const [result] = approve
      ? await sock.acceptGroupRequestParticipantsUpdate(groupId, [participant], 'approve')
      : await sock.rejectGroupRequestParticipantsUpdate(groupId, [participant], 'reject');
    if (result?.status !== '200') throw new Error('O WhatsApp não confirmou a alteração.');
  } catch (error) {
    joinRequestMessages[key] ??= pending;
    throw error;
  }
  const status = approve ? 'aprovado' : 'rejeitado';
  await sock.sendTextWithMentions(groupId, `Pedido de @${participant.split('@')[0]} ${status}.`, [
    participant,
  ]);
  await sock.deleteMessageJoinRequest(groupId, pending);
}
