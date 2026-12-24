import * as types from '../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../interfaces/index.js';
import { ISocket } from 'types/MyTypes/MySocket.js';
import { commandInfo } from './messagesObj.js';
import * as userController from '../controllers/UserController.js';
import * as grupoController from '../controllers/GrupoController.js';

export const checkPermission = async (
  sock: ISocket,
  message: types.MyWAMessage,
  cmd: Command,
  messageContent: MessageContent,
  dataBot: Partial<Bot>,
) => {
  const text = commandInfo();
  const { grupo, isGroup, isOwnerBot, sender, senderLid, id_chat } = messageContent;
  // isOwnerBot é calculado a partir do cadastro do dono, tanto por telefone quanto por LID.
  if (cmd.onlyMaster && !isOwnerBot) {
    if (id_chat) await sock.sendText(id_chat, '🚫 Este comando é exclusivo do *DONO DO SISTEMA*.');
    return false;
  }

  const { isAdmin, isBotAdmin } = grupo || {};

  if (cmd.owner && !isOwnerBot) {
    if (id_chat) await sock.sendText(id_chat, text.outros.permissao.apenas_dono_bot);
    return false;
  }

  if (isGroup) {
    if (cmd.admin && !isAdmin && !isOwnerBot) {
      if (id_chat) await sock.sendText(id_chat, text.outros.permissao.apenas_admin);
      return false;
    }
    if (cmd.isBotAdmin && !isBotAdmin) {
      if (id_chat) await sock.sendText(id_chat, text.outros.permissao.bot_admin);
      return false;
    }
  } else if (!isGroup) {
    if (cmd.group || cmd.admin) {
      if (id_chat) await sock.sendText(id_chat, text.outros.permissao.grupo);
      return false;
    }
  }

  if (cmd.minType && !isOwnerBot) {
    const dataUser = await userController.getUser(sender || senderLid);
    const tipo = dataUser?.tipo ?? 'comum';
    const ordem: Record<string, number> = {
      comum: 1,
      premium: 2,
      vip: 3,
      donosession: 4,
      dono: 999,
    };
    const tipoMinimo = ordem[cmd.minType];
    let isGroupPlanActive = false;
    if (isGroup && grupo?.id_group) {
      isGroupPlanActive = await grupoController.checkGroupPlanExpiration(grupo.id_group);
    }

    const tipoEfetivo = isGroupPlanActive ? 'vip' : tipo;
    const tipoUsuarioEfetivo = ordem[tipoEfetivo] ?? 1;

    if (tipoUsuarioEfetivo < tipoMinimo) {
      if (id_chat) {
        const prefix = dataBot.prefix || '!';
        const badgeExigido = cmd.minType === 'vip' ? '👑 VIP' : '⭐ PREMIUM';
        const badgeAtual =
          tipo === 'vip' ? '👑 VIP' : tipo === 'premium' ? '⭐ PREMIUM' : '🥉 COMUM';

        const msgBloqueio =
          `🔒 *COMANDO EXCLUSIVO!* 🔒\n\n` +
          `O comando *\`${prefix}${cmd.name}\`* exige nível *${badgeExigido}*!\n` +
          `Seu nível atual: *${badgeAtual}*\n\n` +
          `💎 *Como liberar agora:*\n` +
          `• Digite *\`${prefix}loja\`* para trocar seu XP por VIP ou Premium!\n` +
          `• Digite *\`${prefix}vantagens\`* ou fale com o dono para assinar o plano!`;

        await sock.replyText(id_chat, msgBloqueio, message);
      }
      return false;
    }
  }

  return true;
};
