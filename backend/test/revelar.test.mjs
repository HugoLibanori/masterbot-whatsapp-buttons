import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, afterEach, test } from 'node:test';
import { generateWAMessageContent, getInteractiveResponse, proto } from 'baileys';
import revelar, {
  handlePendingReveal,
  pendingReveals,
} from '../dist/bot/commands/admins/revelar.js';
import contentMessage from '../dist/bot/messages/contentMessage.js';
import { BotData } from '../dist/configs/configBot/BotData.js';
import { Socket } from '../dist/class/Socket.js';
import Grupo from '../dist/database/models/Grupo.js';
import { ownerCache, sessionMessageStore } from '../dist/utils/caches.js';

const group = '111@g.us';
const user = '123@lid';
const session = 'teste';
const promptId = 'pergunta';
const msg = { key: { remoteJid: group, participant: user, id: 'escolha' } };
const image = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64',
);
const request = {
  id: 'abc',
  session,
  id_chat: group,
  promptId,
  requesterJids: [user],
  bufferMedia: image,
  mediaType: 'imageMessage',
  mimetype: 'image/png',
  caption: 'teste',
};
const content = { id_chat: group, isGroup: true, senderLid: user, command: '!revelar' };

beforeEach(() => {
  BotData.set({ prefix: '!' });
  ownerCache.set('owner_data', { id_usuario: '999@s.whatsapp.net' });
});
afterEach(() => pendingReveals.clear());

function choice(action = 'pv', id = request.id) {
  const response = {
    templateButtonReplyMessage: {
      selectedId: `!revelar ${action} ${id}`,
      contextInfo: { stanzaId: promptId },
    },
  };
  return {
    ...content,
    interaction: getInteractiveResponse(response),
    textReceived: `${action} ${id}`,
  };
}

function setup(behavior) {
  pendingReveals.set(request.id, { ...request, createdAt: Date.now() });
  const targets = [],
    notices = [],
    reactions = [];
  const sock = {
    session_name: session,
    async replyFileBuffer(type, jid) {
      targets.push(jid);
      if (behavior === 'reject') throw Error('Falha simulada');
      if (behavior !== 'empty') return { key: { id: 'enviada' } };
    },
    async sendText(chat, text) {
      notices.push(text);
    },
    async sendReact(key, emoji) {
      reactions.push(emoji);
      if (behavior === 'reaction') throw Error('Falha de reação simulada');
    },
  };
  return { sock, targets, notices, reactions };
}

for (const behavior of ['reject', 'empty', 'reaction']) {
  test(`envio privado nunca muda de destino em caso de falha (${behavior})`, async () => {
    const { sock, targets, notices, reactions } = setup(behavior);
    await handlePendingReveal(sock, choice(), msg);
    assert.deepEqual(targets, [user]);
    assert.equal(pendingReveals.size, 0);
    if (behavior === 'reaction') assert.equal(notices.length, 0);
    else {
      assert.match(notices[0], /não foi encaminhada ao grupo/);
      assert.ok(!reactions.includes('✅'));
    }
  });
}

test('duas escolhas concorrentes consomem uma única solicitação', async () => {
  const { sock, targets } = setup();
  await Promise.all(['pv', 'grupo'].map((dest) => handlePendingReveal(sock, choice(dest), msg)));
  assert.deepEqual(targets, [user]);
});

test('não aceita sessão, grupo, usuário, citação ou prazo incorretos', async () => {
  const { sock, targets } = setup();
  const input = choice('grupo');
  await handlePendingReveal({ ...sock, session_name: 'outra' }, input, msg);
  await handlePendingReveal(sock, { ...input, id_chat: '222@g.us' }, msg);
  await handlePendingReveal(
    sock,
    { ...input, sender: '123@s.whatsapp.net', senderLid: '', isOwnerBot: true },
    msg,
  );
  await handlePendingReveal(
    sock,
    { ...input, interaction: { ...input.interaction, quotedId: 'outra' } },
    msg,
  );
  assert.ok(pendingReveals.has(request.id));
  pendingReveals.get(request.id).createdAt = Date.now() - 120001;
  await handlePendingReveal(sock, input, msg);
  assert.deepEqual(targets, []);
});

