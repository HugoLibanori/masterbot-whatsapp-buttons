import type { ISocket } from '../types/MyTypes/index.js';

export const sendWelcomeSalesMessage = async (
  sock: ISocket,
  id_chat: string,
  pushName?: string | null,
  prefix = '!',
  botName = 'MasterBot',
): Promise<boolean> => {
  const greeting = pushName ? `Olá, *${pushName}*!` : 'Olá!';
  const text = [
    `👋 ${greeting} Eu sou o *${botName}*.`,
    `Use *${prefix}menu* para ver os comandos de figurinhas, downloads, jogos e administração de grupos.`,
    `*Planos mensais*\n📱 Individual — R$ 10,00\n👥 Grupo — R$ 30,00 por grupo`,
    `Veja os detalhes em *${prefix}planos* ou fale com o responsável em *${prefix}contato*.`,
  ].join('\n\n');

  try {
    return !!(await sock.sendButtons(id_chat, {
      text,
      buttons: [
        { buttonId: `${prefix}menu`, buttonText: { displayText: '📋 Ver comandos' } },
        { buttonId: `${prefix}planos`, buttonText: { displayText: '💎 Ver planos' } },
        { buttonId: `${prefix}contato`, buttonText: { displayText: '👤 Falar com o dono' } },
        { buttonId: `${prefix}pix`, buttonText: { displayText: '💳 Ver chave Pix' } },
      ],
      fallbackText: `${text}\n\nDados de pagamento — *${prefix}pix*`,
    }));
  } catch (error) {
    console.error('Falha ao enviar boas-vindas:', error);
    return false;
  }
};
