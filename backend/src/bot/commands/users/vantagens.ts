import { ISocket } from '../../../types/MyTypes/index.js';
import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot, CommandReturn } from '../../../interfaces/index.js';

const command: Command = {
  name: 'Vantagens',
  description: 'Mostra as vantagens dos planos Premium e VIP.',
  category: 'users',
  aliases: ['vantagens', 'planos'],
  group: false,
  admin: false,
  owner: false,
  isBotAdmin: false,

  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat } = messageContent;

    const prefix = dataBot.prefix || '!';
    await sock.sendButtons(id_chat, {
      text: textMessage.utilidades.vantagens.msgs.resposta.trim(),
      quoted: message,
      buttons: [
        { buttonId: `${prefix}pix`, buttonText: { displayText: '💳 Ver chave Pix' } },
        { buttonId: `${prefix}contato`, buttonText: { displayText: '👤 Falar com o dono' } },
        { buttonId: `${prefix}menu`, buttonText: { displayText: '📋 Menu principal' } },
      ],
    });
    return { status: true };
  },
};

export default command;
