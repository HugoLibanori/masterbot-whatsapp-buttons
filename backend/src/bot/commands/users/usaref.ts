import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { ReferralService } from '../../../services/ReferralService.js';

const command: Command = {
  name: 'usaref',
  description: 'Ativa um código de indicação de um amigo para ganhar +50 XP de boas-vindas.',
  category: 'users',
  aliases: ['usaref', 'usarconvite', 'ativarconvite'],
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
  ): Promise<CommandReturn> => {
    const { id_chat, sender, senderLid, pushName } = messageContent;
    const prefix = dataBot.prefix || '!';
    const userId = sender || senderLid || '';

    if (!id_chat || !userId) return { status: false };

    if (!dataBot.xp?.status) {
      await sock.replyText(
        id_chat,
        `❌ *${pushName || 'Usuário'}*, o sistema de XP está desativado no momento.`,
        message,
      );
      return { status: false };
    }

    if (!args || args.length === 0) {
      await sock.replyText(
        id_chat,
        `ℹ️ *Como usar o convite:*\nDigite *\`${prefix}usarconvite <código>\`* (exemplo: *\`${prefix}usarconvite REF-84K2\`*).\n\n💡 _Para ver o seu próprio código de indicação, digite: *\`${prefix}indicar\`*_`,
        message,
      );
      return { status: false };
    }

    const code = args[0].trim();
    const res = await ReferralService.useCode(sock.session_name, userId, code);

    if (!res.success) {
      if (res.reason === 'SELF_REFERRAL') {
        await sock.replyText(
          id_chat,
          `❌ *Ação inválida!*\nVocê não pode usar seu próprio código de indicação. Envie seu código para outros amigos usando *\`${prefix}indicar\`*!`,
          message,
        );
        return { status: false };
      }
      if (res.reason === 'ALREADY_REFERRED') {
        await sock.replyText(
          id_chat,
          `⚠️ *Você já ativou um convite anteriormente!*\nCada usuário só pode ser indicado uma única vez. Mas você pode indicar outros amigos usando *\`${prefix}indicar\`*!`,
          message,
        );
        return { status: false };
      }
      await sock.replyText(
        id_chat,
        `❌ *Código de convite inválido ou não encontrado!*\nVerifique se digitou o código corretamente (exemplo: *\`${prefix}usarconvite REF-84K2\`*).`,
        message,
      );
      return { status: false };
    }

    const inviterTag = res.referrerId ? `@${res.referrerId.split('@')[0]}` : res.referrerName || 'Seu amigo';
    const welcomeMsg =
      `🎉 *CÓDIGO DE CONVITE ATIVADO COM SUCESSO!* 🎁\n\n` +
      `🤝 Você foi indicado por: ${inviterTag}!\n\n` +
      `⚡ *Seu Bônus de Boas-Vindas:* *+${res.bonusInvited} XP*\n` +
      `👏 *Bônus do seu amigo:* *+${res.bonusInviter} XP*\n` +
      `💎 *Seu Saldo Atual:* *${res.newTotalXp} XP*\n\n` +
      `🚀 _Agora gere seu próprio código e convide mais amigos com *\`${prefix}indicar\`*!_`;

    if (res.referrerId) {
      await sock.sendTextWithMentions(id_chat, welcomeMsg, [res.referrerId]);
    } else {
      await sock.replyText(id_chat, welcomeMsg, message);
    }
    return { status: true };
  },
};

export default command;
