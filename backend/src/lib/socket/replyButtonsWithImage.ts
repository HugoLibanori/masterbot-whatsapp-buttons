import {
  generateWAMessageFromContent,
  prepareWAMessageMedia,
} from "@innovatorssoft/baileys";
import * as types from "../../types/BaileysTypes/index.js";
import { updatePresence } from "./updatePresence.js";
import { schedule } from "./rateLimiter.js";

export async function replyButtonsWithImage(
  sock: types.MyWASocket,
  chatId: string,
  options: types.MyButtons,
  buffer: Buffer,
): Promise<types.MyWAMessage> {
  const { caption, buttons, footer, mentions } = options;
  await updatePresence(sock, chatId, "composing");

  try {
    const nativeButtons = (buttons || []).map((btn) => ({
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: btn.buttonText?.displayText || (btn as any).displayText || btn.buttonId,
        id: btn.buttonId,
      }),
    }));

    const media = await prepareWAMessageMedia(
      { image: buffer },
      { upload: (sock as any).waUploadToServer },
    );

    const interactiveMsg = {
      interactiveMessage: {
        body: { text: caption || "" },
        footer: footer ? { text: footer } : undefined,
        header: {
          hasMediaAttachment: true,
          imageMessage: media.imageMessage,
        },
        nativeFlowMessage: {
          buttons: nativeButtons,
          messageParamsJson: "",
        },
      },
    };

    const botJid = (sock.user?.id?.includes(":")
      ? sock.user.id.split(":")[0] + "@s.whatsapp.net"
      : sock.user?.id) || "";

    const messageContent = generateWAMessageFromContent(chatId, interactiveMsg, {
      userJid: botJid,
    });

    await schedule(() =>
      sock.relayMessage(chatId, messageContent.message, {
        messageId: messageContent.key.id,
      }),
    );

    return messageContent as unknown as types.MyWAMessage;
  } catch (err: any) {
    console.warn("[replyButtonsWithImage] Erro ao enviar botões com imagem, usando fallback:", err.message);
    return await schedule(() =>
      sock.sendMessage(chatId, {
        image: buffer,
        caption,
        footer,
        buttons,
        mentions,
      }),
    );
  }
}
