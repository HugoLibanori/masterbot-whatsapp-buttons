import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { ReferralService } from '../../../services/ReferralService.js';

const command: Command = {
  name: 'indicar',
  description: 'Gera seu código de convite para indicar amigos e ganhar XP.',
  category: 'users',
  aliases: ['indicar', 'convite', 'meuref', 'ref'],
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

    // Se o usuário passou um código (ex: !convite REF-84K2), processa o uso do código!
    const firstArg = args && args.length > 0 ? args[0].trim() : '';
    if (firstArg && (firstArg.toUpperCase().startsWith('REF') || firstArg.length === 4 || firstArg.includes('-'))) {
      const res = await ReferralService.useCode(sock.session_name, userId, firstArg);

      if (!res.success) {
        if (res.reason === 'SELF_REFERRAL') {
          await sock.replyText(
            id_chat,
            `❌ *Ação inválida!*\nVocê não pode usar seu próprio código de indicação. Envie seu código para amigos!`,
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
          `❌ *Código de convite não encontrado!*\nVerifique se digitou corretamente (exemplo: *\`${prefix}convite REF-84K2\`*).`,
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
        `🚀 _Agora compartilhe o seu próprio código com outros amigos digitando *\`${prefix}indicar\`*!_`;

      if (res.referrerId) {
        await sock.sendTextWithMentions(id_chat, welcomeMsg, [res.referrerId]);
      } else {
        await sock.replyText(id_chat, welcomeMsg, message);
      }
      return { status: true };
    }

    // Caso padrão: Exibir o código de convite do usuário
    const stats = await ReferralService.getOrCreateCode(sock.session_name, userId);

    const shareMsg =
      `╭══════════════════════╮\n` +
      `│    🤝 *SISTEMA DE INDICAÇÃO*    │\n` +
      `╰══════════════════════╯\n\n` +
      `Convide seus amigos para usar o bot e ambos ganham XP!\n\n` +
      `👤 *Seu Código de Convite:* \`${stats.code}\`\n\n` +
      `🎁 *Como funciona a premiação:*\n` +
      `• Seu amigo ganha: *+50 XP* de boas-vindas\n` +
      `• Você ganha: *+150 XP* a cada amigo que ativar\n\n` +
      `📊 *Suas Estatísticas:*\n` +
      `• Amigos indicados: *${stats.totalInvited}*\n` +
      `• Total de XP faturado: *${stats.totalXpEarned.toLocaleString('pt-BR')} XP*\n\n` +
      `───────────────────────\n` +
      `📲 *Mensagem pronta para enviar ao seu amigo:*\n\n` +
      `_Oi! Comece a usar este bot incrível no WhatsApp. Digite *\`${prefix}convite ${stats.code}\`* para ganhar +50 XP de presente na hora!_`;

    await sock.replyText(id_chat, shareMsg, message);
    return { status: true };
  },
};

export default command;
