import * as types from '../../../types/BaileysTypes/index.js';
import { createCanvas, loadImage, registerFont } from 'canvas';
import ffmpeg from 'fluent-ffmpeg';
import { tmpdir } from 'os';
import { join } from 'path';
import path from 'path';
import fs from 'fs';

import { MessageContent, Command, Bot, Resposta } from '../../../interfaces/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { typeMessages } from '../../messages/contentMessage.js';
import { commandErrorMsg, getPathTemp, downloadMediaSafe, unwrapMessage } from '../../../utils/utils.js';
import * as userController from '../../controllers/UserController.js';
import { createNameSticker } from '../../api/sticker.js';
import { AiService } from '../../../services/AiService.js';

registerFont(path.resolve(process.cwd(), 'src/fonts/impact.ttf'), { family: 'Impact' });

function wrapText(ctx: any, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const testWidth = ctx.measureText(testLine).width;
    if (testWidth > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

function calculateOptimalFont(
  ctx: any,
  text: string,
  canvasWidth: number,
  canvasHeight: number,
) {
  if (!text) return { fontSize: 30, lines: [] as string[], lineHeight: 0 };

  const maxWidth = canvasWidth * 0.90;
  const maxHeight = canvasHeight * 0.17; // máximo 17% da altura da tela

  // Começa com uma fonte grande e impactante (~11% da largura da imagem)
  let fontSize = Math.round(canvasWidth * 0.11);
  const minFontSize = Math.max(16, Math.round(canvasWidth * 0.035));

  while (fontSize >= minFontSize) {
    ctx.font = `${fontSize}px Impact`;

    // 1. Testa se a frase cabe inteira em 1 linha só
    const singleWidth = ctx.measureText(text.toUpperCase()).width;
    if (singleWidth <= maxWidth && fontSize * 1.15 <= maxHeight) {
      return {
        fontSize,
        lines: [text.toUpperCase()],
        lineHeight: fontSize * 1.12,
      };
    }

    // 2. Se não couber em 1 linha, testa quebrando em 2 linhas
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let currentLine = '';
    for (const w of words) {
      const testLine = currentLine ? `${currentLine} ${w}` : w;
      if (ctx.measureText(testLine.toUpperCase()).width > maxWidth && currentLine) {
        lines.push(currentLine.toUpperCase());
        currentLine = w;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine.toUpperCase());

    const totalHeight = lines.length * (fontSize * 1.12);
    const anyWordOverflow = lines.some((l) => ctx.measureText(l).width > maxWidth);

    // Permite no máximo 2 linhas para nunca invadir o meio da foto
    if (totalHeight <= maxHeight && !anyWordOverflow && lines.length <= 2) {
      return {
        fontSize,
        lines,
        lineHeight: fontSize * 1.12,
      };
    }

    fontSize -= 2;
  }

  // Fallback seguro caso o texto seja gigante
  ctx.font = `${minFontSize}px Impact`;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';
  for (const w of words) {
    const testLine = currentLine ? `${currentLine} ${w}` : w;
    if (ctx.measureText(testLine.toUpperCase()).width > maxWidth && currentLine) {
      lines.push(currentLine.toUpperCase());
      currentLine = w;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine.toUpperCase());

  return {
    fontSize: minFontSize,
    lines,
    lineHeight: minFontSize * 1.12,
  };
}

async function addTextToImage(
  imageBuffer: Buffer,
  topText: string,
  bottomText: string,
): Promise<Resposta> {
  const image = await loadImage(imageBuffer);
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');

  ctx.drawImage(image, 0, 0);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  if (topText) {
    const topResult = calculateOptimalFont(ctx, topText, image.width, image.height);
    const strokeWidth = Math.max(2, Math.round(topResult.fontSize * 0.11));
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#FFFFFF';
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 2;
    ctx.font = `${topResult.fontSize}px Impact`;

    // Posiciona no topo, respeitando margem mínima
    const startY = Math.max(6, Math.round(image.height * 0.02));
    for (let i = 0; i < topResult.lines.length; i++) {
      const lineY = startY + i * topResult.lineHeight;
      ctx.strokeText(topResult.lines[i], image.width / 2, lineY);
      ctx.fillText(topResult.lines[i], image.width / 2, lineY);
    }
  }

  if (bottomText) {
    const bottomResult = calculateOptimalFont(ctx, bottomText, image.width, image.height);
    const strokeWidth = Math.max(2, Math.round(bottomResult.fontSize * 0.11));
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#FFFFFF';
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 2;
    ctx.font = `${bottomResult.fontSize}px Impact`;

    // Posiciona na base, acima do rodapé
    const totalHeight = bottomResult.lines.length * bottomResult.lineHeight;
    const startY = image.height - Math.max(8, Math.round(image.height * 0.02)) - totalHeight;

    for (let i = 0; i < bottomResult.lines.length; i++) {
      const lineY = startY + i * bottomResult.lineHeight;
      ctx.strokeText(bottomResult.lines[i], image.width / 2, lineY);
      ctx.fillText(bottomResult.lines[i], image.width / 2, lineY);
    }
  }

  return { resultado: canvas.toBuffer('image/png') };
}

function calculateFontSizeVideo(videoWidth: number, text: string) {
  let fontSize = 50;
  const minFontSize = 14;
  const textLength = text.length;

  while (fontSize > minFontSize) {
    if (textLength * (fontSize * 0.6) <= videoWidth * 0.9) {
      break;
    }
    fontSize -= 2;
  }
  return Math.max(minFontSize, fontSize);
}

function addTextToVideo(
  videoBuffer: Buffer,
  topText: string,
  bottomText: string,
  outputPath: string,
): Promise<Resposta> {
  return new Promise((resolve, reject) => {
    const tmpVideoPath = join(tmpdir(), `${Date.now()}_input.mp4`);
    fs.writeFileSync(tmpVideoPath, videoBuffer);

    const resposta: Resposta = {};
    const fontPath = path.resolve(process.cwd(), 'src/fonts/impact.ttf');

    ffmpeg.ffprobe(tmpVideoPath, (err, metadata) => {
      if (err) {
        return reject(`Error processing video: ${err.message}`);
      }

      const videoWidth = metadata.streams[0]?.width || 512;
      const videoFilters: string[] = [];

      if (topText) {
        const topFontSize = calculateFontSizeVideo(videoWidth, topText);
        const cleanTop = topText.replace(/'/g, "'\\\\''");
        videoFilters.push(
          `drawtext=text='${cleanTop}':fontsize=${topFontSize}:fontfile=${fontPath
            .replace('C:', '')
            .replaceAll('\\', '/')}:fontcolor=white:borderw=3:bordercolor=black:x=(w-text_w)/2:y=15`,
        );
      }

      if (bottomText) {
        const bottomFontSize = calculateFontSizeVideo(videoWidth, bottomText);
        const cleanBottom = bottomText.replace(/'/g, "'\\\\''");
        videoFilters.push(
          `drawtext=text='${cleanBottom}':fontsize=${bottomFontSize}:fontfile=${fontPath
            .replace('C:', '')
            .replaceAll('\\', '/')}:fontcolor=white:borderw=3:bordercolor=black:x=(w-text_w)/2:y=h-th-15`,
        );
      }

      ffmpeg(tmpVideoPath)
        .inputOptions('-t 10')
        .videoFilter(videoFilters)
        .output(outputPath)
        .on('error', function (errorErr) {
          if (fs.existsSync(tmpVideoPath)) fs.unlinkSync(tmpVideoPath);
          reject(`Error processing video: ${errorErr.message}`);
        })
        .on('end', function () {
          resposta.resultado = fs.readFileSync(outputPath);
          if (fs.existsSync(tmpVideoPath)) fs.unlinkSync(tmpVideoPath);
          resolve(resposta);
        })
        .run();
    });
  });
}

function parseMemeTexts(rawText: string): { topText: string; bottomText: string } {
  const text = (rawText || '').trim();
  if (!text) return { topText: '', bottomText: '' };

  let separator = '';
  if (text.includes('|')) separator = '|';
  else if (text.includes(';')) separator = ';';
  else if (text.includes(',')) separator = ',';

  if (separator) {
    const parts = text.split(separator);
    const topText = parts[0].trim();
    const bottomText = parts.slice(1).join(separator).trim();
    return { topText, bottomText };
  }

  if (text.startsWith('-') || text.startsWith('_')) {
    return { topText: '', bottomText: text.substring(1).trim() };
  }
  if (text.endsWith('-') || text.endsWith('_')) {
    return { topText: text.slice(0, -1).trim(), bottomText: '' };
  }

  return { topText: '', bottomText: text };
}

const command: Command = {
  name: 'smeme',
  description: 'Gera memes em figurinhas ou imagens com texto personalizado ou gerado por IA (Gemini).',
  category: 'users',
  aliases: ['smeme', 'meme', 'smemeia', 'memeia'],
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ) => {
    const { id_chat, command: cmdName, textReceived, quotedMsg, contentQuotedMsg, type, media, sender } =
      messageContent;
    const { seconds, mimetype } = { ...media };

    const { author_sticker, pack_sticker } = dataBot;
    const pack: string | null = await userController.getPack(sender!);
    const author: string | null = await userController.getAuthor(sender!);

    const isOutputImage = cmdName.toLowerCase() === 'meme' || cmdName.toLowerCase() === 'memeia';
    const isAiMode =
      cmdName.toLowerCase() === 'smemeia' ||
      cmdName.toLowerCase() === 'memeia' ||
      args[0]?.toLowerCase() === 'ia' ||
      args[0]?.toLowerCase() === 'ai';

    const dataMsg = {
      type: quotedMsg ? contentQuotedMsg?.type : type,
      message: quotedMsg ? (contentQuotedMsg?.message ?? message) : message,
      seconds: quotedMsg ? contentQuotedMsg?.seconds : seconds,
      mimetype: quotedMsg ? contentQuotedMsg?.mimetype : mimetype,
    };

    try {
      let isImageMedia = dataMsg.type === typeMessages.IMAGE || dataMsg.type === 'imageMessage';
      let isVideoMedia = dataMsg.type === typeMessages.VIDEO || dataMsg.type === 'videoMessage';

      if (!isImageMedia && !isVideoMedia) {
        const inner = unwrapMessage(dataMsg.message?.message || dataMsg.message);
        if (inner?.imageMessage) {
          dataMsg.type = typeMessages.IMAGE;
          isImageMedia = true;
        } else if (inner?.videoMessage) {
          dataMsg.type = typeMessages.VIDEO;
          isVideoMedia = true;
        }
      }

      if (!isImageMedia && !isVideoMedia) {
        const syntaxGuide =
          `🤖 *Como usar o gerador de memes:*\n\n` +
          `🖼️ *Manual (Figurinha):*\n` +
          `• \`!smeme Texto de Cima | Texto de Baixo\`\n` +
          `• \`!smeme | Só o texto de baixo\`\n` +
          `• \`!smeme Só o texto de cima |\`\n\n` +
          `📸 *Manual (Foto/Imagem HD):*\n` +
          `• \`!meme Texto de Cima | Texto de Baixo\`\n\n` +
          `🧠 *IA (Gemini cria o meme sozinho):*\n` +
          `• \`!smeme ia\` (Figurinha com meme criado pela IA)\n` +
          `• \`!smeme ia tema\` (ex: \`!smeme ia segunda-feira\`)\n` +
          `• \`!memeia\` (Imagem HD com meme criado pela IA)\n\n` +
          `👉 *Envie ou responda a uma imagem/vídeo com o comando!*`;
        await sock.sendText(id_chat!, syntaxGuide);
        return;
      }

      if (!isAiMode && !args.length) {
        await sock.sendText(
          id_chat!,
          `[❗] Digite o texto do meme. Exemplo:\n*!${cmdName} Texto Cima | Texto Baixo*\nOu use *!${cmdName} ia* para o Gemini criar o meme sozinho!`,
        );
        return;
      }

      let topText = '';
      let bottomText = '';

      const isImage = isImageMedia || dataMsg.mimetype === 'image/jpeg' || dataMsg.mimetype === 'image/png';
      const bufferSticker = await downloadMediaSafe(dataMsg.message, dataMsg.type);

      if (isAiMode) {
        await sock.sendReact(message.key, '🧠', id_chat);

        const customTheme =
          args[0]?.toLowerCase() === 'ia' || args[0]?.toLowerCase() === 'ai'
            ? args.slice(1).join(' ').trim()
            : args.join(' ').trim();

        const temaMsg = customTheme ? ` sobre "${customTheme}"` : '';
        await sock.sendText(
          id_chat,
          `🤖 Analisando a imagem com Gemini para criar um meme hilário${temaMsg}...`,
        );

        const aiPrompt =
          `Você é o mestre dos memes mais engraçados e virais da internet brasileira.\n` +
          `Olhe com muita atenção para a expressão facial, pose, ambiente ou situação desta imagem.\n` +
          `Crie um meme clássico, sarcástico e muito engraçado${customTheme ? ` com foco no tema: "${customTheme}"` : ''}.\n` +
          `Retorne ESTRITAMENTE duas linhas neste formato exato:\n` +
          `CIMA: [texto de cima]\n` +
          `BAIXO: [texto de baixo]\n` +
          `Regras:\n` +
          `- Crie frases concisas e engraçadas (cerca de 3 a 6 palavras) com grande impacto de meme clássico.\n` +
          `- Use linguagem natural brasileira e gírias populares atuais.\n` +
          `- Não use aspas, nem markdown (*), nem introduções, nem emojis no texto das legendas.`;

        try {
          const aiResponse = await AiService.askAi(aiPrompt, {
            imageBuffer: bufferSticker,
            imageMimeType: dataMsg.mimetype || 'image/jpeg',
            dataBot,
          });

          const lines = aiResponse
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);

          for (const line of lines) {
            if (/^cima\s*:/i.test(line)) {
              topText = line.replace(/^cima\s*:/i, '').trim();
            } else if (/^baixo\s*:/i.test(line)) {
              bottomText = line.replace(/^baixo\s*:/i, '').trim();
            }
          }

          if (!topText && !bottomText) {
            if (lines.length >= 2) {
              topText = lines[0];
              bottomText = lines[1];
            } else {
              bottomText = lines[0] || 'QUANDO A IA TENTA GERAR MEME';
            }
          }
        } catch (aiErr: any) {
          console.error('Erro na IA ao gerar legenda de meme:', aiErr);
          await sock.sendText(
            id_chat,
            `[❗] O Gemini não conseguiu analisar a imagem no momento. Usando legenda padrão.`,
          );
          topText = 'QUANDO A IA FALHA';
          bottomText = 'MAS O MEME CONTINUA';
        }
      } else {
        const parsed = parseMemeTexts(textReceived || '');
        topText = parsed.topText;
        bottomText = parsed.bottomText;
      }

      await sock.sendReact(message.key, '🎨', id_chat);

      const outputPath = getPathTemp('mp4');
      const bufferMeme = isImage
        ? await addTextToImage(bufferSticker, topText, bottomText)
        : await addTextToVideo(bufferSticker, topText, bottomText, outputPath);

      if (isOutputImage) {
        const legenda = `🎭 *Meme gerado:*\n${topText ? `*Top:* ${topText}\n` : ''}${
          bottomText ? `*Bottom:* ${bottomText}` : ''
        }`;
        await sock.replyFileBuffer(
          typeMessages.IMAGE,
          id_chat,
          bufferMeme.resultado!,
          legenda,
          message,
          'image/jpeg',
        );
      } else {
        const { resultado: resultadoSticker } = await createNameSticker(bufferMeme.resultado!, {
          pack: pack ? pack.trim() : pack_sticker?.trim(),
          autor: author ? author.trim() : author_sticker?.trim(),
        });
        await sock.sendSticker(id_chat, resultadoSticker);
      }

      await sock.sendReact(message.key, '✅', id_chat);
    } catch (error: any) {
      console.error('Erro no comando smeme/meme:', error);
      await sock.sendReact(message.key, '❌', id_chat);
      await sock.sendText(id_chat, `[❗] Ocorreu um erro ao gerar seu meme: ${error.message || error}`);
    }
  },
};

export default command;
