import * as types from '../../../types/BaileysTypes/index.js';
import { MessageContent, Command, Bot } from '../../../interfaces/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';

const command: Command = {
  name: 'testhtml',
  description: 'Testa o envio de HTML nativo via Baileys (GenAI Rich Response).',
  category: 'users',
  aliases: ['testhtml', 'htmltest', 'sendhtml'],
  group: false,
  admin: false,
  owner: false,
  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ) => {
    const { id_chat } = messageContent;

    const testHtml = `
      <div style="padding: 16px; font-family: sans-serif; background-color: #181d22; border-radius: 12px; color: #ffffff; text-align: center; border: 1px solid #28323c;">
        <h2 style="color: #00ff88; margin-top: 0;">HTML Nativo Funcionando! 🎉</h2>
        <p style="color: #94a3b8; font-size: 14px; margin: 10px 0;">Esta mensagem foi renderizada usando a primitiva GenAI HTML do WhatsApp.</p>
        <hr style="border: none; border-top: 1px solid #28323c; margin: 12px 0;">
        <button style="background-color: #3b82f6; color: white; padding: 8px 16px; border: none; border-radius: 6px; font-weight: bold; cursor: pointer;">
          Botão Interativo
        </button>
      </div>
    `;

    try {
      await sock.sendRichHtml(id_chat, {
        id: 'cmd-test-html',
        title: 'Teste HTML Nativo',
        html: testHtml.trim(),
        source: 'testsource',
      });
    } catch (err: any) {
      console.error('[TESTHTML] Erro:', err);
      await sock.replyText(id_chat, `❌ Erro ao enviar HTML: ${err.message}`, message);
    }
  },
};

export default command;
