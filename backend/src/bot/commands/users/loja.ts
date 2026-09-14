import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { XPService } from '../../../services/XPService.js';
import * as userController from '../../controllers/UserController.js';

interface ShopItem {
  id: number;
  tipo: 'premium' | 'vip';
  dias: number;
  nome: string;
  custoXP: number;
  descricao: string;
}

const shopItems: Record<number, ShopItem> = {
  1: {
    id: 1,
    tipo: 'premium',
    dias: 15,
    nome: '⭐ Premium (15 Dias)',
    custoXP: 3000,
    descricao: 'Limite ampliado de comandos diários por 15 dias.',
  },
  2: {
    id: 2,
    tipo: 'premium',
    dias: 30,
    nome: '⭐ Premium (30 Dias)',
    custoXP: 5000,
    descricao: 'Limite ampliado de comandos diários por 30 dias.',
  },
  3: {
    id: 3,
    tipo: 'vip',
    dias: 15,
    nome: '👑 VIP (15 Dias)',
    custoXP: 8000,
    descricao: 'Acesso 100% livre e ILIMITADO a todos os comandos por 15 dias.',
  },
  4: {
    id: 4,
    tipo: 'vip',
    dias: 30,
    nome: '👑 VIP (30 Dias)',
    custoXP: 14000,
    descricao: 'Acesso 100% livre e ILIMITADO a todos os comandos por 30 dias.',
  },
  5: {
    id: 5,
    tipo: 'vip',
    dias: 0,
    nome: '👑 VIP Permanente',
    custoXP: 30000,
    descricao: 'Acesso VIP VITALÍCIO! Nunca expira, sem nenhum limite diário.',
  },
};

