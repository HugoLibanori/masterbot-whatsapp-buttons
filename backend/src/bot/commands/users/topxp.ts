import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { XPService } from '../../../services/XPService.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'topxp',
  description: 'Mostra o ranking de XP dos membros.',
  category: 'users',
  aliases: ['topxp', 'rankxp', 'xprank'],
  group: false,
  admin: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat, isGroup } = messageContent;

    if (!dataBot?.xp?.status) {
      return await sock.sendText(
        id_chat,
        '❌ O sistema de XP está desativado no momento.',
      );
    }

    let filterParticipants: string[] | undefined;
    let tituloGrupo = 'GLOBAL';

    if (isGroup) {
      const grupoInfo = await grupoController.getGroup(id_chat);
      if (grupoInfo && grupoInfo.participantes && grupoInfo.participantes.length > 0) {
        filterParticipants = grupoInfo.participantes;
        tituloGrupo = grupoInfo.nome || 'DO GRUPO';
      }
    }

    const ranking = await XPService.getTopXP(sock.session_name, 10, filterParticipants);
    if (!ranking || ranking.length === 0) {
      return await sock.sendText(id_chat, '📊 Nenhum membro com XP registrado ainda.');
    }

    const mentions: string[] = [];
    let text = `🏆 *RANKING DE XP - ${tituloGrupo.toUpperCase()}* 🏆\n═══════════════════════\n`;

    for (let i = 0; i < ranking.length; i++) {
      const item = ranking[i];
      let medal = '🔹';
      if (i === 0) medal = '🥇';
      else if (i === 1) medal = '🥈';
      else if (i === 2) medal = '🥉';

      const userTag = `@${item.user_id.replace('@s.whatsapp.net', '')}`;
      const tierBadge = (item.tipo || 'comum').toUpperCase();
      text += `${medal} *${i + 1}º* - ${userTag}\n`;
      text += `    ⚡ *${item.total_xp.toLocaleString('pt-BR')} XP* • Tier: *${tierBadge}*\n`;
      mentions.push(item.user_id);
    }

    text += `═══════════════════════\n`;
    text += `💡 _Digite *!perfil* para consultar seu progresso individual!_`;

    await sock.sendTextWithMentions(id_chat, text, mentions);
  },
};

export default command;
