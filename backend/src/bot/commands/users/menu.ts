import type { ListOptions } from 'baileys';
import type { Command } from '../../../interfaces/index.js';
import { formatListText } from '../../../lib/socket/sendList.js';
import * as menu from '../../../utils/menu.js';
import * as userController from '../../controllers/UserController.js';

const command: Command = {
  name: 'menu',
  description: 'Mostra o menu do bot.',
  category: 'users',
  aliases: ['menu', 'help', 'ajuda'],

  async exec(sock, message, messageContent, args, dataBot, textMessage) {
    const { id_chat, pushName, isGroup, grupo, sender, senderLid } = messageContent;
    const prefix = dataBot.prefix?.trim() || '!';
    const categories = [
      {
        id: '1',
        title: '🖼️ Figurinhas',
        aliases: ['figurinha', 'figurinhas'],
        show: menu.menuFigurinhas,
      },
      {
        id: '2',
        title: '🛠️ Utilidades',
        aliases: ['utilidade', 'utilidades'],
        show: menu.menuUtilidades,
      },
      {
        id: '3',
        title: '📥 Downloads',
        aliases: ['download', 'downloads'],
        show: menu.menuDownload,
      },
      {
        id: '4',
        title: '👥 Grupo',
        aliases: ['grupo', 'grupos'],
        groupOnly: true,
        show: () => menu.menuGrupo(grupo.isAdmin),
      },
      {
        id: '5',
        title: '🎮 Diversão e jogos',
        aliases: ['diversão', 'diversao'],
        show: () => menu.menuDiversao(!!isGroup),
      },
    ];

    const option = args[0]?.toLowerCase().trim();
    if (!option || option === 'texto') {
      const user = await userController.getUser(sender || senderLid);
      const tipo = user?.tipo || 'comum';
      const limit = dataBot.limite_diario?.limite_tipos?.[tipo];
      const plan = limit?.titulo?.trim() || tipo.charAt(0).toUpperCase() + tipo.slice(1);
      let expiration = '';
      if (tipo !== 'comum' && user?.expira_em) {
        const days = Math.ceil((new Date(user.expira_em).getTime() - Date.now()) / 86_400_000);
        expiration =
          days > 0 ? ` (${days} ${days === 1 ? 'dia restante' : 'dias restantes'})` : ' (expirado)';
      }
      const lines = [
        `Olá, *${pushName || 'Usuário'}*! 👋`,
        `Plano — *${plan}${expiration}*`,
        `Comandos usados — *${user?.comandos_total ?? 0}*`,
      ];
      if (dataBot.limite_diario?.status) {
        const daily = limit?.comandos ? `de ${limit.comandos}` : '(sem limite)';
        lines.push(`Hoje — *${user?.comandos_dia ?? 0} ${daily}*`);
      }
      if (isGroup) lines.push(`Advertências — *${user?.advertencia ?? 0}/3*`);

      const rows = categories
        .filter((category) => !category.groupOnly || isGroup)
        .map(({ id, title }) => ({
          id: `${prefix}menu ${id}`,
          title,
          description: `${prefix}menu ${id}`,
        }));
      const list: ListOptions = {
        title: dataBot.name || 'MasterBot',
        body: lines.join('\n'),
        buttonText: 'Ver comandos',
        footer: `Se a lista não abrir, digite ${prefix}menu texto.`,
        sections: [
          { title: 'Categorias', rows },
          {
            title: 'Planos e atendimento',
            rows: [
              {
                id: `${prefix}planos`,
                title: '💎 Planos e vantagens',
                description: `${prefix}planos`,
              },
              { id: `${prefix}pix`, title: '💳 Chave Pix', description: `${prefix}pix` },
              {
                id: `${prefix}contato`,
                title: '👤 Falar com o dono',
                description: `${prefix}contato`,
              },
            ],
          },
        ],
      };
      if (option === 'texto') await sock.sendText(id_chat, formatListText(list));
      else await sock.sendList(id_chat, list);
      return;
    }

    const category = categories.find((item) => item.id === option || item.aliases.includes(option));
    if (!category) {
      await sock.sendText(
        id_chat,
        `Opção inválida. Digite *${prefix}menu* para ver as categorias.`,
      );
      return;
    }
    if (category.groupOnly && !isGroup) {
      await sock.sendText(id_chat, textMessage.outros.permissao.grupo);
      return;
    }

    const text = category.show().trim();
    await sock.sendButtons(id_chat, {
      text,
      footer: `Use ${prefix}menu para voltar às categorias.`,
      buttons: [
        { buttonId: `${prefix}menu`, buttonText: { displayText: '📋 Menu principal' } },
        { buttonId: `${prefix}planos`, buttonText: { displayText: '💎 Planos' } },
        { buttonId: `${prefix}pix`, buttonText: { displayText: '💳 Chave Pix' } },
      ],
      fallbackText: `${text}\n\n*${prefix}menu* • *${prefix}planos* • *${prefix}pix*`,
    });
  },
};

export default command;
