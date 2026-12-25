import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { generateWAMessageContent, patchInteractiveMessageForDevice, proto } from 'baileys';
import { Socket } from '../dist/class/Socket.js';
import { BotData } from '../dist/configs/configBot/BotData.js';
import { findCommand } from '../dist/bot/commands/index.js';
import { commandInfo } from '../dist/bot/messages/messagesObj.js';
import contentMessage from '../dist/bot/messages/contentMessage.js';
import { checkingMessage } from '../dist/bot/messages/checkingMessage.js';
import { checkPermission } from '../dist/bot/messages/checkPermission.js';
import { handlePendingReveal, pendingReveals } from '../dist/bot/commands/admins/revelar.js';
import {
  handleJoinRequest,
  handleResponseButtonsJoinRequest,
} from '../dist/events/handleJoinRequest.js';
import { sendWelcomeSalesMessage } from '../dist/utils/welcomeSalesMessage.js';
import { ownerCache, userCache } from '../dist/utils/caches.js';
import { checkCommandExists } from '../dist/utils/utils.js';
import { verificarCooldown, resetCooldown } from '../dist/utils/cooldownUtils.js';
import Users from '../dist/database/models/User.js';

const user = '5511000000000@s.whatsapp.net';
const owner = '5522000000000@s.whatsapp.net';
const group = '120001@g.us';
const bot = { prefix: '?', name: 'MasterBot', name_admin: 'Admin', commands_pv: true };
const msg = { key: { remoteJid: user, id: 'test' }, message: { conversation: 'Olá' } };

beforeEach(() => {
  BotData.set(bot);
  ownerCache.set('owner_jid', owner);
  ownerCache.set('owner_data', { id_usuario: owner, id_lid: '456@lid' });
  userCache.set(user, { tipo: 'comum' });
});

function capture(overrides = {}) {
  const calls = [];
  const raw = {
    user: { id: '111@s.whatsapp.net' },
    sendPresenceUpdate: async () => {},
    async sendMessage(chatId, content, options) {
      calls.push({ chatId, content, options });
      return { key: { remoteJid: chatId, id: 'sent' } };
    },
    ...overrides,
  };
  return { sock: new Socket(raw, 'test'), raw, calls };
}

async function execute(sock, name, args = [], isGroup = false) {
  const command = findCommand('?', '?' + name);
  const content = {
    id_chat: isGroup ? group : user,
    sender: user,
    grupo: { isAdmin: false },
    isGroup,
  };
  await command.exec(sock, msg, content, args, bot, commandInfo());
}

test('menu nativo identifica categorias privadas e de grupo, inclusive pelos aliases', async () => {
  const { sock, calls } = capture();
  await execute(sock, 'ajuda');
  await execute(sock, 'menu', [], true);
  for (const { chatId, content } of calls) {
    const { listMessage } = await generateWAMessageContent(content, {});
    const ids = listMessage.sections.flatMap((section) => section.rows.map((row) => row.rowId));
    assert.equal(ids.includes('?menu 4'), chatId === group);
    assert.ok(ids.includes('?menu 3'));
    for (const id of ids) assert.ok(findCommand('?', id.split(' ')[0]), id);
    assert.doesNotMatch(listMessage.description, /undefined|null/);
  }
  await execute(sock, 'menu', ['texto']);
  assert.match(calls.at(-1).content.text, /\?menu 3/);
  assert.doesNotMatch(calls.at(-1).content.text, /\?menu 4/);
  await execute(sock, 'menu', ['4']);
  assert.equal(calls.at(-1).content.text, commandInfo().outros.permissao.grupo);
  await execute(sock, 'menu', ['downloads']);
  assert.match(calls.at(-1).content.replyButtons.body, /\?play/);
});

test('Pix no privado mantém o botão de cópia no celular e na Web', async () => {
  const { sock, calls } = capture();
  await execute(sock, 'pix');
  assert.equal(calls.length, 1);
  const wire = await generateWAMessageContent(calls[0].content, {
    upload: async () => ({ mediaUrl: 'https://example.invalid/pix.enc', directPath: '/pix.enc' }),
  });
  const phone = patchInteractiveMessageForDevice(wire, user).documentWithCaptionMessage?.message
    ?.interactiveMessage;
  assert.ok(phone?.header.imageMessage, 'O celular precisa de mídia para manter o botão');
  const web = patchInteractiveMessageForDevice(
    wire,
    '5511000000000:2@s.whatsapp.net',
  ).interactiveMessage;
  const key = calls[0].content.interactive.nativeFlow.buttons[0].code;
  for (const device of [phone, web]) {
    assert.ok(key && device.body.text.includes(key));
    const [button] = device.nativeFlowMessage.buttons;
    assert.equal(button.name, 'cta_copy');
    assert.equal(JSON.parse(button.buttonParamsJson).copy_code, key);
    assert.equal(JSON.parse(button.buttonParamsJson).display_text, 'Copiar chave Pix');
  }
});

