import { QueryInterface, QueryTypes } from 'sequelize';
import { getClientDB } from '../database/index.js';
import { XPService } from './XPService.js';
import Users from '../database/models/User.js';

export interface ReferralStats {
  code: string;
  totalInvited: number;
  totalXpEarned: number;
}

export class ReferralService {
  private static initializedSessions = new Set<string>();

  static async init(sessionName: string): Promise<void> {
    if (this.initializedSessions.has(sessionName)) return;

    const db = getClientDB(sessionName);
    const qi: QueryInterface = db.getQueryInterface();

    // 1. Tabela de códigos gerados para cada usuário
    try {
      await qi.describeTable('referral_codes');
    } catch (_) {
      await qi.createTable('referral_codes', {
        user_id: { type: 'VARCHAR(255)', primaryKey: true, allowNull: false },
        code: { type: 'VARCHAR(32)', allowNull: false, unique: true },
        created_at: {
          type: 'DATETIME',
          allowNull: false,
          defaultValue: db.literal('CURRENT_TIMESTAMP'),
        },
      } as any);

      try {
        await db.query('CREATE UNIQUE INDEX idx_ref_code ON referral_codes (code)');
      } catch {}
    }

    // 2. Tabela de indicações consumidas
    try {
      await qi.describeTable('referrals');
    } catch (_) {
      await qi.createTable('referrals', {
        id: { type: 'BIGINT UNSIGNED', primaryKey: true, autoIncrement: true },
        referrer_id: { type: 'VARCHAR(255)', allowNull: false },
        referred_id: { type: 'VARCHAR(255)', allowNull: false, unique: true },
        code: { type: 'VARCHAR(32)', allowNull: false },
        created_at: {
          type: 'DATETIME',
          allowNull: false,
          defaultValue: db.literal('CURRENT_TIMESTAMP'),
        },
      } as any);

      try {
        await db.query('CREATE UNIQUE INDEX idx_ref_referred ON referrals (referred_id)');
      } catch {}
      try {
        await db.query('CREATE INDEX idx_ref_referrer ON referrals (referrer_id)');
      } catch {}
    }

    this.initializedSessions.add(sessionName);
  }

  // Gera código amigável sem caracteres ambíguos (0, O, 1, I)
  private static generateRandomSuffix(): string {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let res = '';
    for (let i = 0; i < 4; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  }

  // Normaliza entradas: '84k2', 'ref84k2', 'REF-84K2' -> 'REF-84K2'
  static normalizeCode(raw: string): string {
    let clean = raw.toUpperCase().trim().replace(/[^A-Z0-9]/g, '');
    if (!clean.startsWith('REF')) {
      clean = 'REF' + clean;
    }
    if (clean.length >= 7) {
      return clean.slice(0, 3) + '-' + clean.slice(3, 7);
    }
    return clean;
  }

  // Obtém ou cria o código do usuário
  static async getOrCreateCode(sessionName: string, userId: string): Promise<ReferralStats> {
    await this.init(sessionName);
    const db = getClientDB(sessionName);

    // 1. Busca código existente
    const existing: any[] = await db.query(
      'SELECT code FROM referral_codes WHERE user_id = :userId LIMIT 1',
      {
        replacements: { userId },
        type: QueryTypes.SELECT,
      },
    );

    let code = existing.length > 0 ? existing[0].code : '';

    if (!code) {
      // 2. Gera novo código único
      let attempts = 0;
      while (attempts < 10) {
        const candidate = `REF-${this.generateRandomSuffix()}`;
        const check: any[] = await db.query(
          'SELECT code FROM referral_codes WHERE code = :candidate LIMIT 1',
          {
            replacements: { candidate },
            type: QueryTypes.SELECT,
          },
        );

        if (check.length === 0) {
          code = candidate;
          await db.query(
            'INSERT INTO referral_codes (user_id, code, created_at) VALUES (:userId, :code, NOW())',
            {
              replacements: { userId, code },
              type: QueryTypes.INSERT,
            },
          );
          break;
        }
        attempts++;
      }
    }

    // 3. Busca estatísticas de quantos indicou
    const countRes: any[] = await db.query(
      'SELECT COUNT(*) as total FROM referrals WHERE referrer_id = :userId',
      {
        replacements: { userId },
        type: QueryTypes.SELECT,
      },
    );

    const totalInvited = countRes.length > 0 ? Number(countRes[0].total || 0) : 0;
    const totalXpEarned = totalInvited * 150;

    return {
      code,
      totalInvited,
      totalXpEarned,
    };
  }

  // Aplica o código de convite
  static async useCode(
    sessionName: string,
    userId: string,
    rawCode: string,
  ): Promise<{
    success: boolean;
    reason?: 'ALREADY_REFERRED' | 'SELF_REFERRAL' | 'CODE_NOT_FOUND' | 'INVALID_CODE';
    referrerId?: string;
    referrerName?: string;
    bonusInvited?: number;
    bonusInviter?: number;
    newTotalXp?: number;
  }> {
    await this.init(sessionName);
    const db = getClientDB(sessionName);

    const formattedCode = this.normalizeCode(rawCode);
    if (!formattedCode || formattedCode.length < 7) {
      return { success: false, reason: 'INVALID_CODE' };
    }

    // 1. Verifica se o usuário já foi indicado antes
    const alreadyReferred: any[] = await db.query(
      'SELECT id FROM referrals WHERE referred_id = :userId LIMIT 1',
      {
        replacements: { userId },
        type: QueryTypes.SELECT,
      },
    );

    if (alreadyReferred.length > 0) {
      return { success: false, reason: 'ALREADY_REFERRED' };
    }

    // 2. Busca o dono do código
    const codeOwner: any[] = await db.query(
      'SELECT user_id, code FROM referral_codes WHERE code = :code LIMIT 1',
      {
        replacements: { code: formattedCode },
        type: QueryTypes.SELECT,
      },
    );

    if (codeOwner.length === 0) {
      return { success: false, reason: 'CODE_NOT_FOUND' };
    }

    const referrerId = codeOwner[0].user_id;

    // 3. Não pode usar o próprio código
    if (referrerId === userId) {
      return { success: false, reason: 'SELF_REFERRAL' };
    }

    // 4. Registra na tabela referrals
    await db.query(
      'INSERT INTO referrals (referrer_id, referred_id, code, created_at) VALUES (:referrerId, :userId, :code, NOW())',
      {
        replacements: { referrerId, userId, code: formattedCode },
        type: QueryTypes.INSERT,
      },
    );

    // 5. Bonificação de XP
    const BONUS_INVITER = 150;
    const BONUS_INVITED = 50;

    await XPService.init(sessionName);

    // Adiciona XP para quem convidou (+150 XP)
    await XPService.addBonusXP(sessionName, referrerId, BONUS_INVITER, {
      type: 'referral_inviter',
      referred_user: userId,
    });

    // Adiciona XP para quem foi convidado (+50 XP)
    await XPService.addBonusXP(sessionName, userId, BONUS_INVITED, {
      type: 'referral_welcome',
      referrer_user: referrerId,
    });

    const newTotalXp = await XPService.getTotalXP(sessionName, userId);

    // Busca nome de quem convidou
    let referrerName = 'Um membro';
    try {
      const inviterUser = await Users.findOne({ where: { id_usuario: referrerId } });
      if (inviterUser?.nome) referrerName = inviterUser.nome;
    } catch {}

    return {
      success: true,
      referrerId,
      referrerName,
      bonusInvited: BONUS_INVITED,
      bonusInviter: BONUS_INVITER,
      newTotalXp,
    };
  }
}
