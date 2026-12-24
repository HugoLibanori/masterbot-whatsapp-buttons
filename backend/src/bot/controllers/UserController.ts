import Sequelize, { Op } from 'sequelize';
import moment from 'moment-timezone';

import Users from '../../database/models/User.js';
import { User } from '../../interfaces/index.js';
import Bot from '../../database/models/Bot.js';
import { resetCooldown } from '../../utils/cooldownUtils.js';
import { getClientDB } from '../../database/index.js';
import { userCache, ownerCache } from '../../utils/caches.js';

export const resetOwnerBySession = async (sessionName: string) => {
  getClientDB(sessionName);

  await Users.update({ tipo: 'comum' }, { where: { tipo: 'donosession' } });
};

export const updateOwnerBySession = async (sessionName: string, id_usuario: string) => {
  if (!id_usuario) return;
  getClientDB(sessionName);

  await Users.update(
    { tipo: 'donosession' },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );
};

export const registerOwnerBySession = async (sessionName: string, id_usuario: string) => {
  await resetOwnerBySession(sessionName);
  await updateOwnerBySession(sessionName, id_usuario);
};

export const getOwnerBySession = async (sessionName: string): Promise<string | null> => {
  getClientDB(sessionName);

  const owner = await Users.findOne({ where: { tipo: 'donosession' } });
  return owner?.id_usuario || null;
};

export const registerUser = async (sender: string, senderLid: string, pushName: string) => {
  const user: User = {
    id_usuario: sender,
    id_lid: senderLid,
    nome: pushName,
    comandos_total: 0,
    comandos_dia: 0,
    tipo: 'comum',
    advertencia: 0,
    pack: null,
    autor: null,
    expira_em: null,
    plano_ativo: false,
  };
  return await Users.create(user);
};

export const getUser = async (id: string, useCache = true): Promise<User | null> => {
  if (!id) return null;
  if (useCache) {
    const cached = userCache.get<User>(id);
    if (cached) return cached;
  }
  const user = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id }, { id_lid: id }],
    },
  });

  if (!user) return null;
  const plain = user.get({ plain: true });

  // Se o usuário possui comandos_dia registrados, mas updated_at é de um dia anterior (horário de Brasília),
  // reseta automaticamente para 0 no banco e no objeto retornado
  if (plain.comandos_dia > 0 && plain.updated_at) {
    const lastUpdate = moment(plain.updated_at).tz('America/Sao_Paulo');
    const today = moment().tz('America/Sao_Paulo');
    if (!lastUpdate.isSame(today, 'day')) {
      await Users.update(
        { comandos_dia: 0 },
        {
          where: {
            [Op.or]: [{ id_usuario: id }, { id_lid: id }],
          },
        },
      );
      plain.comandos_dia = 0;
    }
  }

  userCache.set(id, plain);
  if (plain.id_usuario && plain.id_usuario !== id) userCache.set(plain.id_usuario, plain);
  if (plain.id_lid && plain.id_lid !== id) userCache.set(plain.id_lid, plain);

  return plain;
};

export const getAllUsers = async (): Promise<string[]> => {
  const rows = await Users.findAll({ attributes: ['id_usuario'], raw: true });
  return rows.map((r) => String(r.id_usuario)).filter(Boolean);
};

export const getUserLid = async (id_usuario: string): Promise<string | null> => {
  if (!id_usuario) return null;
  const cached = userCache.get<User>(id_usuario);
  if (cached?.id_lid) return cached.id_lid;
  const user = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  return user ? user.get({ plain: true }).id_lid : null;
};

export const getOwner = async (): Promise<string> => {
  const cached = ownerCache.get<string>('owner_jid');
  if (cached) return cached;
  const owner = await Users.findOne({ where: { tipo: 'dono' } });
  const jid = owner ? owner.get({ plain: true }).id_usuario : 'Sem dono';
  ownerCache.set('owner_jid', jid);
  return jid;
};

export const getOwnerData = async (): Promise<User | null> => {
  const cached = ownerCache.get<User>('owner_data');
  if (cached) return cached;
  const owner = await Users.findOne({ where: { tipo: 'dono' } });
  const data = owner ? owner.get({ plain: true }) : null;
  if (data) {
    ownerCache.set('owner_data', data);
    ownerCache.set('owner_jid', data.id_usuario);
  }
  return data;
};

