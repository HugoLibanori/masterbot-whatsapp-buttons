import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { forcaWords, ForcaWord } from '../../../utils/forcaWords.js';

interface ForcaGame {
  word: ForcaWord;
  guessedLetters: Set<string>;
  wrongGuesses: Set<string>;
  maxErrors: number;
  timer?: NodeJS.Timeout;
  startedBy?: string;
  startedByName?: string;
}

const activeForcas = new Map<string, ForcaGame>();
const lastWordIndices = new Map<string, number>();

const forcaStages = [
  `  +---+
  |   |
      |
      |
      |
      |
=========`,
  `  +---+
  |   |
  O   |
      |
      |
      |
=========`,
  `  +---+
  |   |
  O   |
  |   |
      |
      |
=========`,
  `  +---+
  |   |
  O   |
 /|   |
      |
      |
=========`,
  `  +---+
  |   |
  O   |
 /|\\  |
      |
      |
=========`,
  `  +---+
  |   |
  O   |
 /|\\  |
 /    |
      |
=========`,
  `  +---+
  |   |
  O   |
 /|\\  |
 / \\  |
      |
=========`,
];

function normalize(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function renderMaskedWord(word: string, guessedLetters: Set<string>): string {
  const normGuessed = Array.from(guessedLetters).map((l) => normalize(l));
  return word
    .split('')
    .map((char) => {
      if (char === ' ') return '  ';
      if (char === '-') return '- ';
      const normChar = normalize(char);
      return normGuessed.includes(normChar) ? `${char} ` : '_ ';
    })
    .join('')
    .trim();
}

function isWordComplete(word: string, guessedLetters: Set<string>): boolean {
  const normGuessed = Array.from(guessedLetters).map((l) => normalize(l));
  for (const char of word) {
    if (char === ' ' || char === '-') continue;
    if (!normGuessed.includes(normalize(char))) {
      return false;
    }
  }
  return true;
}

async function startForcaGame(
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

  // Limpeza de segurança após 24 horas se ninguém jogar
  const timer = setTimeout(() => {
    const active = activeForcas.get(id_chat);
    if (active && active.word.palavra === chosenWord.palavra) {
      activeForcas.delete(id_chat);
    }
  }, 24 * 60 * 60 * 1000);

  activeForcas.set(id_chat, {
    word: chosenWord,
    guessedLetters: new Set(),
    wrongGuesses: new Set(),
    maxErrors: 6,
    timer,
    startedBy,
    startedByName,
  });

  const maskedInitial = renderMaskedWord(chosenWord.palavra, new Set());

  const initialMsg =
    `🕹️ *NOVO JOGO DA FORCA INICIADO!* 🕹️\n\n` +
    `\`\`\`${forcaStages[0]}\`\`\`\n\n` +
    `🎯 *Palavra:* \`${maskedInitial}\`\n` +
    `💡 *Dica:* _${chosenWord.dica}_\n` +
    `❤️ *Vidas:* 6\n\n` +
    `📌 *Como jogar:*\n` +
    `• Chute uma letra: *\`${prefix}forca a\`*\n` +
    `• Chute a palavra inteira: *\`${prefix}forca ${chosenWord.palavra.length > 5 ? 'pipoca' : 'sol'}\`*\n` +
    `⏭️ Pular palavra: *\`${prefix}forca pular\`*\n` +
    `🏳️ Desistir: *\`${prefix}forca desistir\`*\n\n` +
    `🎲 *Boa sorte a todos do grupo!*`;

  await sock.replyText(id_chat, initialMsg, message);
}

const command: Command = {
  name: 'forca',
  description: 'Joga o clássico jogo da forca em grupo com dicas e premiação em XP.',
  category: 'users',
  aliases: ['forca', 'f'],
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

    const game = activeForcas.get(id_chat);
    const firstArg = args && args.length > 0 ? args[0].trim().toLowerCase() : '';

    // 1. AÇÃO: Pular / Resetar palavra atual
    const skipKeywords = ['pular', 'resetar', 'proxima', 'próxima', 'trocar', 'outro', 'outra'];
    if (skipKeywords.includes(firstArg)) {
      if (!game) {
        await sock.replyText(
          id_chat,
          `❌ Não há nenhum jogo da forca ativo no momento!\n💡 Digite *\`${prefix}forca\`* para iniciar uma partida.`,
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
      activeForcas.delete(id_chat);

      await sock.replyText(
        id_chat,
        `⏭️ *PALAVRA PULADA!*\n\n` +
          `A palavra secreta era: *${palavraRevelada}*\n` +
          `💡 Dica: _${game.word.dica}_\n\n` +
          `🔄 *Iniciando uma nova partida para o grupo...*`,
        message,
      );

      await startForcaGame(sock, id_chat, message, prefix, userId, pushName || '');
      return { status: true };
    }

    // 2. AÇÃO: Desistir / Parar o jogo
    const stopKeywords = ['desistir', 'parar', 'cancelar', 'sair'];
    if (stopKeywords.includes(firstArg)) {
      if (!game) {
        await sock.replyText(id_chat, `❌ Não há nenhum jogo da forca ativo no momento.`, message);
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
      activeForcas.delete(id_chat);
      await sock.replyText(
        id_chat,
        `🏳️ *JOGO DA FORCA ENCERRADO!*\n\n` +
          `A palavra secreta era: *${palavraRevelada}*\n` +
          `💡 Dica: _${game.word.dica}_\n\n` +
          `Para começar de novo quando quiser, digite: *\`${prefix}forca\`*`,
        message,
      );
      return { status: true };
    }

    // 3. AÇÃO: Palavras-chave de início quando já existe jogo ativo
    const startKeywords = ['novo', 'iniciar', 'start', 'comecar', 'começar', 'jogar', 'status', 'ajuda'];
    if (startKeywords.includes(firstArg)) {
      if (game) {
        const masked = renderMaskedWord(game.word.palavra, game.guessedLetters);
        const erros = game.wrongGuesses.size;
        const vidasRestantes = game.maxErrors - erros;

        const alertMsg =
          `⚠️ *JÁ EXISTE UM JOGO DA FORCA EM ANDAMENTO NESTE GRUPO!* ⚠️\n\n` +
          `\`\`\`${forcaStages[erros]}\`\`\`\n\n` +
          `🎯 *Palavra:* \`${masked}\`\n` +
          `💡 *Dica:* _${game.word.dica}_\n` +
          `❤️ *Vidas restantes:* ${vidasRestantes} de ${game.maxErrors}\n` +
          `🚫 *Letras erradas:* ${Array.from(game.wrongGuesses).join(', ') || 'Nenhuma'}\n\n` +
          `👉 *Participe da partida em andamento:*\n` +
          `• Chute uma letra: *\`${prefix}forca <letra>\`* (ex: *\`${prefix}forca a\`*)\n` +
          `• Chute a palavra inteira: *\`${prefix}forca <palpite>\`*\n` +
          `⏭️ Se acharem difícil: *\`${prefix}forca pular\`*\n` +
          `🏳️ Para desistir e encerrar: *\`${prefix}forca desistir\`*`;

        await sock.replyText(id_chat, alertMsg, message);
        return { status: false };
      }
    }

    // 4. AÇÃO: Palpitar letra ou palavra completa
    if (args && args.length > 0) {
      if (!game) {
        await sock.replyText(
          id_chat,
          `❓ Não há nenhum jogo da forca em andamento!\n💡 Digite *\`${prefix}forca\`* para iniciar uma nova partida.`,
          message,
        );
        return { status: false };
      }

      const inputRaw = args.join(' ').trim();
      const input = normalize(inputRaw);

      // CASO A: Chutar a palavra inteira (mais de 1 letra)
      if (input.length > 1) {
        if (input === normalize(game.word.palavra)) {
          // ACERTOU A PALAVRA INTEIRA!
          if (game.timer) clearTimeout(game.timer);
          activeForcas.delete(id_chat);

          if (dataBot.xp?.status && userId) {
            try {
              const { XPService } = await import('../../../services/XPService.js');
              await XPService.addEvent(sock.session_name, userId, 'interaction');
            } catch {}
          }

          const userTag = userId ? `@${userId.split('@')[0]}` : pushName || 'Você';
          const winMsg =
            `🎉 *PARABÉNS! VOCÊ ACERTOU A PALAVRA!* 🏆\n\n` +
            `👤 *Vencedor:* ${userTag}\n` +
            `🎯 *Palavra:* *${game.word.palavra}*\n` +
            `💡 *Dica:* _${game.word.dica}_\n\n` +
            `⚡ *Bônus:* +50 XP adicionados ao seu perfil!\n` +
            `🕹️ _Para jogar novamente, digite \`${prefix}forca\`_`;

          if (userId) {
            await sock.sendTextWithMentions(id_chat, winMsg, [userId]);
          } else {
            await sock.replyText(id_chat, winMsg, message);
          }
          return { status: true };
        } else {
          // ERROU O CHUTE DA PALAVRA: Perde 1 vida
          game.wrongGuesses.add(`[${input}]`);
          const erros = game.wrongGuesses.size;

          if (erros >= game.maxErrors) {
            if (game.timer) clearTimeout(game.timer);
            const revelada = game.word.palavra;
            activeForcas.delete(id_chat);

            const gameOverMsg =
              `😵 *VOCÊS FORAM ENFORCADOS! FIM DE JOGO!* 💀\n\n` +
              `\`\`\`${forcaStages[6]}\`\`\`\n\n` +
              `❌ O chute *"${inputRaw}"* estava incorreto!\n` +
              `🎯 *A palavra secreta era:* *${revelada}*\n` +
              `💡 *Dica:* _${game.word.dica}_\n\n` +
              `🕹️ _Tente outra vez digitando \`${prefix}forca\`_`;

            await sock.replyText(id_chat, gameOverMsg, message);
            return { status: false };
          }

          const masked = renderMaskedWord(game.word.palavra, game.guessedLetters);
          const vidasRestantes = game.maxErrors - erros;

          const msg =
            `❌ *Errou o palpite!* A palavra não é *"${inputRaw}"*! 🩸\n\n` +
            `\`\`\`${forcaStages[erros]}\`\`\`\n\n` +
            `🎯 *Palavra:* \`${masked}\`\n` +
            `💡 *Dica:* _${game.word.dica}_\n` +
            `🚫 *Erros (${erros}/${game.maxErrors}):* ${Array.from(game.wrongGuesses).join(', ')}\n` +
            `❤️ *Vidas restantes:* ${vidasRestantes}\n` +
            `💡 _Dica: Digite \`${prefix}forca pular\` se acharem muito difícil!_`;

          await sock.replyText(id_chat, msg, message);
          return { status: false };
        }
      }

      // CASO B: Palpitar uma única letra
      const letter = input;
      if (!/^[A-Z]$/.test(letter)) {
        await sock.replyText(
          id_chat,
          `⚠️ Por favor, envie uma letra válida de A a Z.\nExemplo: *\`${prefix}forca a\`*`,
          message,
        );
        return { status: false };
      }

      // Letra já tentada anteriormente
      if (game.guessedLetters.has(letter) || game.wrongGuesses.has(letter)) {
        await sock.replyText(
          id_chat,
          `⚠️ A letra *"${letter}"* já foi tentada!\nEscolha outra letra ainda não utilizada.`,
          message,
        );
        return { status: false };
      }

      const normSecret = normalize(game.word.palavra);

      if (normSecret.includes(letter)) {
        // ACERTOU A LETRA!
        game.guessedLetters.add(letter);

        // Verifica se completou a palavra inteira
        if (isWordComplete(game.word.palavra, game.guessedLetters)) {
          if (game.timer) clearTimeout(game.timer);
          activeForcas.delete(id_chat);

          if (dataBot.xp?.status && userId) {
            try {
              const { XPService } = await import('../../../services/XPService.js');
              await XPService.addEvent(sock.session_name, userId, 'interaction');
            } catch {}
          }

          const userTag = userId ? `@${userId.split('@')[0]}` : pushName || 'Você';
          const winMsg =
            `🎉 *PARABÉNS! VOCÊS COMPLETARAM A FORCA!* 🏆\n\n` +
            `👤 *Letra final acertada por:* ${userTag}\n` +
            `🎯 *Palavra completa:* *${game.word.palavra}*\n` +
            `💡 *Dica:* _${game.word.dica}_\n\n` +
            `⚡ *Bônus:* +50 XP adicionados ao seu perfil!\n` +
            `🕹️ _Para jogar novamente, digite \`${prefix}forca\`_`;

          if (userId) {
            await sock.sendTextWithMentions(id_chat, winMsg, [userId]);
          } else {
            await sock.replyText(id_chat, winMsg, message);
          }
          return { status: true };
        }

        const masked = renderMaskedWord(game.word.palavra, game.guessedLetters);
        const erros = game.wrongGuesses.size;
        const vidasRestantes = game.maxErrors - erros;

        const msg =
          `✅ *Boa! A letra "${letter}" ESTÁ na palavra!* 🎯\n\n` +
          `\`\`\`${forcaStages[erros]}\`\`\`\n\n` +
          `🎯 *Palavra:* \`${masked}\`\n` +
          `💡 *Dica:* _${game.word.dica}_\n` +
          `❤️ *Vidas restantes:* ${vidasRestantes}`;

        await sock.replyText(id_chat, msg, message);
        return { status: true };
      } else {
        // ERROU A LETRA: Perde 1 vida
        game.wrongGuesses.add(letter);
        const erros = game.wrongGuesses.size;

        if (erros >= game.maxErrors) {
          if (game.timer) clearTimeout(game.timer);
          const revelada = game.word.palavra;
          activeForcas.delete(id_chat);

          const gameOverMsg =
            `😵 *ENFORCADO! O BONECO MORREU!* 💀\n\n` +
            `\`\`\`${forcaStages[6]}\`\`\`\n\n` +
            `🎯 *A palavra secreta era:* *${revelada}*\n` +
            `💡 *Dica:* _${game.word.dica}_\n\n` +
            `🕹️ _Não desanime! Digite \`${prefix}forca\` para tentar de novo._`;

          await sock.replyText(id_chat, gameOverMsg, message);
          return { status: false };
        }

        const masked = renderMaskedWord(game.word.palavra, game.guessedLetters);
        const vidasRestantes = game.maxErrors - erros;

        const msg =
          `❌ *A letra "${letter}" NÃO está na palavra!* 🩸\n\n` +
          `\`\`\`${forcaStages[erros]}\`\`\`\n\n` +
          `🎯 *Palavra:* \`${masked}\`\n` +
          `💡 *Dica:* _${game.word.dica}_\n` +
          `🚫 *Erros (${erros}/${game.maxErrors}):* ${Array.from(game.wrongGuesses).join(', ')}\n` +
          `❤️ *Vidas restantes:* ${vidasRestantes}\n` +
          `💡 _Achou difícil? Digite \`${prefix}forca pular\` para trocar!_`;

        await sock.replyText(id_chat, msg, message);
        return { status: false };
      }
    }

    // 5. AÇÃO: Sem argumentos -> Alerta se já houver um jogo ativo
    if (game) {
      const masked = renderMaskedWord(game.word.palavra, game.guessedLetters);
      const erros = game.wrongGuesses.size;
      const vidasRestantes = game.maxErrors - erros;

      const alertMsg =
        `⚠️ *JÁ EXISTE UM JOGO DA FORCA EM ANDAMENTO NESTE GRUPO!* ⚠️\n\n` +
        `\`\`\`${forcaStages[erros]}\`\`\`\n\n` +
        `🎯 *Palavra:* \`${masked}\`\n` +
        `💡 *Dica:* _${game.word.dica}_\n` +
        `❤️ *Vidas restantes:* ${vidasRestantes} de ${game.maxErrors}\n` +
        `🚫 *Letras erradas:* ${Array.from(game.wrongGuesses).join(', ') || 'Nenhuma'}\n\n` +
        `👉 *Como jogar na partida atual:*\n` +
        `• Chute uma letra: *\`${prefix}forca <letra>\`* (ex: *\`${prefix}forca a\`*)\n` +
        `• Chute a palavra inteira: *\`${prefix}forca <palavra>\`*\n` +
        `⏭️ *Se acharem difícil:* Digite *\`${prefix}forca pular\`* para vir outra palavra!\n` +
        `🏳️ Para desistir e encerrar: *\`${prefix}forca desistir\`*`;

      await sock.replyText(id_chat, alertMsg, message);
      return { status: false };
    }

    // 6. AÇÃO: Iniciar novo jogo da forca
    await startForcaGame(sock, id_chat, message, prefix, userId, pushName || '');
    return { status: true };
  },
};

export default command;