const command: Command = {
  name: 'loja',
  description: 'Troque seu XP acumulado por patentes Premium e VIP no bot.',
  category: 'users',
  aliases: ['loja', 'shop', 'patentes', 'comprarvip', 'lojaxp'],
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

    const user = await userController.getUser(userId);
    const currentTipo = (user?.tipo || 'comum').toLowerCase();
    const totalXp = await XPService.getTotalXP(sock.session_name, userId);

    const firstArg = args && args.length > 0 ? args[0].trim().toLowerCase() : '';

    // Mapeamento de atalhos textuais
    let chosenId: number | null = null;
    if (['1', 'premium15'].includes(firstArg)) chosenId = 1;
    else if (['2', 'premium', 'premium30'].includes(firstArg)) chosenId = 2;
    else if (['3', 'vip15'].includes(firstArg)) chosenId = 3;
    else if (['4', 'vip', 'vip30'].includes(firstArg)) chosenId = 4;
    else if (['5', 'vippermanente', 'permanente', 'vitalicio'].includes(firstArg)) chosenId = 5;

    // Se nenhum item válido foi escolhido, mostra o catálogo da loja
    if (!chosenId || !shopItems[chosenId]) {
      let tipoFormatado = '🥉 Comum';
      if (currentTipo === 'dono') tipoFormatado = '👑 Dono do Bot';
      else if (currentTipo === 'vip') tipoFormatado = '👑 VIP (Ilimitado)';
      else if (currentTipo === 'premium') tipoFormatado = '⭐ Premium';

      let statusPlano = 'Padrão';
      if (user?.plano_ativo) {
        if (user.expira_em) {
          statusPlano = `Expira em ${new Date(user.expira_em).toLocaleDateString('pt-BR')}`;
        } else {
          statusPlano = 'Permanente / Vitalício';
        }
      }

      const menuLoja =
        `╭══════════════════════╮\n` +
        `│   🛒 *LOJA DE PATENTES COM XP*   │\n` +
        `╰══════════════════════╯\n\n` +
        `Troque o XP que você ganhou conversando e jogando por benefícios e patentes reais!\n\n` +
        `👤 *Jogador:* *${pushName || 'Você'}*\n` +
        `🏷️ *Patente Atual:* *${tipoFormatado}*\n` +
        `⏳ *Status:* _${statusPlano}_\n` +
        `💎 *Seu Saldo de XP:* *${totalXp.toLocaleString('pt-BR')} XP*\n\n` +
        `───────────────────────\n` +
        `⭐ *PATENTE PREMIUM* (Comandos ampliados)\n` +
        `1️⃣ *\`${prefix}loja 1\`* - Premium 15 Dias: *3.000 XP*\n` +
        `2️⃣ *\`${prefix}loja 2\`* - Premium 30 Dias: *5.000 XP*\n\n` +
        `👑 *PATENTE VIP* (100% LIVRE & ILIMITADO!)\n` +
        `3️⃣ *\`${prefix}loja 3\`* - VIP 15 Dias: *8.000 XP*\n` +
        `4️⃣ *\`${prefix}loja 4\`* - VIP 30 Dias: *14.000 XP*\n` +
        `5️⃣ *\`${prefix}loja 5\`* - VIP Permanente: *30.000 XP*\n` +
        `───────────────────────\n\n` +
        `👉 *Como resgatar:* Digite *\`${prefix}loja <número>\`*\n` +
        `_Exemplo: *\`${prefix}loja 3\`* para resgatar VIP de 15 dias._\n\n` +
        `💡 *Como conseguir mais XP:*\n` +
        `• *\`${prefix}diario\`* - Resgate grátis diário (75 a 100 XP)\n` +
        `• *\`${prefix}quiz\`*, *\`${prefix}forca\`*, *\`${prefix}anagrama\`* (+50 XP por acerto)`;

      await sock.replyText(id_chat, menuLoja, message);
      return { status: true };
    }

    const item = shopItems[chosenId];

    // 1. Verificação se é dono
    if (currentTipo === 'dono') {
      await sock.replyText(
        id_chat,
        `👑 *Você é o Dono do Bot!*\nSeu acesso já é absoluto, infinito e irrestrito. Não precisa gastar seu XP!`,
        message,
      );
      return { status: false };
    }

    // 2. Verificação se já é VIP permanente
    if (currentTipo === 'vip' && user?.plano_ativo && !user?.expira_em) {
      await sock.replyText(
        id_chat,
        `👑 *Você já possui o VIP Permanente ativo!*\nSua conta já está no nível máximo do bot e nunca expira.`,
        message,
      );
      return { status: false };
    }

    // 3. Verificação de saldo de XP
    if (totalXp < item.custoXP) {
      const faltam = item.custoXP - totalXp;
      const erroSaldo =
        `❌ *XP INSUFICIENTE PARA ESSA TROCA!* ❌\n\n` +
        `📦 *Item escolhido:* *${item.nome}*\n` +
        `🏷️ *Custo:* *${item.custoXP.toLocaleString('pt-BR')} XP*\n` +
        `💎 *Seu Saldo:* *${totalXp.toLocaleString('pt-BR')} XP*\n` +
        `⚠️ *Faltam apenas:* *${faltam.toLocaleString('pt-BR')} XP*\n\n` +
        `💡 *Dica para juntar XP rápido:*\n` +
        `• Resgate sua recompensa com *\`${prefix}diario\`*\n` +
        `• Acerte partidas de *\`${prefix}quiz\`*, *\`${prefix}forca\`* e *\`${prefix}anagrama\`*!`;

      await sock.replyText(id_chat, erroSaldo, message);
      return { status: false };
    }

    // 4. Efetua o débito do XP
    const spendResult = await XPService.spendXP(
      sock.session_name,
      userId,
      item.custoXP,
      `compra_${item.tipo}_${item.dias}d`,
    );

    if (!spendResult.success) {
      await sock.replyText(id_chat, `❌ Ocorreu um erro ao debitar seu XP. Tente novamente.`, message);
      return { status: false };
    }

    // 5. Ativa o plano no usuário
    await userController.setUserPlan(userId, item.tipo, item.dias);

    const duracaoTexto = item.dias === 0 ? 'Vitalício / Permanente' : `${item.dias} dias`;

    const successMsg =
      `🎉 *PARABÉNS! PATENTE RESGATADA COM SUCESSO!* 🏆\n\n` +
      `👤 *Jogador:* *${pushName || 'Você'}*\n` +
      `🎖️ *Nova Patente:* *${item.nome}*\n` +
      `📅 *Duração:* *${duracaoTexto}*\n` +
      `💎 *XP Investido:* *-${item.custoXP.toLocaleString('pt-BR')} XP*\n` +
      `💰 *Saldo Restante:* *${spendResult.remainingXp.toLocaleString('pt-BR')} XP*\n\n` +
      `🚀 *Seus benefícios foram liberados imediatamente!*\n` +
      `Aproveite todos os comandos e recursos do bot sem moderação!`;

    await sock.replyText(id_chat, successMsg, message);
    return { status: true };
  },
};

export default command;
