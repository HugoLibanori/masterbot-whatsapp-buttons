import { isLidUser, jidNormalizedUser } from 'baileys';
import type { Command } from '../../../interfaces/index.js';
import { getOwner } from '../../controllers/UserController.js';

const command: Command = {
  name: 'contato',
  description: 'Mostra o contato do responsável pelo bot.',
  category: 'users',
  aliases: ['contato'],

  async exec(sock, message, { id_chat }) {
    const owner = await getOwner();
    let jid = jidNormalizedUser(/^\d+$/.test(owner) ? `${owner}@s.whatsapp.net` : owner);
    if (isLidUser(jid)) {
      const { signalRepository } = await sock.getInstance();
      const phone = await signalRepository?.lidMapping?.getPNForLID(jid).catch(() => null);
      if (phone) jid = jidNormalizedUser(phone);
    }

    // Um LID não é um telefone e não pode ser usado em um link wa.me.
    if (/^\d+@s\.whatsapp\.net$/.test(jid)) {
      const phone = jid.split('@')[0];
      await sock.replyText(
        id_chat,
        `💬 Fale com o responsável pelo bot em https://wa.me/${phone}`,
        message,
      );
    } else if (isLidUser(jid)) {
      await sock.replyWithMentions(
        id_chat,
        `💬 Responsável pelo bot — @${jid.split('@')[0]}`,
        [jid],
        message,
      );
    } else {
      await sock.replyText(id_chat, 'O contato do responsável ainda não foi configurado.', message);
    }
  },
};

export default command;
