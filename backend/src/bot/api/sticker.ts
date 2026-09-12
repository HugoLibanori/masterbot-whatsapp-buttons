import fs from 'fs';
import ffmpeg from 'fluent-ffmpeg';
import sharp from 'sharp';
import crypto from 'node:crypto';
import webp from 'node-webpmux';
import { fileTypeFromBuffer } from 'file-type';
import Jimp from 'jimp';
import getEmojiMixUrl, { checkSupported } from 'emoji-mixer';
import axios from 'axios';
import { exec } from 'child_process';
import { removeBackgroundFromImageBase64, RemoveBgResult } from 'remove.bg';

import { getPathTemp } from '../../utils/utils.js';
import { Resposta, Bot } from '../../interfaces/index.js';
import { BotData } from '../../configs/configBot/BotData.js';

export const StickerTipos = {
  CIRCULO: 'circulo',
  PADRAO: 'padrao',
};

export const createNameSticker = async (
  bufferMidia: Buffer,
  { pack = 'M@ste® Bot', autor = 'M@ste® Bot Stickers', fps = 9, tipo = 'padrao' },
): Promise<{ resultado: Buffer; erro?: string }> => {
  try {
    const bufferSticker = await createSticker(bufferMidia, {
      pack,
      autor,
      fps,
      tipo,
    });

    return { resultado: bufferSticker };
  } catch (err: any) {
    console.log(`API criarSticker - ${err.message}`);
    throw { erro: 'Houve um erro na criação de sticker.' };
  }
};

export const convertionWebP = (
  buffer: Buffer,
  midiaAnimada: boolean,
  fps: number,
  tipo: string,
): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    (async () => {
      try {
        let caminhoEntrada: string;
        let opcoesFfmpeg;
        const caminhoSaida = getPathTemp('webp');

        if (midiaAnimada && tipo === 'quadrado') {
          const pathVideoCortado = getPathTemp('mp4');
          fs.writeFileSync(pathVideoCortado, buffer);
          caminhoEntrada = await cropVideo(pathVideoCortado);
          opcoesFfmpeg = [
            '-vcodec',
            'libwebp',
            '-vf',
            // eslint-disable-next-line no-useless-escape
            `scale=\'iw*min(200/iw\,200/ih)\':\'ih*min(200/iw\,200/ih)\',format=rgba,pad=200:200:\'(200-iw)/2\':\'(200-ih)/2\':\'#00000000\',setsar=1,fps=${fps}`,
            '-loop',
            '0',
            '-ss',
            '00:00:00.0',
            '-t',
            '00:00:10.0',
            '-preset',
            'default',
            '-an',
            '-vsync',
            '0',
            '-s',
            '512:512',
            '-quality',
            '50', // Reduzindo ainda mais a qualidade
            '-b:v',
            '400K', // Reduzindo a taxa de bits
            '-compression_level',
            '6', // Máximo nível de compressão
            '-fs',
            '1000000',
          ];
        } else if (midiaAnimada) {
          caminhoEntrada = getPathTemp('mp4');
          opcoesFfmpeg = [
            '-vcodec',
            'libwebp',
            '-vf',
            // eslint-disable-next-line no-useless-escape
            `scale=\'iw*min(200/iw\,200/ih)\':\'ih*min(200/iw\,200/ih)\',format=rgba,pad=200:200:\'(200-iw)/2\':\'(200-ih)/2\':\'#00000000\',setsar=1,fps=${fps}`,
            '-loop',
            '0',
            '-ss',
            '00:00:00.0',
            '-t',
            '00:00:10.0',
            '-preset',
            'default',
            '-an',
            '-vsync',
            '0',
            '-s',
            '512:512',
            '-quality',
            '50', // Reduzindo ainda mais a qualidade
            '-b:v',
            '400K', // Reduzindo a taxa de bits
            '-compression_level',
            '6', // Máximo nível de compressão
            '-fs',
            '1000000',
          ];
          fs.writeFileSync(caminhoEntrada, buffer);
        } else {
          caminhoEntrada = getPathTemp('png');
          buffer = await convertWebpToPng(buffer);
          buffer = await editImage(buffer, tipo);
          opcoesFfmpeg = ['-vcodec libwebp', '-loop 0', '-lossless 1', '-q:v 100'];
          fs.writeFileSync(caminhoEntrada, buffer);
        }

        ffmpeg(caminhoEntrada)
          .outputOptions(opcoesFfmpeg)
          .save(caminhoSaida)
          .on('end', async () => {
            const buffer = fs.readFileSync(caminhoSaida);
            if (fs.existsSync(caminhoSaida)) fs.unlinkSync(caminhoSaida);
            if (fs.existsSync(caminhoEntrada)) fs.unlinkSync(caminhoEntrada);
            resolve(buffer);
          })
          .on('error', async (err) => {
            if (fs.existsSync(caminhoEntrada)) fs.unlinkSync(caminhoEntrada);
            console.log(err);
            reject(err);
          });
      } catch (err) {
        reject(err);
      }
    })();
  });
};