export const getPack = async (id_usuario: string): Promise<string | null> => {
  if (!id_usuario) return null;
  const pack = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  return pack ? pack.get({ plain: true }).pack : null;
};

export const updateLid = async (id_usuario: string, id_lid: string): Promise<string | null> => {
  if (!id_usuario) return null;
  userCache.del(id_usuario);
  const user = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  if (!user) return null;
  await user.update({ id_lid });
  return user.get({ plain: true }).id_lid;
};

export const updatePack = async (id_usuario: string, texto: string): Promise<string | null> => {
  if (!id_usuario) return null;
  const pack = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  if (!pack) return null;
  await pack.update({ pack: texto });
  return pack.get({ plain: true }).pack;
};

export const getAuthor = async (id_usuario: string): Promise<string | null> => {
  if (!id_usuario) return null;
  const author = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  return author ? author.get({ plain: true }).autor : null;
};

export const updateAuthor = async (id_usuario: string, texto: string): Promise<string | null> => {
  if (!id_usuario) return null;
  const autor = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  if (!autor) return null;
  await autor.update({ autor: texto });
  return autor.get({ plain: true }).autor;
};

export const changeWarning = async (id_usuario: string, advertencia: number) => {
  if (!id_usuario) return;
  const user = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  if (!user) return;
  await user.update({ advertencia: user.advertencia + advertencia });
};

