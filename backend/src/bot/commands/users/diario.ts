import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { XPService } from '../../../services/XPService.js';

const command: Command = {
  name: 'diario',
  description: 'Resgate sua recompensa diária de XP gratuita a cada 24 horas.',
  category: 'users',
  aliases: ['diario', 'daily', 'recompensadiaria'],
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

    await XPService.init(sock.session_name);

    // Sorteia entre 75 e 100 XP diário
    const dailyAmount = Math.floor(Math.random() * 26) + 75;

    const result = await XPService.claimDaily(sock.session_name, userId, dailyAmount);

    if (!result.success) {
      const timeLeftMs = result.timeLeftMs || 0;
      const hours = Math.floor(timeLeftMs / (1000 * 60 * 60));
      const minutes = Math.floor((timeLeftMs % (1000 * 60 * 60)) / (1000 * 60));

      const waitMsg =
        `⏳ *RECOMPENSA DIÁRIA JÁ COLETADA!* ⏳\n\n` +
        `Olá, *${pushName || 'Você'}*! Você já garantiu sua dose de XP diária nas últimas 24 horas.\n\n` +
        `⏰ *Próximo resgate liberado em:* *${hours}h ${minutes}m*\n` +
        `💎 *Seu Saldo Atual:* *${result.totalXp} XP*\n\n` +
        `💡 *Quer ganhar mais XP agora?*\n` +
        `• *\`${prefix}quiz\`* - Responda perguntas e ganhe XP\n` +
        `• *\`${prefix}forca\`* - Jogue forca com dicas (+50 XP)\n` +
        `• *\`${prefix}anagrama\`* - Desembaralhe palavras (+50 XP)\n\n` +
        `🛍️ _Quer trocar seu XP por VIP? Digite: *\`${prefix}loja\`*_`;

      await sock.replyText(id_chat, waitMsg, message);
      return { status: false };
    }

    const successMsg =
      `🎁 *RECOMPENSA DIÁRIA RESGATADA!* 🎁\n\n` +
      `Show de bola, *${pushName || 'Você'}*! Você garantiu sua recompensa de hoje!\n\n` +
      `⚡ *XP Recebido:* *+${result.amount} XP*\n` +
      `💎 *Seu Saldo Total:* *${result.totalXp} XP*\n\n` +
      `🛍️ _Dica: Digite *\`${prefix}loja\`* para ver as patentes disponíveis e trocar seu XP por Premium ou VIP!_\n` +
      `⏰ _Volte amanhã para resgatar sua próxima recompensa diária!_`;

    await sock.replyText(id_chat, successMsg, message);
    return { status: true };
  },
};

export default command;