export const createSticker = async (
  buffer: Buffer,
  { autor = 'M@ste® Bot', pack = 'M@ste® Bot Stickers', fps = 9, tipo = 'padrao' },
) => {
  const file = await fileTypeFromBuffer(buffer);

  if (file) {
    const { mime } = file;
    if (mime !== 'image/webp') {
      const midiaVideo = mime.startsWith('video');
      const midiaAnimada = midiaVideo || mime.includes('gif');
      const bufferWebp = await convertionWebP(buffer, midiaAnimada, fps, tipo);
      return await addExif(bufferWebp, pack, autor);
    }
    return await addExif(buffer, pack, autor);
  }
};

export const convertWebpToPng = async (buffer: Buffer): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    sharp(buffer)
      .png()
      .toBuffer()
      .then((pnggBuffer) => {
        resolve(pnggBuffer);
      })
      .catch((err) => {
        reject(err);
        console.error('Erro ao converter para PNG:', err);
      });
  });
};

export async function addExif(buffer: Buffer, pack: string, autor: string) {
  const img = new webp.Image();
  const stickerPackId = crypto.randomBytes(32).toString('hex');
  const json = {
    'sticker-pack-id': stickerPackId,
    'sticker-pack-name': pack,
    'sticker-pack-publisher': autor,
  };
  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8');
  const exif = Buffer.concat([exifAttr, jsonBuffer]);
  exif.writeUIntLE(jsonBuffer.length, 14, 4);
  await img.load(buffer);
  img.exif = exif;
  return await img.save(null);
}

export const cropVideo = (caminho: string): Promise<string> => {
  const output = getPathTemp('mp4');
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(caminho, (err, metadata) => {
      if (err) {
        console.log(err);
        reject(err);
      } else {
        const stream = metadata.streams[0];
        try {
          if (stream && stream.width && stream.height) {
            const menorLado = Math.min(stream.width, stream.height);
            const x = (stream.width - menorLado) / 2;
            const y = (stream.height - menorLado) / 2;
            ffmpeg(caminho)
              .outputOptions([`-vf crop=${menorLado}:${menorLado}:${x}:${y}`])
              .videoCodec('libx264')
              .audioCodec('libmp3lame')
              .format('mp4')
              .save(output)
              .on('end', () => {
                resolve(output);
              })
              .on('error', (erro) => {
                console.log('ERRO DENTRO DO FFMPEG:', erro);
                reject();
              });
          } else {
            reject(new Error('Não foi possível obter a largura e a altura do vídeo.'));
          }
        } catch (erro) {
          console.log(erro);
        }
      }
    });
  });
};