test('só aceita o número 2 em resposta direta à pergunta correta', async () => {
  const { sock, targets } = setup();
  const answer = (stanzaId) => ({
    ...content,
    command: '2',
    textFull: '2',
    message: { extendedTextMessage: { text: '2', contextInfo: { stanzaId } } },
  });
  for (const id of [undefined, 'outro']) {
    assert.equal(await handlePendingReveal(sock, answer(id), msg), true);
    assert.deepEqual(targets, []);
  }
  assert.equal(await handlePendingReveal(sock, answer(promptId), msg), false);
  assert.deepEqual(targets, [group]);
});

test('citação comum e mídia indisponível não iniciam download nem envio', async (t) => {
  const replyText = t.mock.fn(async () => {});
  t.mock.method(console, 'warn', () => {});
  for (const message_vunica of [false, true]) {
    const contentQuotedMsg = {
      type: 'imageMessage',
      message_vunica,
      contentVunica: { imageMessage: {} },
    };
    await revelar.exec({ replyText }, msg, { ...content, quotedMsg: true, contentQuotedMsg }, []);
  }
  assert.equal(replyText.mock.callCount(), 2);
  assert.match(replyText.mock.calls[1].arguments[1], /sem a chave/);
  assert.equal(pendingReveals.size, 0);
});

test('Baileys local processa imagem de teste, citação, atualização parcial e botão privado', async (t) => {
  // Só a imagem de um pixel acima circula entre o upload e o download simulados.
  const path = '/teste.enc';
  const mediaUrl = 'https://mmg.whatsapp.net' + path;
  let uploaded;
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), mediaUrl);
    return new Response(uploaded);
  });
  const generated = await generateWAMessageContent(
    { image, viewOnce: true, mimetype: 'image/png' },
    {
      upload: async (file) => {
        uploaded = await readFile(file);
        return { mediaUrl, directPath: path };
      },
    },
  );
  const original = proto.Message.decode(proto.Message.encode(generated).finish());
  const store = sessionMessageStore(session);
  const author = '321@lid';
  const key = { remoteJid: group, participant: author, id: 'original' };
  store.set({ key, message: original });
  store.set({ key, message: { conversation: '' } });
  assert.equal(sessionMessageStore('outra').get(group, key.id), undefined);
  const input = {
    ...msg,
    message: {
      extendedTextMessage: {
        text: '!revelar',
        contextInfo: { participant: author, stanzaId: key.id },
      },
    },
  };
  t.mock.method(Grupo, 'findOne', async () => null);
  const sent = [];
  const raw = {
    user: { id: '999@s.whatsapp.net' },
    async groupMetadata() {
      return {
        id: group,
        participants: [
          { id: user, admin: 'admin' },
          { id: this.user.id, admin: 'admin' },
        ],
      };
    },
    async sendPresenceUpdate() {},
    async sendMessage(chat, payload, options) {
      sent.push({ chat, payload, options });
      return { key: { id: promptId, remoteJid: chat } };
    },
  };
  const sock = new Socket(raw, session);
  const parsed = await contentMessage(raw, input, store.get);
  assert.equal(parsed.contentQuotedMsg.mediaCache, 'matched');
  assert.equal(parsed.contentQuotedMsg.message_vunica, true);
  await revelar.exec(sock, input, parsed, [], BotData.get());
  assert.equal(fetch.mock.callCount(), 1);
  const buttons = sent.find((call) => call.payload.replyButtons).payload.replyButtons.buttons;
  const click = {
    ...msg,
    message: {
      templateButtonReplyMessage: {
        selectedId: buttons[0].id,
        contextInfo: { stanzaId: promptId },
      },
    },
  };
  await handlePendingReveal(sock, await contentMessage(raw, click, store.get), click);
  const media = sent.filter((call) => call.payload.image);
  assert.deepEqual(
    media.map((call) => call.chat),
    [user],
  );
  assert.equal(media[0].options?.quoted, undefined);
  assert.deepEqual(media[0].payload.image, image);
});
