import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { SnakeGameService } from '../../../services/SnakeGameService.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'topsnake',
  description: 'Mostra o ranking global ou do grupo do jogo Snake Arcade (Cobra).',
  category: 'users',
  aliases: ['topsnake', 'ranksnake', 'snakerank', 'snakeplacar'],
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
    const { id_chat, isGroup, sender } = messageContent;

    const subCmd = args[0]?.toLowerCase();
    if (subCmd === 'reset' || subCmd === 'zerar' || subCmd === 'limpar') {
      await SnakeGameService.resetScores();
      return await sock.sendText(
        id_chat,
        `🧹 *RANKING DO SNAKE ZERADO COM SUCESSO!* 🎮\n\nTodas as pontuações foram resetadas para 0. Quem jogar com *!snake* agora começará do zero!`,
      );
    }

    const isFilterGroup = subCmd === 'grupo' || subCmd === 'gp';

    let ranking;
    let titulo = 'GLOBAL';

    if (isFilterGroup && isGroup) {
      ranking = await SnakeGameService.getGroupTop(id_chat, 10);
      const grupoInfo = await grupoController.getGroup(id_chat);
      titulo = grupoInfo?.nome ? grupoInfo.nome.toUpperCase() : 'DO GRUPO';
    } else {
      ranking = await SnakeGameService.getGlobalTop(10);
    }

    if (!ranking || ranking.length === 0) {
      return await sock.sendText(
        id_chat,
        `🐍 *HALL DA FAMA — SNAKE ARCADE* 🏆\n\n` +
        `Ainda não há pontuações registradas!\n` +
        `Seja o pioneiro: digite *!snake* e conquiste o primeiro lugar! 🥇`,
      );
    }

    const mentions: string[] = [];
    let text = `🐍 *RANKING SNAKE ARCADE — ${titulo}* 🏆\n═══════════════════════════\n`;

    for (let i = 0; i < ranking.length; i++) {
      const item = ranking[i];
      let medal = '🔹';
      if (i === 0) medal = '🥇';
      else if (i === 1) medal = '🥈';
      else if (i === 2) medal = '🥉';

      const userTag = `@${item.user_id.replace('@s.whatsapp.net', '')}`;
      const name = item.user_name ? ` (${item.user_name})` : '';
      const matches = item.matches_played > 1 ? ` • ${item.matches_played} partidas` : '';

      text += `${medal} *${i + 1}º* - ${userTag}${name}\n`;
      text += `    🎯 *${item.score.toLocaleString('pt-BR')} PONTOS*${matches}\n`;
      mentions.push(item.user_id);
    }

    text += `═══════════════════════════\n`;
    if (isGroup && !isFilterGroup) {
      text += `💡 _Dica: digite *!topsnake grupo* para ver apenas o placar deste grupo!_\n`;
    }
    text += `🕹️ _Digite *!snake* para jogar e subir no pódio!_`;

    await sock.sendTextWithMentions(id_chat, text, mentions);
  },
};

export default command;