async function editImage(buffer: Buffer, tipo: string) {
  const image = await Jimp.read(buffer);
  switch (tipo) {
    case 'circulo':
      image.resize(512, 512);
      image.circle();
      break;
    case 'auto':
      image.contain(512, 512, Jimp.HORIZONTAL_ALIGN_CENTER | Jimp.VERTICAL_ALIGN_MIDDLE);
      break;
    case 'padrao':
      image.contain(512, 512, Jimp.HORIZONTAL_ALIGN_CENTER | Jimp.VERTICAL_ALIGN_MIDDLE);
      break;
    default:
      image.contain(512, 512, Jimp.HORIZONTAL_ALIGN_CENTER | Jimp.VERTICAL_ALIGN_MIDDLE);
      break;
  }
  return await image.getBufferAsync('image/png');
}

export const renameSticker = (
  bufferSticker: Buffer,
  pack: string,
  autor: string,
): Promise<Resposta> => {
  return new Promise((resolve, reject) => {
    (async () => {
      try {
        const resposta: Resposta = {};
        await addExif(bufferSticker, pack, autor)
          .then((bufferSticker) => {
            resposta.resultado = bufferSticker;
            resolve(resposta);
          })
          .catch(() => {
            resposta.erro = 'Houve um erro ao renomear o sticker.';
            reject(resposta);
          });
      } catch (err: any) {
        console.log(`API renomearSticker - ${err.message}`);
        reject({ erro: 'Houve um erro ao renomear o sticker.' });
      }
    })();
  });
};

export const stickerFroImage = async (bufferSticker: Buffer): Promise<Resposta> => {
  const resposta: Resposta = {};

  try {
    const bufferImagem = await sharp(bufferSticker).png().toBuffer();
    resposta.resultado = bufferImagem;
    return resposta;
  } catch (err: any) {
    console.error('Erro ao converter sticker com sharp:', err.message);
    return { erro: 'Falha ao converter sticker para imagem (sharp)' };
  }
};

export const stickerFroGif = (bufferSticker: Buffer): Promise<Resposta> => {
  return new Promise((resolve, reject) => {
    const resposta: Resposta = {};
    const entradaWebp = getPathTemp('webp');
    const saidaGif = getPathTemp('mp4');

    try {
      fs.writeFileSync(entradaWebp, bufferSticker);

      exec(`convert ${entradaWebp} ${saidaGif}`, (error, stdout, stderr) => {
        // Remove o arquivo webp sempre
        if (fs.existsSync(entradaWebp)) fs.unlinkSync(entradaWebp);

        if (error) {
          if (fs.existsSync(saidaGif)) fs.unlinkSync(saidaGif);
          resposta.erro = 'Falha ao converter sticker para GIF';
          return reject(resposta);
        }

        try {
          const gifBuffer = fs.readFileSync(saidaGif);
          if (fs.existsSync(saidaGif)) fs.unlinkSync(saidaGif);
          resposta.resultado = gifBuffer;
          resolve(resposta);
        } catch (readErr) {
          resposta.erro = 'Erro ao ler arquivo GIF gerado';
          reject(resposta);
        }
      });
    } catch (err: any) {
      if (fs.existsSync(entradaWebp)) fs.unlinkSync(entradaWebp);
      if (fs.existsSync(saidaGif)) fs.unlinkSync(saidaGif);
      console.error('Erro interno no stickerFroGif:', err);
      reject({ erro: 'Erro interno ao processar o sticker.' });
    }
  });
};

