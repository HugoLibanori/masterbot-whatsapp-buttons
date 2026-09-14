import {
  generateQuickReplyButtons,
  generateWAMessageFromContent,
} from "@innovatorssoft/baileys";
import * as types from "../../types/BaileysTypes/index.js";
import { updatePresence } from "./updatePresence.js";
import { schedule } from "./rateLimiter.js";

export async function sendButtons(
  sock: types.MyWASocket,
  chatId: string,
  options: types.MyButtons,
): Promise<types.MyWAMessage> {
  const { text, buttons, footer, mentions } = options;
  if (!text || !buttons) {
    throw new Error("sendButtons: text and buttons are required");
  }
  await updatePresence(sock, chatId, "composing");

  try {
    const nativeButtons = buttons.map((btn) => ({
      displayText: btn.buttonText?.displayText || (btn as any).displayText || btn.buttonId,
      id: btn.buttonId,
    }));

    const interactiveMsg = generateQuickReplyButtons(text, nativeButtons, {
      footer: footer || "",
    });

    const botJid = sock.user?.id?.includes(":")
      ? sock.user.id.split(":")[0] + "@s.whatsapp.net"
      : sock.user?.id;

    const messageContent = generateWAMessageFromContent(chatId, interactiveMsg, {
      userJid: botJid || "",
    });

    await schedule(() =>
      sock.relayMessage(chatId, messageContent.message, {
        messageId: messageContent.key.id,
      }),
    );

    return messageContent as unknown as types.MyWAMessage;
  } catch (err: any) {
    console.warn("[sendButtons] Erro ao enviar botões interativos, usando fallback:", err.message);
    return await schedule(() =>
      sock.sendMessage(chatId, {
        text,
        buttons,
        footer,
        mentions: mentions || [],
      }),
    );
  }
}
