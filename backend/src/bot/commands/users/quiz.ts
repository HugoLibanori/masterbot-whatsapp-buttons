import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { quizQuestions, QuizQuestion } from '../../../utils/quizQuestions.js';

interface ActiveQuiz {
  question: QuizQuestion;
  startTime: number;
  timer?: NodeJS.Timeout;
  attemptedUsers: Set<string>;
  startedBy?: string;
  startedByName?: string;
}

// Armazena o quiz ativo por chat/grupo
const activeQuizzes = new Map<string, ActiveQuiz>();
// Evita repetir a mesma pergunta imediatamente
const lastQuestionIds = new Map<string, number>();

async function startQuizQuestion(
  sock: ISocket,
  id_chat: string,
  message: types.MyWAMessage,
  prefix: string,
  startedBy?: string,
  startedByName?: string,
): Promise<void> {
  const lastId = lastQuestionIds.get(id_chat) || -1;
  const available = quizQuestions.filter((q) => q.id !== lastId);
  const chosen = available[Math.floor(Math.random() * available.length)] || quizQuestions[0];
  lastQuestionIds.set(id_chat, chosen.id);

  // Limpeza de segurança em memória caso fique abandonado por 24 horas
  const timer = setTimeout(() => {
    const current = activeQuizzes.get(id_chat);
    if (current && current.question.id === chosen.id) {
      activeQuizzes.delete(id_chat);
    }
  }, 24 * 60 * 60 * 1000);

  activeQuizzes.set(id_chat, {
    question: chosen,
    startTime: Date.now(),
    timer,
    attemptedUsers: new Set(),
    startedBy,
    startedByName,
  });

  const bodyText =
    `🧠 *SHOW DO M@STE® BOT - QUIZ* 🧠\n` +
    `🏷️ *Categoria:* ${chosen.categoria}\n\n` +
    `❓ *${chosen.pergunta}*\n\n` +
    `1️⃣ ${chosen.opcoes[0]}\n` +
    `2️⃣ ${chosen.opcoes[1]}\n` +
    `3️⃣ ${chosen.opcoes[2]}\n` +
    `4️⃣ ${chosen.opcoes[3]}\n\n` +
    `🕹️ _Clique em uma opção ou digite \`${prefix}quiz <número>\`_\n` +
    `⏭️ _Achou difícil? Digite \`${prefix}quiz pular\` para vir outra pergunta!_`;

  const buttons: types.MyButtons['buttons'] = [
    {
      buttonId: `${prefix}quiz 1`,
      buttonText: { displayText: `1️⃣ ${chosen.opcoes[0].slice(0, 20)}` },
    },
    {
      buttonId: `${prefix}quiz 2`,
      buttonText: { displayText: `2️⃣ ${chosen.opcoes[1].slice(0, 20)}` },
    },
    {
      buttonId: `${prefix}quiz 3`,
      buttonText: { displayText: `3️⃣ ${chosen.opcoes[2].slice(0, 20)}` },
    },
    {
      buttonId: `${prefix}quiz 4`,
      buttonText: { displayText: `4️⃣ ${chosen.opcoes[3].slice(0, 20)}` },
    },
  ];

  try {
    await sock.sendButtons(id_chat, {
      text: bodyText,
      footer: 'Aperte o botão com sua resposta ou digite o número:',
      buttons,
    });
  } catch {
    await sock.replyText(id_chat, bodyText, message);
  }
}