test('Pix em grupo mantém o botão e a chave em texto sem enviar imagem', async () => {
  const { sock, calls } = capture();
  await execute(sock, 'pix', [], true);
  const { interactiveMessage } = await generateWAMessageContent(calls[0].content, {});
  assert.ok(!interactiveMessage.header?.imageMessage);
  const [button] = interactiveMessage.nativeFlowMessage.buttons;
  assert.equal(button.name, 'cta_copy');
  assert.ok(interactiveMessage.body.text.includes(JSON.parse(button.buttonParamsJson).copy_code));
});

test('payment_info envia um pedido Pix sem valor com e sem imagem para celular e Web', async () => {
  const { sock, calls } = capture();
  await execute(sock, 'pix');
  const normal = calls.pop().content.interactive;
  const key = normal.nativeFlow.buttons[0].code;
  const cmd = findCommand('?', '?payment');
  assert.equal(findCommand('?', '?payment_info'), cmd);
  const references = new Set();
  for (const [jid, args] of [
    [owner, []],
    [owner, ['image']],
    ['456@lid', ['imagem']],
  ]) {
    const ctx = { isOwnerBot: true, id_chat: jid, isGroup: false };
    assert.equal(await checkPermission(sock, msg, cmd, ctx, bot), true);
    await cmd.exec(sock, msg, ctx, args, bot, commandInfo());
    assert.equal(calls.length, 2);
    const [card, status] = calls.splice(0);
    assert.equal(card.chatId, jid);
    assert.equal(status.chatId, jid);
    assert.match(status.content.text, args.length ? /com imagem/ : /sem imagem/);
    const wire = await generateWAMessageContent(card.content, {
      upload: async () => ({ mediaUrl: 'https://example.invalid/pix.enc', directPath: '/pix.enc' }),
    });
    let reference;
    for (const device of [jid, jid.replace('@', ':2@')]) {
      const patched = patchInteractiveMessageForDevice(wire, device);
      const { interactiveMessage } = proto.Message.decode(proto.Message.encode(patched).finish());
      assert.equal(!!interactiveMessage.header?.imageMessage, args.length === 1);
      assert.match(interactiveMessage.body.text, /Não faça pagamento/);
      const { buttons } = interactiveMessage.nativeFlowMessage;
      assert.equal(buttons.length, 1);
      assert.equal(buttons[0].name, 'payment_info');
      const params = JSON.parse(buttons[0].buttonParamsJson);
      const { order, reference_id, payment_settings } = params;
      assert.equal(order?.order_type, 'ORDER_WITHOUT_AMOUNT');
      assert.equal(order.status, 'payment_requested');
      assert.equal(params.currency, 'BRL');
      assert.equal(params.type, 'physical-goods');
      assert.match(reference_id, /^[A-Z0-9]+$/);
      reference ??= reference_id;
      assert.equal(reference_id, reference);
      const zero = { value: 0, offset: 1 };
      assert.deepEqual(params.total_amount, zero);
      assert.deepEqual(order.subtotal, zero);
      assert.equal(order.items.length, 1);
      assert.deepEqual(order.items[0].amount, zero);
      assert.equal(order.items[0].quantity, 0);
      assert.match(order.items[0].retailer_id, /^custom-item-.+/);
      assert.equal(payment_settings.length, 2);
      assert.deepEqual(payment_settings[1], { type: 'cards', cards: { enabled: false } });
      assert.match(
        params.external_payment_configurations[0].payment_instruction,
        /Não faça pagamento/,
      );
      const { type, pix_static_code: pix } = payment_settings[0];
      assert.equal(type, 'pix_static_code');
      assert.equal(pix.key, key);
      assert.equal(pix.key_type, 'EVP');
      assert.ok(pix.merchant_name && normal.body.includes(pix.merchant_name));
    }
    assert.ok(!references.has(reference));
    references.add(reference);
  }
});

test('payment bloqueia terceiros, grupos e parâmetros que alterariam o Pix', async () => {
  const { sock, calls } = capture();
  const cmd = findCommand('?', '?payment');
  const ctx = { id_chat: user, isOwnerBot: false };
  assert.equal(await checkPermission(sock, msg, cmd, ctx, bot), false);
  await cmd.exec(sock, msg, ctx, [], bot);
  await cmd.exec(sock, msg, { id_chat: group, isGroup: true, isOwnerBot: true }, [], bot);
  await cmd.exec(sock, msg, { id_chat: owner, isOwnerBot: true }, ['outra-chave'], bot);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(({ content }) => content.text && !content.interactive));
  assert.match(calls[1].content.text, /privado/);
  assert.match(calls[2].content.text, /\?payment imagem/);
});

