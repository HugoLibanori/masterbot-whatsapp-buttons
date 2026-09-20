import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { SnakeGameService } from '../../../services/SnakeGameService.js';
import { getSnakeHtml } from '../../../utils/snakeHtmlTemplate.js';

const command: Command = {
  name: 'snake',
  description: 'Inicia o jogo Snake Arcade (Cobra) interativo nativo em HTML.',
  category: 'users',
  aliases: ['snake', 'cobra', 'jogos', 'arcade'],
  group: false,
  admin: false,
  owner: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ) => {
    const { id_chat, sender } = messageContent;

    try {
      const globalRecord = await SnakeGameService.getGlobalRecord();
      const botRaw =
        (dataBot?.number_bot || '') ||
        ((sock as any).user?.id || (sock as any).sock?.user?.id || '');
      const botNumber = botRaw.split(':')[0].replace(/[^0-9]/g, '');
      const userName = messageContent.pushName || sender.replace(/@.+/, '');

      const publicTunnel = await SnakeGameService.getPublicTunnelUrl();
      const apiUrl = publicTunnel ? `${publicTunnel}/api/snake/score` : '';

      const webUrl = publicTunnel
        ? `${publicTunnel}/snake?u=${encodeURIComponent(sender)}&name=${encodeURIComponent(userName)}&c=${encodeURIComponent(id_chat)}&b=${encodeURIComponent(botNumber)}`
        : '';

      const htmlSession = SnakeGameService.createHtmlSession(sender, userName, id_chat, botNumber, apiUrl);
      const html = getSnakeHtml('Master Bot Arcade', globalRecord, htmlSession);

      // 1. Tenta enviar no formato nativo GenAI Rich HTML (SendHtml-Bailyes)
      let htmlSent = false;
      try {
        await sock.sendRichHtml(id_chat, {
          id: 'snake-arcade',
          title: 'MASTER BOT NEON SNAKE',
          footer: '*Abrir tela cheia*',
          html,
          source: publicTunnel || 'default',
        });
        htmlSent = true;
      } catch (htmlErr) {
        console.warn('[SNAKE] Erro ao enviar Rich HTML:', htmlErr);
      }

      if (htmlSent) return;

      // Modo fallback (Imagem Canvas interativa)
      const userClean = sender.replace(/:[0-9]+/, '').replace(/@.+/, '');
      const session = SnakeGameService.startNewGame(id_chat, sender, userClean);
      if (globalRecord > session.highScore) {
        session.highScore = globalRecord;
      }
      const buffer = SnakeGameService.render(session);

      const caption =
        `🕹️ *MASTER BOT ARCADE — COBRINHA* 🐍\n\n` +
        `👤 Jogador: *@${userClean}*\n` +
        `📊 Pontuação: *${session.score}* | Recorde Global: *${globalRecord}*\n\n` +
        `🎮 *Como Jogar:*\n` +
        `• Reaja nesta mensagem com: ⬆️ ⬇️ ⬅️ ➡️\n` +
        `• Ou envie: *W* (cima), *S* (baixo), *A* (esquerda), *D* (direita)\n` +
        `• Envie *START* para reiniciar a partida\n\n` +
        `🏆 Digite *!topsnake* para ver o ranking global!`;

      const sentMsg = await sock.sendImage(id_chat, buffer, caption);
      if (sentMsg) {
        session.messageKey = sentMsg.key;
      }
    } catch (err: any) {
      console.error('[SNAKE] Erro ao iniciar partida:', err);
      await sock.replyText(id_chat, '❌ Ocorreu um erro ao iniciar o jogo da cobrinha.', message);
    }
  },
};

export default command;
