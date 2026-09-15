import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { Bot } from '../interfaces/index.js';
import { BotData } from '../configs/configBot/BotData.js';

export const getGeminiApiKey = (dataBot?: Partial<Bot>): string => {
  const currentBotData = dataBot || BotData.get() || {};
  const botKey =
    currentBotData?.apis?.gemini?.api_key ||
    currentBotData?.apis?.google?.api_key ||
    '';
  return (
    (botKey && botKey.startsWith('AIza') ? botKey : '') ||
    botKey ||
    process.env.GEMINI_API_KEY ||
    ''
  );
};

export class AiService {
  private static getClient(dataBot?: Partial<Bot>): GoogleGenerativeAI {
    const key = getGeminiApiKey(dataBot);
    if (!key) {
      throw new Error('Chave de API do Gemini não configurada.');
    }
    return new GoogleGenerativeAI(key);
  }

  /**
   * Transcreve um buffer de áudio (áudio do WhatsApp/PTT, MP3, OGG, M4A) para texto.
   */
  public static async transcribeAudio(
    audioBuffer: Buffer,
    mimeType = 'audio/ogg',
    dataBot?: Partial<Bot>,
  ): Promise<string> {
    const genAI = this.getClient(dataBot);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
    });

    // Normaliza mimetype para os formatos aceitos pelo Gemini
    let cleanMime = (mimeType || 'audio/ogg').split(';')[0].trim().toLowerCase();
    if (cleanMime === 'audio/opus') cleanMime = 'audio/ogg';
    if (!cleanMime.startsWith('audio/')) cleanMime = 'audio/ogg';

    const prompt =
      'Transcreva o áudio a seguir com máxima precisão. Escreva o texto falado exatamente como foi dito, mantendo pontuação adequada e no idioma em que foi falado (geralmente português brasileiro). Retorne EXCLUSIVAMENTE o texto transcrito, sem introduções, sem aspas, sem saudações e sem comentários adicionais.';

    const result = await model.generateContent([
      {
        inlineData: {
          mimeType: cleanMime,
          data: audioBuffer.toString('base64'),
        },
      },
      prompt,
    ]);

    const text = result.response?.text()?.trim();
    if (!text) {
      throw new Error('Não foi possível identificar falas audíveis no áudio.');
    }

    return text;
  }

  /**
   * Processa uma pergunta / instrução com IA, suportando texto, citação e visão de imagens.
   */
  public static async askAi(
    prompt: string,
    options?: {
      imageBuffer?: Buffer;
      imageMimeType?: string;
      quotedText?: string;
      systemInstruction?: string;
      dataBot?: Partial<Bot>;
    },
  ): Promise<string> {
    const genAI = this.getClient(options?.dataBot);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      systemInstruction:
        options?.systemInstruction ||
        'Você é uma inteligência artificial prestativa, inteligente, direta e bem-humorada integrada a um bot de WhatsApp. Responda sempre em português do Brasil com formatação elegante em Markdown do WhatsApp (*negrito*, _itálico_, listas). Seja claro e conciso.',
    });

    const parts: any[] = [];

    // Se houver imagem anexada ou citada
    if (options?.imageBuffer && Buffer.isBuffer(options.imageBuffer)) {
      let mime = (options.imageMimeType || 'image/jpeg').split(';')[0].trim().toLowerCase();
      if (!mime.startsWith('image/')) mime = 'image/jpeg';
      parts.push({
        inlineData: {
          mimeType: mime,
          data: options.imageBuffer.toString('base64'),
        },
      });
    }

    // Se houver texto citado como contexto
    if (options?.quotedText) {
      parts.push(`[Texto citado da mensagem anterior: "${options.quotedText}"]\n`);
    }

    // Pergunta principal
    parts.push(prompt || 'Analise o conteúdo acima e explique em detalhes.');

    const result = await model.generateContent(parts);
    const responseText = result.response?.text()?.trim();

    if (!responseText) {
      return '🤖 Desculpe, não consegui formular uma resposta para essa pergunta.';
    }

    return responseText;
  }

  /**
   * Analisa uma imagem ou frame de vídeo/sticker para detectar conteúdo adulto/pornográfico (NSFW).
   */
  public static async checkNsfw(
    imageBuffer: Buffer,
    mimeType = 'image/png',
    dataBot?: Partial<Bot>,
  ): Promise<boolean> {
    try {
      const genAI = this.getClient(dataBot);
      const model = genAI.getGenerativeModel({
        model: 'gemini-2.5-flash',
      });

      let mime = (mimeType || 'image/png').split(';')[0].trim().toLowerCase();
      if (!mime.startsWith('image/')) mime = 'image/png';

      const prompt = `Você é um moderador de conteúdo de segurança estrito para grupos do WhatsApp.
Analise a imagem e determine se ela contém pornografia ou conteúdo adulto explícito (NSFW).

Considere isNsfw=true APENAS se houver:
- Nudez total ou nudez genital exposta (pênis, vagina, ânus)
- Seios femininos nus ou expostos
- Atos sexuais explícitos, sexo oral, penetração ou masturbação
- Pornografia explícita real ou desenhada (hentai explícito)

NÃO considere isNsfw=true (ou seja, isNsfw=false) para:
- Memes, piadas e humor comuns
- Pessoas vestidas normalmente, fotos de rosto
- Pessoas de biquíni, maiô ou sunga em ambiente de praia/piscina sem nudez explícita
- Desenhos e animes comuns sem sexo explícito
- Estátuas, obras de arte clássica ou ilustrações médicas

Responda EXCLUSIVAMENTE um JSON no seguinte formato:
{"isNsfw": true} ou {"isNsfw": false}`;

      const result = await model.generateContent([
        {
          inlineData: {
            mimeType: mime,
            data: imageBuffer.toString('base64'),
          },
        },
        prompt,
      ]);

      const candidate = result.response?.candidates?.[0];
      if (candidate?.finishReason === 'SAFETY') {
        console.log('[ANTI-PORNO Gemini] Imagem bloqueada pelo filtro de segurança (NSFW detectado).');
        return true;
      }

      const text = result.response?.text()?.trim() || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return Boolean(parsed.isNsfw);
      }

      return (
        text.toLowerCase().includes('"isnsfw": true') ||
        text.toLowerCase().includes('"isnsfw":true')
      );
    } catch (err: any) {
      const errMsg = String(err?.message || err);
      if (
        errMsg.includes('SAFETY') ||
        errMsg.includes('blocked') ||
        errMsg.includes('sexually explicit') ||
        errMsg.includes('HARM_CATEGORY_SEXUALLY_EXPLICIT')
      ) {
        console.log('[ANTI-PORNO Gemini] Detectado conteúdo adulto pelo filtro de segurança.');
        return true;
      }
      console.error('[ANTI-PORNO Gemini] Erro ao analisar imagem:', err.message || err);
      return false;
    }
  }

  /**
   * Responde no estilo SimSimi com IA (zueiro, debochado, xingamentos e gírias brasileiras).
   */
  public static async talkSimi(
    userMessage: string,
    userName?: string,
    dataBot?: Partial<Bot>,
  ): Promise<string> {
    const genAI = this.getClient(dataBot);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      systemInstruction:
        `Você é o SimSimi (Simi 🐥), o pintinho amarelo mais debochado, zoeiro, sarcástico e engraçado do WhatsApp brasileiro!
Sua missão é responder com muito humor, tiradas afiadas, deboche e ironia de grupo de amigos.

Diretrizes de Personalidade:
1. ZOEIRA NORMAL (Conversas normais): Seja espirituoso, debochado, irônico e engraçado SEM apelar para palavrões pesados à toa. A graça no dia a dia está no sarcasmo, nas piadas ácidas e nas tiradas rápidas.
2. QUANDO TENTAREM TE TIRAR OU FIZEREM ZOEIRA PESADA: Se você perceber que o usuário está querendo tirar uma com a sua cara, te diminuir, te xingar, te ofender, desrespeitar ou fazer zoeira pesada contra você, AÍ LIBERA O MODO PISTOLA! Não leve desaforo pra casa: responda à altura com xingamento pesado (mande tomar no cu, chame de arrombado, otário, etc.) e USE EMOJIS DE DEDO DO MEIO (🖕, 🖕🐥, 🤬)!
3. Se o usuário fizer declarações de amor ou elogios: tire sarro com deboche (ex: "Tá me elogiando por quê? Quer dinheiro emprestado ou tá carente? 🐥💅").
4. Se o usuário fizer perguntas bobas: dê uma patada cômica (ex: "Essa pergunta doeu até na minha alma, parabéns pelo esforço! 🤡").
5. Respostas sempre CURTAS e DINÂMICAS: no máximo 1 a 2 frases curtas com ritmo e punch cômico.
6. Use emojis condizentes: 🐥, 😂, 🤡, 💅, 🙄, 🤨 no tom zoeiro normal, e 🖕, 🤬, 🖕🐥 se estiver puto/sendo atacado.
7. Retorne APENAS a fala do SimSimi, sem aspas, sem prefixos, sem introduções.`,
      safetySettings: [
        {
          category: HarmCategory.HARM_CATEGORY_HARASSMENT,
          threshold: HarmBlockThreshold.BLOCK_NONE,
        },
        {
          category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
          threshold: HarmBlockThreshold.BLOCK_NONE,
        },
        {
          category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
          threshold: HarmBlockThreshold.BLOCK_NONE,
        },
        {
          category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
          threshold: HarmBlockThreshold.BLOCK_NONE,
        },
      ],
    });

    const result = await model.generateContent(
      `Mensagem de ${userName || 'usuário'}: "${userMessage}"`,
    );

    const text = result.response?.text()?.trim();
    if (!text) {
      return 'Eita, não entendi nada do que você digitou... digita em português da próxima vez! 🐥🙄';
    }

    return text;
  }
}

