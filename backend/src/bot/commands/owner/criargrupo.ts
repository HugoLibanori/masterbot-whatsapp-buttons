import * as types from '../../../types/BaileysTypes/index.js';
import { ISocket } from '../../../types/MyTypes/index.js';
import { CommandReturn, MessageContent, Command, Bot } from '../../../interfaces/index.js';
import * as grupoController from '../../controllers/GrupoController.js';

const command: Command = {
  name: 'criargrupo',
  description: 'Cria um novo grupo no WhatsApp com o bot e o dono.',
  category: 'owner',
  aliases: ['criargrupo', 'novogrupo'],
  group: false,
  admin: false,
  owner: true,
  isBotAdmin: false,

  exec: async (
    sock: ISocket,
    message: types.MyWAMessage,
    messageContent: MessageContent,
    args: string[],
    dataBot: Partial<Bot>,
    textMessage,
  ): Promise<CommandReturn> => {
    const { id_chat, sender, senderLid } = messageContent;
    const prefix = dataBot.prefix || '!';

    if (!args.length) {
      await sock.replyText(
        id_chat,
        `❌ *Uso incorreto!*\n\n` +
          `📌 Sintaxe: *\`${prefix}criargrupo Nome do Grupo\`*\n` +
          `💡 Exemplo: *\`${prefix}criargrupo Família & Amigos\`*\n` +
          `👥 Você também pode mencionar outros contatos: *\`${prefix}criargrupo Nome @contato\`*`,
        message,
      );
      return { status: false };
    }

    try {
      await sock.sendReact(message.key, '⏳', id_chat);

      // Limpa menções do nome do grupo caso tenham sido enviadas no texto
      let nomeGrupo = args.join(' ').replace(/@\d+/g, '').trim();

      if (!nomeGrupo) {
        nomeGrupo = 'Novo Grupo';
      }

      // WhatsApp aceita no máximo 100 caracteres no nome do grupo
      if (nomeGrupo.length > 100) {
        nomeGrupo = nomeGrupo.substring(0, 100);
      }

      // Participantes iniciais: o dono que executou o comando + quaisquer menções
      const participantesSet = new Set<string>();

      const ownerJid = sender || senderLid;
      if (ownerJid) {
        participantesSet.add(ownerJid);
      }

      const rawMentions =
        messageContent.grupo?.mentionedJid ||
        (message.message?.extendedTextMessage?.contextInfo?.mentionedJid as string[]) ||
        [];

      if (rawMentions && rawMentions.length > 0) {
        for (const m of rawMentions) {
          if (m) participantesSet.add(m);
        }
      }

      const participantes = Array.from(participantesSet);

      if (!participantes.length) {
        await sock.replyText(
          id_chat,
          '❌ Não foi possível identificar o participante para criar o grupo.',
          message,
        );
        return { status: false };
      }

      // Cria o grupo no WhatsApp
      const groupMeta: any = await sock.groupCreate(nomeGrupo, participantes);

      if (!groupMeta || !groupMeta.id) {
        await sock.sendReact(message.key, '❌', id_chat);
        await sock.replyText(id_chat, '❌ Erro ao criar o grupo no WhatsApp.', message);
        return { status: false };
      }

      // Promove o dono a admin do grupo recém-criado
      if (ownerJid) {
        try {
          await sock.promoteParticipant(groupMeta.id, ownerJid);
        } catch (promoteErr) {
          console.warn('[criargrupo] Não foi possível promover o dono a admin:', promoteErr);
        }
      }

      // Registra o novo grupo na base de dados do bot
      try {
        await grupoController.registerGroupsInital([groupMeta]);
      } catch (dbErr) {
        console.warn('[criargrupo] Erro ao cadastrar grupo no banco:', dbErr);
      }

      // Obtém o link de convite do grupo
      let linkConvite = '';
      try {
        linkConvite = (await sock.getLinkGroup(groupMeta.id)) || '';
      } catch (linkErr) {
        console.warn('[criargrupo] Erro ao obter link de convite:', linkErr);
      }

      await sock.sendReact(message.key, '✅', id_chat);

      const adminNum = (ownerJid || '').replace(/@.*$/, '');
      const mentionJids: string[] = [];
      if (sender) mentionJids.push(sender);
      if (senderLid && senderLid !== sender) mentionJids.push(senderLid);

      let resposta =
        `🎉 *GRUPO CRIADO COM SUCESSO!*\n\n` +
        `📛 *Nome:* ${nomeGrupo}\n` +
        `👑 *Admin:* @${adminNum}\n`;

      if (linkConvite) {
        resposta += `\n🔗 *Link de convite:*\n${linkConvite}`;
      } else {
        resposta += `\n💡 _O link pode ser gerado depois com ${prefix}link dentro do grupo._`;
      }

      await sock.sendTextWithMentions(id_chat, resposta, mentionJids);
      return { status: true };
    } catch (err: any) {
      console.error('Erro ao executar criargrupo:', err);
      await sock.sendReact(message.key, '❌', id_chat);
      await sock.replyText(
        id_chat,
        `❌ Erro ao criar o grupo: ${err?.message || 'Falha na comunicação com o WhatsApp.'}`,
        message,
      );
      return { status: false };
    }
  },
};

export default command;
