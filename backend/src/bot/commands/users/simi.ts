import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn } from '../../../interfaces/index.js';
import { commandErrorMsg, createText } from '../../../utils/utils.js';
import { AiService } from '../../../services/AiService.js';

const command: Command = {
  name: 'simi',
  description: 'Converse com o SimSimi boca-suja, zoeiro e sem papas na língua.',
  category: 'users',
  aliases: ['simi'], // não mude o index 0 do array pode dar erro no guia dos comandos.
  group: false,
  admin: false,
  owner: false,
  isBotAdmin: false,
  minType: 'vip',
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat, command, pushName } = messageContent;

    if (!args || args.length === 0) {
      return await sock.replyText(id_chat, commandErrorMsg(command), message);
    }

    const pergunta = args.join(' ').trim();

    try {
      await sock.sendReact(message.key, '🐤', id_chat);

      const respostaTexto = await AiService.talkSimi(pergunta, pushName || undefined, dataBot);

      const respostaFinal = `🐤 *SIMI* :\n\n${respostaTexto}`;

      await sock.replyText(id_chat, respostaFinal, message);
      return { status: true };
    } catch (err: any) {
      console.error('[SIMI IA] Erro ao processar:', err.message || err);
      await sock.sendReact(message.key, '❌', id_chat);

      await sock.replyText(
        id_chat,
        `🐤 *SIMI* :\n\nEita, deu um curto-circuito aqui na minha cabeça de passarinho! 🐥🤦‍♂️ Manda de novo aí antes que eu perca a paciência.`,
        message,
      );
      return { status: false };
    }
  },
};

export default command;
