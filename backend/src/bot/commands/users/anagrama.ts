import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { forcaWords, ForcaWord } from '../../../utils/forcaWords.js';

interface AnagramaGame {
  word: ForcaWord;
  scrambled: string;
  timer?: NodeJS.Timeout;
  startedBy?: string;
  startedByName?: string;
}

const activeAnagramas = new Map<string, AnagramaGame>();
const lastWordIndices = new Map<string, number>();

function normalize(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
}

function scrambleWord(word: string): string {
  const letters = word.replace(/[\s-]/g, '').split('');
  if (letters.length <= 1) return letters.join(' - ');

  let shuffled = [...letters];
  let attempts = 0;
  // Embaralha até garantir que não ficou idêntica à original
  while (attempts < 20 && shuffled.join('') === letters.join('')) {
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[j], shuffled[i]] = [shuffled[i], shuffled[j]];
    }
    attempts++;
  }
  return shuffled.join(' - ').toUpperCase();
}

async function startAnagramaGame(
  sock: ISocket,
  id_chat: string,
  message: types.MyWAMessage,
  prefix: string,
  startedBy?: string,
  startedByName?: string,
): Promise<void> {
  const lastIndex = lastWordIndices.get(id_chat) || -1;
  let randomIndex = Math.floor(Math.random() * forcaWords.length);
  if (forcaWords.length > 1 && randomIndex === lastIndex) {
    randomIndex = (randomIndex + 1) % forcaWords.length;
  }
  lastWordIndices.set(id_chat, randomIndex);
  const chosenWord = forcaWords[randomIndex];
  const scrambled = scrambleWord(chosenWord.palavra);

  // Limpeza de segurança em memória após 24 horas
  const timer = setTimeout(() => {
    const current = activeAnagramas.get(id_chat);
    if (current && current.word.palavra === chosenWord.palavra) {
      activeAnagramas.delete(id_chat);
    }
  }, 24 * 60 * 60 * 1000);

  activeAnagramas.set(id_chat, {
    word: chosenWord,
    scrambled,
    timer,
    startedBy,
    startedByName,
  });

  const startMsg =
    `🔀 *NOVO JOGO DO ANAGRAMA!* 🔀\n\n` +
    `Desembaralhe as letras para descobrir a palavra secreta:\n\n` +
    `🔤 *Letras:* \`${scrambled}\`\n` +
    `💡 *Dica:* _${chosenWord.dica}_\n\n` +
    `👉 *Como responder:* Digite *\`${prefix}anagrama <sua_palavra>\`*\n` +
    `⏭️ *Pular palavra:* *\`${prefix}anagrama pular\`*\n` +
    `🏳️ Desistir: *\`${prefix}anagrama desistir\`*\n\n` +
    `🎲 *Quem no grupo vai ser o mais rápido?*`;

  await sock.replyText(id_chat, startMsg, message);
}

