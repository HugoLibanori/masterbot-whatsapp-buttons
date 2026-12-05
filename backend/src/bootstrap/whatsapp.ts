import { makeWASocket } from 'baileys';
import { Sequelize } from 'sequelize';
import * as types from '../types/BaileysTypes/index.js';

import configWaSocket from '../configs/ConfigBaileys/configWASocket.js';
import { promptLoginMethod, promptPairingPhone } from '../utils/promptLoginMethod.js';
import { handleMessageUpsert } from '../events/handleMessageUpsert.js';
import { handleConnectionUpdate } from '../events/handleConnectionUpdate.js';
import { processUniqueMessage } from '../middleware/processUniqueMessage.js';
import { Socket } from '../class/Socket.js';
import { converterDataISOParaTimestampEmSegundos } from '../utils/utils.js';
import { Event } from '../class/Event.js';
import { BotData } from '../configs/configBot/BotData.js';
import { hasDownloadableMediaKey, isViewOnceMessage } from '../utils/mediaHelper.js';
import { retryCache, groupCache, sessionMessageStore } from '../utils/caches.js';
import { ensureSessionContext } from '../utils/sessionContext.js';
import { useSequelizeAuthState } from '../utils/authDB.js';
import { setSocket, getSocket } from '../api/sessionRuntime.js';

let fullBoot = false;
let botInfo: Partial<any> | null = null;

export const connectWhatsapp = async (
  session_name: string,
  sessionSequelize: Sequelize,
  options?: { loginMethod?: 1 | 2; phoneNumber?: string },
) => {
  ensureSessionContext(session_name);
  const { state, saveCreds } = await useSequelizeAuthState(session_name);

  // Se já existe um socket anterior para esta sessão, fecha-o antes de recriar
  const prevSocket = getSocket(session_name);
  if (prevSocket) {
    try {
      prevSocket.ev.removeAllListeners('connection.update');
      prevSocket.ev.removeAllListeners('creds.update');
      prevSocket.ev.removeAllListeners('messages.upsert');
      if (typeof prevSocket.end === 'function') {
        prevSocket.end(undefined);
      }
    } catch {
      // ignora
    }
  }

  const messageStore = sessionMessageStore(session_name);
  const socketConfig = configWaSocket(state, retryCache, messageStore, groupCache, session_name);
  const sock: types.MyWASocket = makeWASocket(socketConfig);
  setSocket(session_name, sock);

  const socket = new Socket(sock, session_name);

  let connectionType: number | null = null;
  let pairingNumberCache: string | undefined;

  async function getConnectType(): Promise<number | null> {
    if (options?.loginMethod) return options.loginMethod;
    if (connectionType === null) {
      connectionType = await promptLoginMethod();
    }
    return connectionType;
  }

  async function getPairingNumber(): Promise<string | undefined> {
    if (options?.phoneNumber) return options.phoneNumber.replace(/\D/g, '');
    if (pairingNumberCache) return pairingNumberCache;
    pairingNumberCache = await promptPairingPhone();
    return pairingNumberCache;
  }

  const rememberMessage = (message: types.MyWAMessage) => {
    messageStore.set(message);
    if (socketConfig.browser?.[1] === 'Android' && isViewOnceMessage(message.message)) {
      console.info('[revelar] Mídia recebida:', hasDownloadableMediaKey(message.message) ? 'com chave' : 'sem chave');
    }
  };

  sock.ev.process(async (events) => {
    // ✅ Eventos de conexões
    if (events['connection.update']) {
      ensureSessionContext(session_name);
      const update = events['connection.update'];
      fullBoot = await handleConnectionUpdate(
        update,
        sock,
        socket,
        groupCache,
        () => connectWhatsapp(session_name, sessionSequelize),
        getConnectType,
        session_name,
        fullBoot,
        getPairingNumber,
      );
      if (fullBoot) botInfo = BotData.get();
    }

    // ✅ Atualização de credenciais
    if (events['creds.update']) {
      ensureSessionContext(session_name);
      await saveCreds();
    }

    for (const { key, update } of events['messages.update'] ?? []) {
      if (update.message) {
        rememberMessage({ ...update, key });
      }
    }

    // ✅ Mensagens recebidas
    if (events['messages.upsert']) {
      ensureSessionContext(session_name);
      const { messages } = events['messages.upsert'];
      for (const message of messages) rememberMessage(message);
      if (!fullBoot || !botInfo?.started) {
        return;
      }
      const startBot = converterDataISOParaTimestampEmSegundos(String(botInfo.started));
      for (const message of messages) {
        if (!message.key.remoteJid) continue;

        const ts = Number(message?.messageTimestamp ?? 0);
        if (Number.isFinite(ts) && ts < startBot) continue;

        try {
          if (message.key.fromMe) continue;

          await processUniqueMessage(message, async () => {
            await handleMessageUpsert(socket, message, messageStore.get);
          });
        } catch (err) {
          console.error('Erro ao processar mensagem:', err);
        }
      }
    }

    // ✅ Novo grupo adicionado
    if (events['groups.upsert']) {
      ensureSessionContext(session_name);
      const groupsUpsert = events['groups.upsert'];
      for (const group of groupsUpsert) {
        groupCache.set(group.id, group);
      }
      if (fullBoot && botInfo) {
        const eventHandler = new Event(socket, [], botInfo);
        await eventHandler.adicionadoEmGrupo(socket, groupsUpsert);
      }
    }

    // ✅ Atualização de grupo
    if (events['groups.update']) {
      ensureSessionContext(session_name);
      const groupUpdates = events['groups.update'];

      if (fullBoot && botInfo) {
        const eventHandler = new Event(socket, [], botInfo);

        for (const update of groupUpdates) {
          try {
            if (!update.id) continue;
            const metadata = groupCache.get(update.id) as types.MyGroupMetadata | undefined;
            if (metadata) {
              await eventHandler.updateDataGroups([metadata]);
            }
          } catch (err) {
            console.error(`Erro ao buscar metadata do grupo ${update.id}`, err);
          }
        }
      }
    }

    if (events['group-participants.update']) {
      ensureSessionContext(session_name);
      const event = events['group-participants.update'];
      if (!fullBoot || !botInfo) return;

      const groupMetadata = groupCache.get(event.id) as types.MyGroupMetadata | undefined;
      const groupInfo = groupMetadata ? [groupMetadata] : [];

      const eventsData = new Event(socket, groupInfo, botInfo);
      await eventsData.updateParticipants(event);
    }
  });
};
