import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { XPService } from '../../../services/XPService.js';
import * as userController from '../../controllers/UserController.js';

const command: Command = {
  name: 'perfil',
  description: 'Exibe seu perfil de jogador, patente, status do plano e saldo de XP.',
  category: 'users',
  aliases: ['perfil', 'meuperfil', 'meuxp', 'xp', 'statususer', 'minhaconta'],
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

    await XPService.init(sock.session_name);

    const user = await userController.getUser(userId);
    const tipo = (user?.tipo || 'comum').toLowerCase();
    const totalXp = await XPService.getTotalXP(sock.session_name, userId);
    const last30 = await XPService.getLast30DaysXP(sock.session_name, userId);
    const dailyStatus = await XPService.getDailyStatus(userId);

    // Formatação de patente
    let patenteFormatada = '🥉 Comum';
    let limiteDescricao = 'Limite padrão de comandos diários';
    if (tipo === 'dono') {
      patenteFormatada = '👑 DONO DO BOT';
      limiteDescricao = 'Acesso supremo e ilimitado';
    } else if (tipo === 'vip') {
      patenteFormatada = '👑 VIP';
      limiteDescricao = 'Acesso 100% ILIMITADO a todos os comandos';
    } else if (tipo === 'premium') {
      patenteFormatada = '⭐ PREMIUM';
      limiteDescricao = 'Limite ampliado de comandos diários';
    }

    // Formatação do plano
    let planoDescricao = 'Plano Padrão';
    if (user?.plano_ativo) {
      if (user.expira_em) {
        planoDescricao = `Ativo até ${new Date(user.expira_em).toLocaleDateString('pt-BR')}`;
      } else {
        planoDescricao = 'Vitalício / Permanente';
      }
    }

    // Formatação do status diário
    let diarioTexto = `✅ *Disponível agora!* Digite *\`${prefix}diario\`*`;
    if (!dailyStatus.canClaim) {
      const h = Math.floor(dailyStatus.timeLeftMs / (1000 * 60 * 60));
      const m = Math.floor((dailyStatus.timeLeftMs % (1000 * 60 * 60)) / (1000 * 60));
      diarioTexto = `⏳ Disponível em *${h}h ${m}m*`;
    }

    const cardPerfil =
      `╭══════════════════════╮\n` +
      `│    👤 *PERFIL DO USUÁRIO*    │\n` +
      `╰══════════════════════╯\n\n` +
      `🧑‍💻 *Nome:* *${pushName || 'Você'}*\n` +
      `🎖️ *Patente:* *${patenteFormatada}*\n` +
      `📜 *Vantagem:* _${limiteDescricao}_\n` +
      `⏳ *Validade:* _${planoDescricao}_\n\n` +
      `───────────────────────\n` +
      `💎 *Saldo Total de XP:* *${totalXp.toLocaleString('pt-BR')} XP*\n` +
      `📈 *XP (Últimos 30 dias):* *${last30.toLocaleString('pt-BR')} XP*\n` +
      `🎁 *Recompensa Diária:* ${diarioTexto}\n` +
      `───────────────────────\n` +
      `📊 *Comandos hoje:* *${user?.comandos_dia || 0}*\n` +
      `🧾 *Total de comandos:* *${user?.comandos_total || 0}*\n\n` +
      `🛍️ _Deseja subir de patente? Digite *\`${prefix}loja\`* para trocar seu XP por VIP!_`;

    await sock.replyText(id_chat, cardPerfil, message);
    return { status: true };
  },
};

export default command;
