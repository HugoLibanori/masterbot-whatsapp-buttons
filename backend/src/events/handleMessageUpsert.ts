import * as types from '../types/BaileysTypes/index.js';
import { handleResponseButtonsJoinRequest } from './handleJoinRequest.js';
import { ISocket } from '../types/MyTypes/index.js';
import { checkingMessage } from '../bot/messages/checkingMessage.js';
import contentMessage from '../bot/messages/contentMessage.js';
import * as grupoController from '../bot/controllers/GrupoController.js';
import { BotData } from '../configs/configBot/BotData.js';
import { checkingSendMessage } from '../bot/messages/checkingSendMessage.js';
import { geminiMentionMiddleware } from '../middleware/geminiMentionMiddleware.js';
import { isSessionActive } from '../services/LicenseService.js';
import { verificarCooldown } from '../utils/cooldownUtils.js';
import { handlePendingReveal } from '../bot/commands/admins/revelar.js';
import type { sessionMessageStore } from '../utils/caches.js';
import { handleSnakeInput } from '../services/SnakeGameService.js';

export const handleMessageUpsert = async (
  sock: ISocket,
  messages: types.MyWAMessage,
  lookupMessage: ReturnType<typeof sessionMessageStore>['get'],
) => {
  const msg = messages;
  // if (msg.key.remoteJid !== '120363159850634529@g.us') return;

  const sessionName = sock.session_name;

  const active = await isSessionActive(sessionName);

  if (!active) {
    const permitido = await verificarCooldown(
      sock,
      sessionName,
      'licenca',
      'Sistema',
      msg.key.remoteJid!,
    );

    if (permitido) {
      await sock.sendText(
        msg.key.remoteJid!,
        `🚫 *Licença expirada!*\n\n✅ Para renovar o acesso, fale com o administrador.`,
      );
    }

    return;
  }

  const dataBot = BotData.get() || {};
  const messageContent = await contentMessage(await sock.getInstance(), msg, lookupMessage);
  const { interaction } = messageContent;
  if (interaction) {
    if (!interaction.id?.trim()) return;
    if (/^(accept|reject)_/.test(interaction.id)) {
      await handleResponseButtonsJoinRequest(sock, msg, interaction);
      return;
    }
    // Não trate respostas de outros fluxos como um novo contato no privado.
    if (!dataBot.prefix || !messageContent.command.startsWith(dataBot.prefix)) return;
  }

  if (!(await grupoController.filterAntiLink(sock, messageContent, dataBot, msg))) return;
  if (!(await grupoController.filterAntiPorno(sock, messageContent, dataBot, msg))) return;
  if (!(await grupoController.filtroAntiFlood(sock, messageContent, dataBot, msg))) return;
  if (!(await checkingSendMessage(sock, msg, messageContent, dataBot))) return;
  if (!(await grupoController.jogoDaVelhaFunction(sock, messageContent, dataBot))) return;
  if (!(await handleSnakeInput(sock, msg, messageContent))) return;
  if (!(await handlePendingReveal(sock, messageContent, msg))) return;
  if (!(await geminiMentionMiddleware(sock, msg, messageContent, dataBot))) return;

  await checkingMessage(sock, msg, messageContent);
};
