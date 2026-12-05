import { randomBytes } from 'node:crypto';
import { generateWAMessageFromContent, jidNormalizedUser, type BinaryNode, proto } from 'baileys';
import type { IButton } from '../../types/BaileysTypes/MyButtons.js';
import type { MyWASocket } from '../../types/BaileysTypes/index.js';
import { schedule } from './rateLimiter.js';

export function quickReplyButtons(buttons: IButton[]) {
  return buttons.map(({ buttonId, buttonText }) => ({
    name: 'quick_reply',
    buttonParamsJson: JSON.stringify({
      display_text: buttonText?.displayText || buttonId,
      id: buttonId,
    }),
  }));
}

export async function sendInteractiveMessage(
  sock: MyWASocket,
  chatId: string,
  content: proto.Message.IInteractiveMessage,
  legacyButtons?: IButton[],
) {
  const isPix = content.nativeFlowMessage?.buttons?.[0]?.name === 'payment_info';
  // Official Baileys relays the protobuf but leaves business stanza metadata to the caller.
  const biz: BinaryNode = {
    tag: 'biz',
    attrs: {
      actual_actors: '2',
      host_storage: '2',
      privacy_mode_ts: String(Math.floor(Date.now() / 1000)),
      ...(isPix ? { native_flow_name: 'payment_info' } : {}),
    },
    content: [
      ...(isPix ? [] : [{
        tag: 'interactive',
        attrs: { type: 'native_flow', v: '1' },
        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
      }]),
      {
        tag: 'quality_control',
        attrs: { decision_id: randomBytes(20).toString('hex'), source_type: 'third_party' },
        content: [{ tag: 'decision_source', attrs: { value: 'df' } }],
      },
    ],
  };
  try {
    return await relayInteractiveContent(sock, chatId, { interactiveMessage: content }, biz);
  } catch (error) {
    if (!legacyButtons?.length) throw error;

    const image = content.header?.imageMessage;
    const { HeaderType, Button } = proto.Message.ButtonsMessage;
    return relayInteractiveContent(sock, chatId, {
      buttonsMessage: {
        contentText: content.body?.text,
        footerText: content.footer?.text,
        contextInfo: content.contextInfo,
        imageMessage: image,
        headerType: image ? HeaderType.IMAGE : HeaderType.EMPTY,
        buttons: legacyButtons.map(({ buttonId, buttonText }) => ({
          buttonId,
          buttonText,
          type: Button.Type.RESPONSE,
        })),
      },
    }, biz);
  }
}

async function relayInteractiveContent(
  sock: MyWASocket,
  chatId: string,
  content: proto.IMessage,
  biz: BinaryNode,
) {
  const { user } = sock;
  if (!user?.id) throw new Error('O WhatsApp ainda não está conectado.');
  const message = generateWAMessageFromContent(chatId, content, {
    userJid: jidNormalizedUser(user.id),
  });
  if (!message.message || !message.key.id) throw new Error('Não foi possível gerar a mensagem interativa.');
  const { message: payload, key: { id } } = message;
  await schedule(() => sock.relayMessage(chatId, payload, {
    messageId: id,
    additionalNodes: [biz],
  }));
  return message;
}
