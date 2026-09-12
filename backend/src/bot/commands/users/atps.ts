import * as types from '../../../types/BaileysTypes/index.js';
import { createCanvas, CanvasRenderingContext2D, registerFont, loadImage } from 'canvas';
import emojiRegex from 'emoji-regex';
import path from 'path';
import fs from 'fs';
import { tmpdir } from 'os';
import ffmpeg from 'fluent-ffmpeg';
import twemoji from 'twemoji';

import { ISocket } from '../../../types/MyTypes/index.js';
import { removeWhatsAppFormatting, commandErrorMsg } from '../../../utils/utils.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as userController from '../../controllers/UserController.js';
import { createNameSticker } from '../../api/sticker.js';

const regexEmoji = emojiRegex();

registerFont(path.resolve(process.cwd(), 'src/fonts/impact.ttf'), { family: 'impact' });

const emojiCache = new Map<string, any>();

const loadEmoji = async (char: string) => {
  if (emojiCache.has(char)) {
    return emojiCache.get(char);
  }
  const codePoint = twemoji.convert.toCodePoint(char);
  if (codePoint.length > 4) {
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

const textoParaWebp = async (texto: string): Promise<Buffer> => {
  const tempDir = path.join(tmpdir(), `atps_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    const canvas = createCanvas(512, 512);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

    // Cores vibrantes em ciclo neon/arco-íris
    const colors = [
      '#FF1744', // Vermelho vivo
      '#FF9100', // Laranja vibrante
      '#FFEA00', // Amarelo
      '#00E676', // Verde neon
      '#00E5FF', // Ciano
      '#2979FF', // Azul vibrante
      '#D500F9', // Roxo / Magenta
    ];

    const words = texto.trim().split(/\s+/);
    let fontSize = 110;
    const minFontSize = 24;
    const margin = 28;
    const letterSpacing = 2;

    let textFits = false;
    let lines: string[] = [];

    // Ajusta o tamanho da fonte para caber no 512x512
    while (!textFits && fontSize >= minFontSize) {
      ctx.font = `${fontSize}px 'impact'`;
      lines = [];
      let currentLine = '';

      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        const testWidth = ctx.measureText(testLine).width;

        if (testWidth > canvas.width - margin * 2 && currentLine) {
          lines.push(currentLine.trim());
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }

      if (currentLine) {
        lines.push(currentLine.trim());
      }

      const totalTextHeight = lines.length * (fontSize * 1.18);
      if (totalTextHeight <= canvas.height - margin * 2 && lines.length <= 4) {
        textFits = true;
      } else {
        fontSize -= 2;
      }
    }

    const lineHeight = fontSize * 1.18;
    const startY = (canvas.height - lines.length * lineHeight) / 2;

    // Pré-carrega todos os emojis presentes no texto uma única vez
    const allChars = [...texto];
    for (const char of allChars) {
      if (regexEmoji.test(char) && !emojiCache.has(char)) {
        await loadEmoji(char);
      }
    }

    // Renderiza cada frame com transparência 100% limpa (RGBA sem artefatos de GIF)
    for (let frameIndex = 0; frameIndex < colors.length; frameIndex++) {
      const color = colors[frameIndex];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `${fontSize}px 'impact'`;
      ctx.fillStyle = color;
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 2;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.11));

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineY = startY + i * lineHeight;

        // Calcula largura da linha com emojis
        let lineWidth = 0;
        const chars = [...line];
        for (const char of chars) {
          if (regexEmoji.test(char)) {
            lineWidth += fontSize;
          } else {
            lineWidth += ctx.measureText(char).width + letterSpacing;
          }
        }

        let x = Math.round((canvas.width - lineWidth) / 2);

        for (const char of chars) {
          if (regexEmoji.test(char)) {
            const emojiImage = emojiCache.get(char);
            if (emojiImage) {
              ctx.drawImage(emojiImage, x, lineY, fontSize, fontSize);
              x += fontSize;
              continue;
            }
          }

          const charWidth = ctx.measureText(char).width;
          ctx.strokeText(char, x, lineY);
          ctx.fillText(char, x, lineY);
          x += charWidth + letterSpacing;
        }
      }

      const framePath = path.join(tempDir, `frame_${frameIndex}.png`);
      fs.writeFileSync(framePath, canvas.toBuffer('image/png'));
    }

    // Converte os PNGs com canal Alpha nativo diretamente para WebP animado via FFmpeg
    // Isso elimina 100% o problema de borda branca/fringe do GIFEncoder
    const outputWebp = path.join(tempDir, 'animated.webp');
    await new Promise<void>((resolve, reject) => {
      ffmpeg()
        .input(path.join(tempDir, 'frame_%d.png'))
        .inputOptions(['-framerate 7'])
        .outputOptions([
          '-vcodec libwebp',
          '-filter:v fps=fps=7',
          '-lossless 0',
          '-compression_level 4',
          '-q:v 75',
          '-loop 0',
          '-preset default',
          '-an',
          '-vsync 0',
          '-s 512:512',
        ])
        .save(outputWebp)
        .on('end', () => resolve())
        .on('error', (err) => reject(err));
    });

    const finalBuffer = fs.readFileSync(outputWebp);
    return finalBuffer;
  } finally {
    // Limpeza garantida da pasta temporária e frames
    try {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    } catch (e) {
      // ignora erro de limpeza
    }
  }
};

const command: Command = {
  name: 'atps',
  description: 'Cria uma figurinha de texto animado com cores vibrantes e fundo 100% transparente.',
  category: 'users',
  minType: 'premium',
  aliases: ['atps', 'attp'],
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ) => {
    const { id_chat, command: cmd, textReceived, sender } = messageContent;
    try {
      const pack: string | null = await userController.getPack(sender!);
      const author: string | null = await userController.getAuthor(sender!);
      const { author_sticker, pack_sticker } = dataBot;

      if (!args.length) {
        await sock.sendText(id_chat, commandErrorMsg(cmd!));
        return;
      }

      const textClean = removeWhatsAppFormatting(textReceived);
      await sock.sendReact(message.key, '🕒', id_chat);
      await sock.sendText(id_chat, textMessage.figurinhas.atps.msgs.espera);

      const imageBuffer = await textoParaWebp(textClean);

      const { resultado: resultadoTps } = await createNameSticker(imageBuffer, {
        pack: pack ? pack.trim() : pack_sticker?.trim(),
        autor: author ? author.trim() : author_sticker?.trim(),
        fps: 7,
      });

      await sock.sendSticker(id_chat, resultadoTps);
      await sock.sendReact(message.key, '✅', id_chat);
    } catch (error: any) {
      console.error('Erro no comando atps:', error);
      await sock.sendReact(message.key, '❌', id_chat);
      await sock.sendText(id_chat, commandErrorMsg(cmd));
    }
  },
};

export default command;