const command: Command = {
  name: 'anagrama',
  description: 'Jogo de desembaralhar palavras em grupo com dicas e premiação em XP.',
  category: 'users',
  aliases: ['anagrama', 'desembaralhe', 'anag'],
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

    const game = activeAnagramas.get(id_chat);
    const firstArg = args && args.length > 0 ? args[0].trim().toLowerCase() : '';

    // 1. AÇÃO: Pular / Resetar
    const skipKeywords = ['pular', 'resetar', 'proxima', 'próxima', 'trocar', 'outro', 'outra'];
    if (skipKeywords.includes(firstArg)) {
      if (!game) {
        await sock.replyText(
          id_chat,
          `❌ Não há nenhum anagrama ativo no momento!\n💡 Digite *\`${prefix}anagrama\`* para iniciar uma rodada.`,
          message,
        );
        return { status: false };
      }

      // Permissão: quem iniciou, admin do grupo ou dono do bot
      const isAuthorized =
        Boolean(messageContent.isOwnerBot) ||
        Boolean(messageContent.grupo?.isAdmin) ||
        (Boolean(game.startedBy) &&
          (game.startedBy === userId ||
            game.startedBy === sender ||
            (Boolean(senderLid) && game.startedBy === senderLid)));

      if (!isAuthorized) {
        await sock.replyText(
          id_chat,
          `⚠️ *Permissão negada!*\nApenas quem iniciou o jogo, administradores do grupo ou o dono do bot podem pular ou resetar a partida.`,
          message,
        );
        return { status: false };
      }

      if (game.timer) clearTimeout(game.timer);
      const palavraRevelada = game.word.palavra;
      activeAnagramas.delete(id_chat);

      await sock.replyText(
        id_chat,
        `⏭️ *ANAGRAMA PULADO!*\n\n` +
          `A palavra correta era: *${palavraRevelada}*\n` +
          `💡 Dica: _${game.word.dica}_\n\n` +
          `🔄 *Sorteando um novo anagrama para o grupo...*`,
        message,
      );

      await startAnagramaGame(sock, id_chat, message, prefix, userId, pushName || '');
      return { status: true };
    }

    // 2. AÇÃO: Desistir / Parar
    const stopKeywords = ['desistir', 'parar', 'cancelar', 'sair'];
    if (stopKeywords.includes(firstArg)) {
      if (!game) {
        await sock.replyText(id_chat, `❌ Não há nenhum jogo do anagrama ativo no momento.`, message);
        return { status: false };
      }

      // Permissão: quem iniciou, admin do grupo ou dono do bot
      const isAuthorized =
        Boolean(messageContent.isOwnerBot) ||
        Boolean(messageContent.grupo?.isAdmin) ||
        (Boolean(game.startedBy) &&
          (game.startedBy === userId ||
            game.startedBy === sender ||
            (Boolean(senderLid) && game.startedBy === senderLid)));

      if (!isAuthorized) {
        await sock.replyText(
          id_chat,
          `⚠️ *Permissão negada!*\nApenas quem iniciou o jogo, administradores do grupo ou o dono do bot podem encerrar a partida.`,
          message,
        );
        return { status: false };
      }

      if (game.timer) clearTimeout(game.timer);
      const palavraRevelada = game.word.palavra;
      activeAnagramas.delete(id_chat);
      await sock.replyText(
        id_chat,
        `🏳️ *ANAGRAMA ENCERRADO!*\n\n` +
          `A palavra correta era: *${palavraRevelada}*\n` +
          `💡 Dica: _${game.word.dica}_\n\n` +
          `Para começar de novo quando quiser, digite: *\`${prefix}anagrama\`*`,
        message,
      );
      return { status: true };
    }

    // 3. AÇÃO: Palavras-chave de início quando já existe jogo ativo
    const startKeywords = ['novo', 'iniciar', 'start', 'comecar', 'começar', 'jogar', 'status', 'ajuda'];
    if (startKeywords.includes(firstArg)) {
      if (game) {
        const alertMsg =
          `⚠️ *JÁ EXISTE UM ANAGRAMA ATIVO NESTE GRUPO!* ⚠️\n\n` +
          `🔤 *Letras embaralhadas:* \`${game.scrambled}\`\n` +
          `💡 *Dica:* _${game.word.dica}_\n\n` +
          `👉 *Como responder:* Envie *\`${prefix}anagrama <sua_resposta>\`*\n` +
          `⏭️ *Se acharem difícil:* Digite *\`${prefix}anagrama pular\`* para trocar!\n` +
          `🏳️ Para desistir: *\`${prefix}anagrama desistir\`*`;

        await sock.replyText(id_chat, alertMsg, message);
        return { status: false };
      }
    }

    // 4. AÇÃO: Tentativa de adivinhar a palavra
    if (args && args.length > 0) {
      if (!game) {
        await sock.replyText(
          id_chat,
          `❓ Não há nenhum anagrama ativo neste momento!\n💡 Digite *\`${prefix}anagrama\`* para iniciar uma rodada.`,
          message,
        );
        return { status: false };
      }

      const chuteRaw = args.join(' ').trim();
      const chute = normalize(chuteRaw);
      const correta = normalize(game.word.palavra);

      if (chute === correta) {
        // ACERTOU!
        if (game.timer) clearTimeout(game.timer);
        activeAnagramas.delete(id_chat);

        if (dataBot.xp?.status && userId) {
          try {
            const { XPService } = await import('../../../services/XPService.js');
            await XPService.addEvent(sock.session_name, userId, 'interaction');
          } catch {}
        }

        const userTag = userId ? `@${userId.split('@')[0]}` : pushName || 'Você';
        const winMsg =
          `🎉 *PARABÉNS! VOCÊ DESEMBARALHOU A PALAVRA!* 🏆\n\n` +
          `👑 *Vencedor:* ${userTag}\n` +
          `🎯 *Palavra:* *${game.word.palavra}*\n` +
          `💡 *Dica:* _${game.word.dica}_\n\n` +
          `⚡ *Bônus:* +50 XP adicionados ao seu perfil!\n` +
          `🕹️ _Para jogar novamente, digite \`${prefix}anagrama\`_`;

        if (userId) {
          await sock.sendTextWithMentions(id_chat, winMsg, [userId]);
        } else {
          await sock.replyText(id_chat, winMsg, message);
        }
        return { status: true };
      } else {
        // ERROU O CHUTE
        const userTag = userId ? `@${userId.split('@')[0]}` : pushName || 'Você';
        const wrongMsg =
          `❌ ${userTag} chutou *"${chuteRaw}"* e errou! 😅\n` +
          `🤔 As letras continuam: \`${game.scrambled}\`\n` +
          `💡 _Dica: Quem souber pode chutar, ou use \`${prefix}anagrama pular\` para trocar._`;

        if (userId) {
          await sock.sendTextWithMentions(id_chat, wrongMsg, [userId]);
        } else {
          await sock.replyText(id_chat, wrongMsg, message);
        }
        return { status: false };
      }
    }

    // 5. AÇÃO: Sem argumentos -> Alerta se já houver um jogo ativo
    if (game) {
      const alertMsg =
        `⚠️ *JÁ EXISTE UM ANAGRAMA ATIVO NESTE GRUPO!* ⚠️\n\n` +
        `🔤 *Letras embaralhadas:* \`${game.scrambled}\`\n` +
        `💡 *Dica:* _${game.word.dica}_\n\n` +
        `👉 *Como responder:* Envie *\`${prefix}anagrama <sua_resposta>\`*\n` +
        `⏭️ *Se acharem difícil:* Digite *\`${prefix}anagrama pular\`* para trocar!\n` +
        `🏳️ Para desistir: *\`${prefix}anagrama desistir\`*`;

      await sock.replyText(id_chat, alertMsg, message);
      return { status: false };
    }

    // 6. AÇÃO: Iniciar novo anagrama
    await startAnagramaGame(sock, id_chat, message, prefix, userId, pushName || '');
    return { status: true };
  },
};

export default command;
