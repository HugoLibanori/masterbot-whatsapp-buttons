import * as types from '../../../types/BaileysTypes/index.js';
import { createCanvas, CanvasRenderingContext2D, registerFont, loadImage } from 'canvas';
import twemoji from 'twemoji';
import emojiRegex from 'emoji-regex';
import path from 'path';

import { ISocket } from '../../../types/MyTypes/index.js';
import { removeWhatsAppFormatting, commandErrorMsg } from '../../../utils/utils.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as userController from '../../controllers/UserController.js';
import { createNameSticker } from '../../api/sticker.js';

registerFont(path.resolve(process.cwd(), 'src/fonts/impact.ttf'), { family: 'Impact' });

const emojiCache = new Map<string, any>();

const loadEmoji = async (char: string) => {
  if (emojiCache.has(char)) {
    return emojiCache.get(char);
  }
  const codePoint = twemoji.convert.toCodePoint(char);
  if (codePoint && codePoint.length >= 2) {
    try {
      const url = `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/${codePoint}.png`;
      const image = await loadImage(url);
      emojiCache.set(char, image);
      return image;
    } catch (error: any) {
      emojiCache.set(char, null);
      return null;
    }
  }
  return null;
};

interface Token {
  type: 'text' | 'emoji';
  value: string;
}

function tokenizeLine(line: string): Token[] {
  const r = emojiRegex();
  const tokens: Token[] = [];
  let lastIndex = 0;
  let match;
  while ((match = r.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: line.substring(lastIndex, match.index) });
    }
    tokens.push({ type: 'emoji', value: match[0] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < line.length) {
    tokens.push({ type: 'text', value: line.substring(lastIndex) });
  }
  return tokens;
}

function measureLineTokens(ctx: CanvasRenderingContext2D, tokens: Token[], fontSize: number): number {
  let width = 0;
  for (const token of tokens) {
    if (token.type === 'emoji') {
      width += fontSize;
    } else {
      width += ctx.measureText(token.value).width;
    }
  }
  return width;
}

const textoParaFoto = async (texto: string): Promise<Buffer> => {
  const canvas = createCanvas(512, 512);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

  const maxWidth = 512 * 0.90;
  const maxHeight = 512 * 0.86;

  let fontSize = 130;
  const minFontSize = 24;
  let lines: string[] = [];
  let lineHeight = 0;

  const words = texto.trim().split(/\s+/);

  // Calcula o tamanho de fonte ideal de forma dinâmica
  while (fontSize >= minFontSize) {
    ctx.font = `${fontSize}px Impact`;
    lines = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const tokens = tokenizeLine(testLine.toUpperCase());
      const testLineWidth = measureLineTokens(ctx, tokens, fontSize);

      if (testLineWidth > maxWidth && currentLine) {
        lines.push(currentLine.toUpperCase());
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) {
      lines.push(currentLine.toUpperCase());
    }

    lineHeight = fontSize * 1.15;
    const totalHeight = lines.length * lineHeight;

    const anyLineOverflow = lines.some((l) => {
      const tokens = tokenizeLine(l);
      return measureLineTokens(ctx, tokens, fontSize) > maxWidth;
    });

    if (totalHeight <= maxHeight && !anyLineOverflow && lines.length <= 5) {
      break;
    }
    fontSize -= 2;
  }

  // Pré-carrega todos os emojis encontrados no texto
  const allTokens = tokenizeLine(texto);
  for (const t of allTokens) {
    if (t.type === 'emoji' && !emojiCache.has(t.value)) {
      await loadEmoji(t.value);
    }
  }

  ctx.clearRect(0, 0, 512, 512);
  ctx.font = `${fontSize}px Impact`;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.11));
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2;
  ctx.textBaseline = 'top';

  const totalHeight = lines.length * lineHeight;
  const startY = Math.round((512 - totalHeight) / 2);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineY = startY + i * lineHeight;
    const tokens = tokenizeLine(line);

    // Se a linha só tem texto normal, desenha direto com alinhamento centralizado
    const hasEmoji = tokens.some((t) => t.type === 'emoji');
    if (!hasEmoji) {
      ctx.textAlign = 'center';
      ctx.strokeText(line, 256, lineY);
      ctx.fillText(line, 256, lineY);
    } else {
      // Se tem emoji, calcula largura exata e desenha token a token centralizado
      const lineWidth = measureLineTokens(ctx, tokens, fontSize);
      let x = Math.round((512 - lineWidth) / 2);
      ctx.textAlign = 'left';

      for (const token of tokens) {
        if (token.type === 'emoji') {
          const emojiImg = emojiCache.get(token.value);
          if (emojiImg) {
            ctx.drawImage(emojiImg, x, lineY, fontSize, fontSize);
            x += fontSize;
            continue;
          }
        }
        ctx.strokeText(token.value, x, lineY);
        ctx.fillText(token.value, x, lineY);
        x += ctx.measureText(token.value).width;
      }
    }
  }

  return canvas.toBuffer('image/png');
};

const command: Command = {
  name: 'tps',
  description: 'Cria uma figurinha de texto estático com visual profissional e centralizado.',
  category: 'users',
  minType: 'premium',
  aliases: ['tps', 'ttp'],
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ) => {
    const { id_chat, command: cmd, textReceived, sender } = messageContent;
    const pack: string | null = await userController.getPack(sender!);
    const author: string | null = await userController.getAuthor(sender!);
    const { author_sticker, pack_sticker } = dataBot;

    if (!args.length) {
      await sock.sendText(id_chat, commandErrorMsg(cmd));
      return;
    }

    try {
      const textClean = removeWhatsAppFormatting(textReceived);
      await sock.sendReact(message.key, '🕒', id_chat);
      await sock.sendText(id_chat!, textMessage.figurinhas.tps.msgs.espera);

      const imageBuffer = await textoParaFoto(textClean);

      const { resultado: resultadoTps } = await createNameSticker(imageBuffer, {
        pack: pack ? pack.trim() : pack_sticker?.trim(),
        autor: author ? author.trim() : author_sticker?.trim(),
      });

      await sock.sendSticker(id_chat, resultadoTps);
      await sock.sendReact(message.key, '✅', id_chat);
    } catch (error: any) {
      console.error('Erro no comando tps:', error);
      await sock.sendReact(message.key, '❌', id_chat);
      await sock.sendText(id_chat, `[❗] Ocorreu um erro ao gerar o sticker: ${error.message || error}`);
    }
  },
};

export default command;