test('payment avisa quando o envio falha e não substitui o cartão por outro botão', async () => {
  for (const failure of ['reject', 'empty']) {
    const attempts = [];
    const { sock } = capture({
      async sendMessage(jid, content) {
        attempts.push(content);
        if (content.text) return { key: { remoteJid: jid, id: 'status' } };
        if (failure === 'reject') throw new Error('falha simulada');
      },
    });
    const cmd = findCommand('?', '?payment');
    await cmd.exec(sock, msg, { id_chat: owner, isOwnerBot: true }, [], bot);
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0].interactive.nativeFlow.buttons[0].name, 'payment_info');
    assert.match(attempts[1].text, /Não consegui confirmar/);
  }
});

test('planos preservam a citação e a mensagem de boas-vindas oferece comandos válidos', async () => {
  const { sock, calls } = capture();
  await execute(sock, 'planos');
  assert.equal(calls[0].options.quoted, msg);
  assert.equal(await sendWelcomeSalesMessage(sock, user, 'Ana', '?'), true);
  assert.equal(calls.length, 2);
  for (const { content } of calls) {
    const { interactiveMessage } = await generateWAMessageContent(content, {});
    const ids = interactiveMessage.nativeFlowMessage.buttons.map(
      (b) => JSON.parse(b.buttonParamsJson).id,
    );
    assert.ok(ids.includes('?contato') && ids.includes('?pix'));
    for (const id of ids) assert.ok(findCommand('?', id), id);
  }
});

test('falha interativa tenta texto uma vez com chave, atalhos, menções e citação', async () => {
  const attempts = [];
  const { sock } = capture({
    async sendMessage(jid, content, options) {
      attempts.push({ content, options });
      if (content.text) return { key: { remoteJid: jid } };
      return undefined;
    },
  });
  await execute(sock, 'pix');
  await execute(sock, 'menu');
  await execute(sock, 'planos');
  await sock.replyButtonsWithImage(
    group,
    {
      caption: 'Olá!',
      mentions: [user],
      buttons: [{ buttonId: '?menu', buttonText: { displayText: 'Menu' } }],
    },
    Buffer.from('image'),
  );
  assert.equal(attempts.length, 8);
  assert.ok(
    attempts[1].content.text.includes(attempts[0].content.interactive.nativeFlow.buttons[0].code),
  );
  assert.match(attempts[3].content.text, /\?menu 3/);
  assert.equal(attempts[5].options.quoted, msg);
  assert.ok(Buffer.isBuffer(attempts[6].content.replyButtons.header.image));
  assert.deepEqual(attempts[7].content.mentions, [user]);
  assert.equal(attempts[7].content.text, 'Olá!');
});

test('respostas por botão, modelo, lista ou JSON preservam prefixo, ID e argumentos', async () => {
  const { raw } = capture();
  const id = '?menu 3';
  for (const message of [
    { buttonsResponseMessage: { selectedButtonId: id, selectedDisplayText: 'Downloads' } },
    { templateButtonReplyMessage: { selectedId: id, selectedDisplayText: 'Downloads' } },
    { listResponseMessage: { singleSelectReply: { selectedRowId: id }, title: 'Downloads' } },
    {
      ephemeralMessage: {
        message: {
          interactiveResponseMessage: {
            nativeFlowResponseMessage: { paramsJson: JSON.stringify({ id }) },
          },
        },
      },
    },
  ]) {
    const parsed = await contentMessage(raw, { ...msg, message });
    assert.equal(parsed.command, '?menu');
    assert.deepEqual(parsed.args, ['3']);
    assert.equal(parsed.textReceived, '3');
  }
  const malformed = await contentMessage(raw, {
    ...msg,
    message: {
      interactiveResponseMessage: {
        nativeFlowResponseMessage: { paramsJson: '?pix' },
        body: { text: '?pix' },
      },
    },
  });
  assert.equal(malformed.command, '');
  assert.equal((await checkCommandExists(bot, 'menu')).exists, false);
  assert.equal((await checkCommandExists(bot, '?help')).exists, true);
});

test('comando dono retorna o contato correto no privado e LID não vira telefone falso', async () => {
  const { sock, calls } = capture();
  await execute(sock, 'dono');
  assert.match(calls[0].content.text, /wa\.me\/5522000000000/);
  ownerCache.set('owner_jid', '456@lid');
  await execute(sock, 'contato');
  assert.doesNotMatch(calls[1].content.text, /wa\.me/);
  assert.deepEqual(calls[1].content.mentions, ['456@lid']);
});