export const getUserWarning = async (id_usuario: string): Promise<number> => {
  if (!id_usuario) return 0;
  const advertencia = await Users.findOne({
    where: {
      [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
    },
  });
  return advertencia ? advertencia.get({ plain: true }).advertencia : 0;
};

export const resetWarn = async (id_usuario: string) => {
  if (!id_usuario) return;
  userCache.del(id_usuario);
  await Users.update(
    { advertencia: 0 },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );
};

export const resetOwner = async () => {
  ownerCache.del(['owner_data', 'owner_jid']);
  await Users.update({ tipo: 'comum' }, { where: { tipo: 'dono' } });
};

export const updateOwner = async (id_usuario: string) => {
  if (!id_usuario) return;
  ownerCache.del(['owner_data', 'owner_jid']);
  userCache.del(id_usuario);
  await Users.update(
    { tipo: 'dono' },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );
};

export const registerOwner = async (id_usuario: string) => {
  await resetOwner();
  await updateOwner(id_usuario);
};

export const cleanType = async (tipo: string, botInfo: Partial<Bot>) => {
  let { limite_diario } = botInfo;
  if (
    !limite_diario?.limite_tipos[tipo as keyof typeof limite_diario.limite_tipos] ||
    tipo === 'comum' ||
    tipo === 'dono'
  )
    return false;
  await Users.update({ tipo: 'comum' }, { where: { tipo } });
  return true;
};

export const getUsersType = async (tipo: string): Promise<Users[]> => {
  return await Users.findAll({ where: { tipo } });
};

export const changeUserType = async (id_usuario: string, tipo: string) => {
  if (!id_usuario) return;
  userCache.del(id_usuario);
  await Users.update(
    { tipo },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );

  resetCooldown(id_usuario);
};

export const setUserPlan = async (id_usuario: string, tipo: 'premium' | 'vip', dias: number) => {
  if (isNaN(dias) || dias < 0) {
    throw new Error('O valor de dias é inválido.');
  }

  let expiraEm = null;

  if (dias > 0) {
    expiraEm = new Date();
    expiraEm.setDate(expiraEm.getDate() + dias);
  }

  userCache.del(id_usuario);
  await Users.update(
    {
      tipo,
      plano_ativo: true,
      expira_em: expiraEm, // <= se dias = 0 vem null
    },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );

  resetCooldown(id_usuario);

  return expiraEm;
};

export const checkUserExpiration = async (id_usuario: string) => {
  if (!id_usuario) return false;
  const user = await getUser(id_usuario);
  if (!user || !user.expira_em) return false;

  const agora = new Date();
  if (user.expira_em <= agora && user.plano_ativo) {
    await Users.update(
      { tipo: 'comum', plano_ativo: false, expira_em: null },
      {
        where: {
          [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
        },
      },
    );
    return true;
  }

  return false;
};

export const checkAllExpirations = async () => {
  const agora = new Date();
  const expirados = await Users.findAll({
    where: {
      plano_ativo: true,
      expira_em: { [Op.lte]: agora },
    },
  });

  for (const user of expirados) {
    await Users.update(
      { tipo: 'comum', plano_ativo: false, expira_em: null },
      { where: { id_usuario: user.id_usuario } },
    );
  }

  return expirados.length;
};

export const alterarTipoUsuario = async (
  id_usuario: string,
  tipo: string,
  botInfo: Partial<Bot>,
) => {
  let { limite_diario } = botInfo;
  if (!limite_diario) return false;
  if (
    limite_diario.limite_tipos[tipo as keyof typeof limite_diario.limite_tipos] &&
    tipo !== 'dono'
  ) {
    await changeUserType(id_usuario, tipo);
    return true;
  }
  return false;
};

export const resetCommandsDay = async () => {
  userCache.flushAll();
  await Users.update({ comandos_dia: 0 }, { where: {} });
};

export const resetUserDayCommands = async (id_usuario: string) => {
  if (!id_usuario) return;
  userCache.del(id_usuario);
  await Users.update(
    { comandos_dia: 0 },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );
};

export const limparComandos = async (qtd = 0) => {
  userCache.flushAll();
  await Users.update({ comandos_total: qtd, comandos_dia: qtd }, { where: {} });
  return true;
};

export const updateName = async (id_usuario: string, nome: string) => {
  if (!id_usuario) return;
  userCache.del(id_usuario);
  await Users.update(
    { nome },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );
};

export const claimWelcome = async (userId: string, lid?: string | null) => {
  const ids = lid && lid !== userId ? [userId, lid] : [userId];
  const contacts = await Users.findAll({
    attributes: ['id_usuario', 'tipo', 'last_auto_reply_at'],
    where: { [Op.or]: [{ id_usuario: ids }, { id_lid: ids }] },
  });
  const owners = ['dono', 'donosession'];
  if (contacts.some((user) => owners.includes(user.tipo) || user.last_auto_reply_at)) return null;

  const contact = contacts.find((user) => user.id_usuario === userId) ?? contacts[0];
  if (!contact) return null;

  // Apenas uma mensagem concorrente pode reservar o primeiro envio.
  const [claimed] = await Users.update(
    { last_auto_reply_at: new Date() },
    {
      where: {
        id_usuario: contact.id_usuario,
        tipo: { [Op.notIn]: owners },
        last_auto_reply_at: null,
      },
    },
  );
  return claimed ? contact.id_usuario : null;
};

export const releaseWelcome = async (id_usuario: string) => {
  await Users.update({ last_auto_reply_at: null }, { where: { id_usuario } });
};

export const verificarUltrapassouLimiteComandos = async (
  id_usuario: string,
  botInfo: Partial<Bot>,
) => {
  let usuario = await getUser(id_usuario);
  if (!usuario) return false;

  if (botInfo?.limite_diario?.limite_tipos) {
    const tipo = usuario.tipo as keyof typeof botInfo.limite_diario.limite_tipos;
    const maxComandos = botInfo.limite_diario.limite_tipos[tipo]?.comandos || 0;
    if (!maxComandos) return false;
    return usuario.comandos_dia >= maxComandos;
  }
  return false;
};

export const addContagemDiaria = async (id_usuario: string) => {
  if (!id_usuario) return;
  userCache.del(id_usuario);
  await Users.update(
    {
      comandos_total: Sequelize.literal('comandos_total + 1'),
      comandos_dia: Sequelize.literal('comandos_dia + 1'),
    },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );
};

export const addContagemTotal = async (id_usuario: string) => {
  if (!id_usuario) return;
  userCache.del(id_usuario);
  await Users.update(
    { comandos_total: Sequelize.literal('comandos_total + 1') },
    {
      where: {
        [Op.or]: [{ id_usuario: id_usuario }, { id_lid: id_usuario }],
      },
    },
  );
};