export const mixEmojis = async (emoji1: string, emoji2: string): Promise<Resposta> => {
  return new Promise((resolve, reject) => {
    (async () => {
      try {
        const resposta: Resposta = {};
        const suporteEmoji1 = checkSupported(emoji1, true),
          suporteEmoji2 = checkSupported(emoji2, true);
        if (!suporteEmoji1 || !suporteEmoji2) {
          if (!suporteEmoji1) resposta.erro = `${emoji1} não é válido para a união.`;
          if (!suporteEmoji2 && suporteEmoji1)
            resposta.erro = `${emoji2} não é válido para a união`;
          if (!suporteEmoji2 && !suporteEmoji1)
            resposta.erro = `${emoji1} e ${emoji2} não são válidos para a união.`;
          reject(resposta);
        }
        const emojiUrl = getEmojiMixUrl(emoji1, emoji2, false, true);
        if (emojiUrl != undefined) {
          await axios
            .get(emojiUrl, { responseType: 'arraybuffer' })
            .then(({ data }) => {
              resposta.resultado = data;
              resolve(resposta);
            })
            .catch(() => {
              resposta.erro = 'Houve um erro no download do emoji';
              reject(resposta);
            });
        } else {
          resposta.erro = 'Emojis não compatíveis para união';
          reject(resposta);
        }
      } catch (err: any) {
        console.log(`API misturarEmojis- ${err.message}`);
        reject({ erro: 'Emojis não compatíveis' });
      }
    })();
  });
};

export const getRemoveBgApiKey = (dataBot?: Partial<Bot>): string => {
  const currentBotData = dataBot || BotData.get() || {};
  return (
    currentBotData?.apis?.removebg?.api_key ||
    process.env.REMOVEBG_API_KEY ||
    ''
  );
};

export const createTransparentSticker = async (
  bufferPng: Buffer,
  { pack = 'M@ste® Bot', autor = 'M@ste® Bot Stickers' } = {},
): Promise<Buffer> => {
  const webpBuffer = await sharp(bufferPng)
    .resize(512, 512, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .webp({ quality: 90 })
    .toBuffer();

  return await addExif(webpBuffer, pack, autor);
};

export const removeBackground = async (bufferMidia: Buffer, apikey: string): Promise<Buffer> => {
  const key = apikey?.trim();
  if (!key) {
    throw { erro: 'Chave de API do Remove.bg não configurada.' };
  }

  try {
    let inputBuffer = bufferMidia;
    try {
      const meta = await sharp(inputBuffer).metadata();
      if (meta.format !== 'png' && meta.format !== 'jpeg') {
        inputBuffer = await sharp(inputBuffer).png().toBuffer();
      }
    } catch {
      // Ignora erro de metadados se já for formato compatível
    }

    const base64img = inputBuffer.toString('base64');

    const result: RemoveBgResult = await removeBackgroundFromImageBase64({
      base64img,
      apiKey: key,
      size: 'auto',
      type: 'auto',
    });

    const bufferResultado = Buffer.from(result.base64img, 'base64');
    return bufferResultado;
  } catch (errors: any) {
    console.error('[Remove.bg] Erro:', errors);

    if (Array.isArray(errors) && errors.length > 0) {
      const err = errors[0];
      if (err.code === 'unknown_foreground') {
        throw {
          erro: 'Não foi possível identificar o elemento principal (pessoa ou objeto) na imagem para remover o fundo. Tente uma foto com contraste melhor entre o objeto e o fundo.',
        };
      }
      if (err.code === 'insufficient_credits') {
        throw {
          erro: 'O limite de créditos da API Remove.bg foi atingido.',
        };
      }
      if (err.code === 'invalid_api_key' || err.code === 'auth_failed') {
        throw {
          erro: 'A chave da API Remove.bg é inválida ou expirou.',
        };
      }
      throw { erro: err.title || 'Não foi possível remover o fundo da imagem.' };
    }

    if (errors?.response?.data?.errors?.length) {
      const err = errors.response.data.errors[0];
      if (err.code === 'unknown_foreground') {
        throw {
          erro: 'Não foi possível identificar o elemento principal na imagem para remover o fundo.',
        };
      }
      throw { erro: err.title || 'Falha ao remover o fundo da imagem.' };
    }

    if (errors?.erro) throw errors;

    throw { erro: errors?.message || 'Não foi possível remover o fundo da imagem.' };
  }
};

