import type { ButtonsMessageContent, InteractiveMessageContent, ListMessageContent } from 'baileys';
import type { MyWAMessage, MyWASocket } from '../../types/BaileysTypes/index.js';
import { schedule } from './rateLimiter.js';
import { updatePresence } from './updatePresence.js';

export async function sendInteractiveMessage(
  sock: MyWASocket,
  chatId: string,
  content: ButtonsMessageContent | InteractiveMessageContent | ListMessageContent,
  fallbackText: string,
  quoted?: MyWAMessage,
): Promise<MyWAMessage> {
  const options = quoted ? { quoted } : undefined;
  // O indicador de digitação é opcional e não deve bloquear a resposta.
  await updatePresence(sock, chatId, 'composing').catch(() => {});

  try {
    const sent = await schedule(() => sock.sendMessage(chatId, content, options));
    if (sent) return sent;
  } catch {
    console.warn('[interativo] Falha no envio. Tentando em texto.');
  }

  const sent = await schedule(() =>
    sock.sendMessage(
      chatId,
      { text: fallbackText, mentions: content.mentions, linkPreview: null },
      options,
    ),
  );
  if (!sent) throw new Error('O WhatsApp não confirmou o envio da mensagem.');
  return sent;
}