test('comandos exclusivos do dono preservam a permissão por telefone e LID', async () => {
  const { sock, raw } = capture();
  for (const name of ['?adminsession', '?adddias']) {
    const cmd = findCommand('?', name);
    assert.equal(cmd.onlyMaster, true);
    for (const remoteJid of [user, owner, '456@lid', '456@s.whatsapp.net']) {
      const parsed = await contentMessage(raw, { ...msg, key: { remoteJid } });
      assert.equal(
        await checkPermission(sock, msg, cmd, parsed, bot),
        [owner, '456@lid'].includes(remoteJid),
      );
    }
  }
});

test('boas-vindas ignoram o dono, reações e interações, e liberam nova tentativa se o envio falhar', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  const { sock, raw } = capture({ sendMessage: async () => undefined });
  const read = t.mock.method(Users, 'findAll', async () => [
    { id_usuario: user, tipo: 'comum', last_auto_reply_at: null },
  ]);
  const write = t.mock.method(Users, 'update', async () => [1]);
  for (const input of [
    { ...msg, key: { remoteJid: '456@lid' } },
    { ...msg, message: { reactionMessage: { text: '👍' } } },
    { ...msg, message: { buttonsResponseMessage: { selectedButtonId: 'externo' } } },
  ])
    await checkingMessage(sock, input, await contentMessage(raw, input));
  assert.equal(read.mock.callCount(), 0);
  await checkingMessage(sock, msg, await contentMessage(raw, msg));
  assert.equal(logged.mock.callCount(), 1);
  assert.equal(write.mock.callCount(), 2);
  assert.equal(write.mock.calls[1].arguments[0].last_auto_reply_at, null);
});

test('um contato simultâneo por telefone e LID recebe só uma saudação, inclusive após o intervalo antigo', async (t) => {
  const { sock, raw, calls } = capture();
  const record = { id_usuario: user, id_lid: '555@lid', tipo: 'comum', last_auto_reply_at: null };
  t.mock.method(Users, 'findAll', async () => [{ ...record }]);
  t.mock.method(Users, 'update', async (values, { where }) => {
    assert.equal(where.id_usuario, user);
    assert.equal(where.last_auto_reply_at, null);
    if (record.last_auto_reply_at) return [0];
    Object.assign(record, values);
    return [1];
  });
  const first = await contentMessage(raw, msg);
  const second = await contentMessage(raw, { ...msg, key: { remoteJid: record.id_lid } });
  await Promise.all([checkingMessage(sock, msg, first), checkingMessage(sock, msg, second)]);
  record.last_auto_reply_at = new Date(0);
  await checkingMessage(sock, msg, second);
  assert.equal(calls.length, 1);
});

test('um clique no menu não escolhe o destino de uma solicitação pendente', async (t) => {
  pendingReveals.set('pending', { id_chat: group });
  t.after(() => pendingReveals.clear());
  const content = { id_chat: group, interaction: { id: '?menu 1' }, textReceived: '1' };
  assert.equal(await handlePendingReveal({}, content, msg), true);
});

test('pedidos de entrada exigem citação válida e administrador, sem repetir a ação', async () => {
  let count = 0;
  const sock = {
    session_name: 'test',
    getGroupMetadata: async () => ({ participants: [{ id: owner, admin: 'admin' }] }),
    sendButtonsJoinRequets: async () => ({ key: { id: 'pending' } }),
    acceptGroupRequestParticipantsUpdate: async () => {
      count++;
      return [{ status: '200' }];
    },
    sendText: async () => {},
    sendTextWithMentions: async () => {},
    deleteMessageJoinRequest: async () => {},
  };
  await handleJoinRequest(sock, { id: group, participant: user, action: 'created' });
  const answer = (participant, quotedId) =>
    handleResponseButtonsJoinRequest(
      sock,
      { key: { participant, remoteJid: group } },
      { id: 'accept_' + user, quotedId },
    );
  await answer(owner, 'outra');
  await answer(user, 'pending');
  assert.equal(count, 0);
  await Promise.all([answer(owner, 'pending'), answer(owner, 'pending')]);
  assert.equal(count, 1);
});

test('navegação tem intervalo próprio e mantém o bloqueio dos demais comandos', async (t) => {
  const { sock } = capture();
  t.after(() => resetCooldown(user));
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const allowed = (navigation) => verificarCooldown(sock, user, 'comum', 'Ana', user, navigation);
  assert.equal(await allowed(false), true);
  assert.equal(await allowed(true), true);
  assert.equal(await allowed(true), false);
  now += 2001;
  assert.equal(await allowed(true), true);
  assert.equal(await allowed(false), false);
});