const command: Command = {
  name: 'quiz',
  description: 'Inicia um jogo de perguntas e respostas com botões e premiação de XP no grupo.',
  category: 'users',
  aliases: ['quiz', 'pergunta', 'show'],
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
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat, sender, senderLid, pushName } = messageContent;
    const prefix = dataBot.prefix || '!';
    const userId = sender || senderLid || '';

    if (!id_chat) return { status: false };

    const activeQuiz = activeQuizzes.get(id_chat);
    const firstArg = args && args.length > 0 ? args[0].trim().toLowerCase() : '';

    // 1. AÇÃO: Pular / Resetar pergunta atual
    const skipKeywords = ['pular', 'resetar', 'proxima', 'próxima', 'trocar', 'outro', 'outra'];
    if (skipKeywords.includes(firstArg)) {
      if (!activeQuiz) {
        await sock.replyText(
          id_chat,
          `❌ Não há nenhuma pergunta do Quiz ativa no momento!\n💡 Digite *\`${prefix}quiz\`* para iniciar uma rodada.`,
          message,
        );
        return { status: false };
      }

      // Permissão: quem iniciou, admin do grupo ou dono do bot
      const isAuthorized =
        Boolean(messageContent.isOwnerBot) ||
        Boolean(messageContent.grupo?.isAdmin) ||
        (Boolean(activeQuiz.startedBy) &&
          (activeQuiz.startedBy === userId ||
            activeQuiz.startedBy === sender ||
            (Boolean(senderLid) && activeQuiz.startedBy === senderLid)));

      if (!isAuthorized) {
        await sock.replyText(
          id_chat,
          `⚠️ *Permissão negada!*\nApenas quem iniciou o jogo, administradores do grupo ou o dono do bot podem pular ou resetar a partida.`,
          message,
        );
        return { status: false };
      }

      if (activeQuiz.timer) clearTimeout(activeQuiz.timer);
      const ant = activeQuiz.question;
      activeQuizzes.delete(id_chat);

      await sock.replyText(
        id_chat,
        `⏭️ *PERGUNTA PULADA!*\n\n` +
          `A resposta correta era: *${ant.correta + 1}️⃣ ${ant.opcoes[ant.correta]}*\n` +
          `💡 *Curiosidade:* _${ant.curiosidade}_\n\n` +
          `🔄 *Sorteando uma nova pergunta para o grupo...*`,
        message,
      );

      await startQuizQuestion(sock, id_chat, message, prefix, userId, pushName || '');
      return { status: true };
    }

    // 2. AÇÃO: Desistir / Parar Quiz
    const stopKeywords = ['desistir', 'parar', 'cancelar', 'sair'];
    if (stopKeywords.includes(firstArg)) {
      if (!activeQuiz) {
        await sock.replyText(id_chat, `❌ Não há nenhuma pergunta do Quiz ativa no momento.`, message);
        return { status: false };
      }

      // Permissão: quem iniciou, admin do grupo ou dono do bot
      const isAuthorized =
        Boolean(messageContent.isOwnerBot) ||
        Boolean(messageContent.grupo?.isAdmin) ||
        (Boolean(activeQuiz.startedBy) &&
          (activeQuiz.startedBy === userId ||
            activeQuiz.startedBy === sender ||
            (Boolean(senderLid) && activeQuiz.startedBy === senderLid)));

      if (!isAuthorized) {
        await sock.replyText(
          id_chat,
          `⚠️ *Permissão negada!*\nApenas quem iniciou o jogo, administradores do grupo ou o dono do bot podem encerrar o Quiz.`,
          message,
        );
        return { status: false };
      }

      if (activeQuiz.timer) clearTimeout(activeQuiz.timer);
      const ant = activeQuiz.question;
      activeQuizzes.delete(id_chat);

      await sock.replyText(
        id_chat,
        `🏳️ *QUIZ ENCERRADO!*\n\n` +
          `A resposta correta era: *${ant.correta + 1}️⃣ ${ant.opcoes[ant.correta]}*\n` +
          `💡 *Curiosidade:* _${ant.curiosidade}_\n\n` +
          `Para jogar de novo quando quiser, digite: *\`${prefix}quiz\`*`,
        message,
      );
      return { status: true };
    }

    // 3. AÇÃO: Se HÁ quiz ativo
    if (activeQuiz) {
      const isAnswerAttempt = ['1', '2', '3', '4', 'a', 'b', 'c', 'd'].includes(firstArg);

      // Se o usuário digitou !quiz ou algo que não é 1, 2, 3 ou 4 -> Alerta de quiz ativo
      if (!isAnswerAttempt) {
        const q = activeQuiz.question;
        const alertMsg =
          `⚠️ *JÁ EXISTE UMA PERGUNTA DO QUIZ ATIVA NESTE GRUPO!* ⚠️\n\n` +
          `🏷️ *Categoria:* ${q.categoria}\n` +
          `❓ *${q.pergunta}*\n\n` +
          `1️⃣ ${q.opcoes[0]}\n` +
          `2️⃣ ${q.opcoes[1]}\n` +
          `3️⃣ ${q.opcoes[2]}\n` +
          `4️⃣ ${q.opcoes[3]}\n\n` +
          `👉 *Responda com:* *\`${prefix}quiz 1\`*, *\`${prefix}quiz 2\`*, *\`${prefix}quiz 3\`* ou *\`${prefix}quiz 4\`*\n` +
          `⏭️ *Se acharem difícil:* Digite *\`${prefix}quiz pular\`* para trocar de pergunta!`;

        await sock.replyText(id_chat, alertMsg, message);
        return { status: false };
      }

      // Processa a resposta do jogador
      let chosenIndex = -1;
      if (firstArg === '1' || firstArg === 'a') chosenIndex = 0;
      else if (firstArg === '2' || firstArg === 'b') chosenIndex = 1;
      else if (firstArg === '3' || firstArg === 'c') chosenIndex = 2;
      else if (firstArg === '4' || firstArg === 'd') chosenIndex = 3;

      const q = activeQuiz.question;

      // Resposta correta!
      if (chosenIndex === q.correta) {
        if (activeQuiz.timer) clearTimeout(activeQuiz.timer);
        activeQuizzes.delete(id_chat);

        // Concede XP ao vencedor (se XP estiver ativo)
        if (dataBot.xp?.status && userId) {
          try {
            const { XPService } = await import('../../../services/XPService.js');
            await XPService.addEvent(sock.session_name, userId, 'interaction');
          } catch {}
        }

        const mencao = userId ? `@${userId.split('@')[0]}` : pushName || 'Jogador';
        const respostaCerta = q.opcoes[q.correta];

        const winMsg =
          `🎉 *ACERTOU EM CHEIO!* 🎯\n\n` +
          `👑 *Vencedor:* ${mencao}\n` +
          `✅ *Resposta Correta:* ${chosenIndex + 1}️⃣ *${respostaCerta}*\n\n` +
          `💡 *Curiosidade:* ${q.curiosidade}\n\n` +
          `⚡ *Bônus:* +50 XP adicionados ao seu perfil!\n` +
          `🕹️ _Digite \`${prefix}quiz\` para iniciar outra pergunta!_`;

        if (userId) {
          await sock.sendTextWithMentions(id_chat, winMsg, [userId]);
        } else {
          await sock.replyText(id_chat, winMsg, message);
        }

        return { status: true };
      }

      // Resposta incorreta
      const userTag = userId ? `@${userId.split('@')[0]}` : pushName || 'Você';
      const wrongMsg =
        `❌ ${userTag} chutou *${chosenIndex + 1}️⃣ ${q.opcoes[chosenIndex]}* e *ERROU*! 😅\n` +
        `🤔 Quem no grupo sabe a resposta certa? A pergunta continua aberta!\n` +
        `💡 _Se estiver muito difícil, use \`${prefix}quiz pular\` para vir outra._`;

      if (userId) {
        await sock.sendTextWithMentions(id_chat, wrongMsg, [userId]);
      } else {
        await sock.replyText(id_chat, wrongMsg, message);
      }

      return { status: false };
    }

    // 4. AÇÃO: Se NÃO há Quiz ativo e tentou chutar algo
    if (args && args.length > 0) {
      await sock.replyText(
        id_chat,
        `❓ Não há nenhum Quiz ativo neste momento!\n💡 Digite *\`${prefix}quiz\`* para iniciar uma rodada.`,
        message,
      );
      return { status: false };
    }

    // 5. AÇÃO: Iniciar novo Quiz
    await startQuizQuestion(sock, id_chat, message, prefix, userId, pushName || '');
    return { status: true };
  },
};

export default command;
