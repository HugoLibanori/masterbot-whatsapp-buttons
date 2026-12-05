import { pino } from 'pino';
import { Browsers, DEFAULT_CONNECTION_CONFIG, isJidBroadcast, isJidNewsletter } from 'baileys';

import type { sessionMessageStore } from '../../utils/caches.js';
import * as types from '../../types/BaileysTypes/index.js';

export default function configWaSocket(
  state: types.MyAuthenticationState,
  retryCache: any,
  messageStore: ReturnType<typeof sessionMessageStore>,
  groupCache: any,
  sessionName: string,
) {
  const androidSessions = (process.env.VV_ANDROID_SESSIONS ?? '').split(',').map((name) => name.trim());
  const useAndroid = state.creds.registered && androidSessions.includes(sessionName);
  if (androidSessions.includes(sessionName)) {
    console.info(
      '[BAILEYS] Perfil de conexão:',
      useAndroid ? 'Android 13' : 'Chrome para pareamento',
      DEFAULT_CONNECTION_CONFIG.version.join('.'),
    );
  }

  const config: types.MyUserFacingSocketConfig = {
    logger: pino({ level: 'silent' }),
    browser: useAndroid ? Browsers.android('13') : ['MasterBot', 'Chrome', '120.0.0.0'],
    auth: state,
    msgRetryCounterCache: retryCache,
    syncFullHistory: false,
    markOnlineOnConnect: true,
    connectTimeoutMs: 30000,
    keepAliveIntervalMs: 15000,
    defaultQueryTimeoutMs: 30000,
    generateHighQualityLinkPreview: false,
    shouldIgnoreJid: (jid) => isJidBroadcast(jid) || isJidNewsletter(jid),
    getMessage: async ({ remoteJid, remoteJidAlt, id }) => {
      if (remoteJid && id) return messageStore.get(remoteJid, id, remoteJidAlt)?.message ?? undefined;
    },
    cachedGroupMetadata: async (jid) => groupCache.get(jid),
  };

  return config;
}
