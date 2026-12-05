import { pino } from 'pino';
import { isJidBroadcast, isJidNewsletter } from 'baileys';

import type { sessionMessageStore } from '../../utils/caches.js';
import * as types from '../../types/BaileysTypes/index.js';

export default function configWaSocket(
  state: types.MyAuthenticationState,
  retryCache: any,
  messageStore: ReturnType<typeof sessionMessageStore>,
  groupCache: any,
) {
  const config: types.MyUserFacingSocketConfig = {
    logger: pino({ level: 'silent' }),
    browser: ['MasterBot', 'Chrome', '120.0.0.0'],
    auth: state,
    msgRetryCounterCache: retryCache,
    syncFullHistory: false,
    markOnlineOnConnect: true,
    connectTimeoutMs: 30000,
    keepAliveIntervalMs: 15000,
    defaultQueryTimeoutMs: 30000,
    generateHighQualityLinkPreview: false,
    shouldIgnoreJid: (jid) => isJidBroadcast(jid) || isJidNewsletter(jid),
    getMessage: async ({ remoteJid, id }) => {
      if (remoteJid && id) return messageStore.get(remoteJid, id)?.message ?? undefined;
    },
    cachedGroupMetadata: async (jid) => groupCache.get(jid),
  };

  return config;
}
