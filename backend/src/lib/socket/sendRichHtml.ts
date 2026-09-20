import * as types from '../../types/BaileysTypes/index.js';
import { schedule } from './rateLimiter.js';
import { generateMessageID } from '@innovatorssoft/baileys';

export interface RichHtmlOptions {
  id?: string;
  title?: string;
  headerText?: string;
  footer?: string;
  html: string;
  source?: string;
  disclaimer?: string;
}

/**
 * Envia uma mensagem HTML nativa interativa para o WhatsApp (GenAI Rich Response Primitive).
 * Renderiza elementos HTML/CSS/JS diretamente no chat do cliente WhatsApp com suporte a tela cheia.
 */
export async function sendRichHtml(
  sock: types.MyWASocket,
  jid: string,
  options: RichHtmlOptions,
) {
  const responseId = `${options.id || 'genai-html'}-${Date.now()}`;
  const source = options.source || 'default';

  const payload = {
    response_id: responseId,
    sections: [
      {
        view_model: {
          primitive: {
            __typename: 'GenAIaeacdsnwHtmlPrimitive',
            payload: options.html,
            trusted_sources: [source],
          },
          __typename: 'GenAISingleLayoutViewModel',
        },
      },
    ],
  };

  const messageId = generateMessageID(sock.user?.id);

  const submessages = [];
  if (options.headerText) {
    submessages.push({ messageType: 2, messageText: options.headerText });
  }
  if (options.title) {
    submessages.push({ messageType: 2, messageText: options.title });
  }
  if (options.footer) {
    submessages.push({ messageType: 2, messageText: options.footer });
  }

  const messagePayload: any = {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: options.disclaimer || '',
        botResponseId: responseId,
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages,
          unifiedResponse: {
            data: Buffer.from(JSON.stringify(payload)).toString('base64'),
          },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
            forwardOrigin: 4,
          },
        },
      },
    },
  };

  return await schedule(() => sock.relayMessage(jid, messagePayload, { messageId }));
}
