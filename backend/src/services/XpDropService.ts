import { ISocket } from '../types/MyTypes/index.js';
import { XPService } from './XPService.js';

interface ActiveDrop {
  amount: number;
  expiresAt: number;
  source: 'auto' | 'admin';
}

export class XpDropService {
  private static activeDrops = new Map<string, ActiveDrop>();
  private static messageCounters = new Map<string, number>();
  private static lastDropTime = new Map<string, number>();

  /**
   * Monitora atividade do grupo e dispara drops automáticos surpresa
   */
  public static checkAndTriggerAutoDrop(sock: ISocket, id_group: string): void {
    if (!id_group || this.activeDrops.has(id_group)) return;

    const now = Date.now();
    const lastTime = this.lastDropTime.get(id_group) || 0;
    // Intervalo mínimo de 15 minutos entre drops automáticos no mesmo grupo
    if (now - lastTime < 15 * 60 * 1000) return;

    const currentCount = (this.messageCounters.get(id_group) || 0) + 1;
    this.messageCounters.set(id_group, currentCount);

    // Dispara drop a cada ~35 mensagens ativas
    const targetThreshold = 35;
    if (currentCount >= targetThreshold) {
      this.messageCounters.set(id_group, 0);
      this.lastDropTime.set(id_group, now);

      const randomAmount = Math.floor(Math.random() * 21) + 25; // 25 a 45 XP
      this.triggerDrop(sock, id_group, randomAmount, 'auto').catch(() => {});
    }
  }

  /**
   * Dispara um drop no grupo (automático ou manual por admin)
   */
  public static async triggerDrop(
    sock: ISocket,
    id_group: string,
    amount: number = 30,
    source: 'auto' | 'admin' = 'admin',
  ): Promise<boolean> {
    if (this.activeDrops.has(id_group)) {
      return false;
    }

    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutos de validade
    this.activeDrops.set(id_group, { amount, expiresAt, source });

    const titulo =
      source === 'auto'
        ? '⚡ *[BAÚ DE XP DA SORTE!]* 🎁'
        : '🎉 *[CHUVA DE XP DOS ADMINS!]* ⚡';
    const texto =
      `${titulo}\n\n` +
      `Um drop de *+${amount} XP* caiu no grupo!\n` +
      `🏃‍♂️ O primeiro membro que enviar *!pegar* ou *!resgatar* leva todo o XP!\n\n` +
      `⏱️ _Válido por 5 minutos ou até o primeiro pegar!_`;

    await sock.sendText(id_group, texto);
    return true;
  }

  /**
   * Resgata um drop ativo no grupo
   */
  public static async claimDrop(
    sock: ISocket,
    id_group: string,
    userId: string,
    pushName?: string,
  ): Promise<{ success: boolean; amount?: number; message: string }> {
    const drop = this.activeDrops.get(id_group);

    if (!drop) {
      return {
        success: false,
        message:
          '❌ Não há nenhum Drop de XP ativo neste grupo no momento. Fique atento no chat para os próximos!',
      };
    }

    if (Date.now() > drop.expiresAt) {
      this.activeDrops.delete(id_group);
      return {
        success: false,
        message: '⌛ Esse Drop de XP expirou antes que alguém o resgatasse!',
      };
    }

    // Remove imediatamente para evitar concorrência
    this.activeDrops.delete(id_group);

    const res = await XPService.addBonusXP(sock.session_name, userId, drop.amount, {
      source: 'drop',
      id_group,
    });

    let tierUpgradeMsg = '';
    if (res.changed && res.newTier) {
      tierUpgradeMsg = `\n🚀 *PARABÉNS!* Seu tier subiu para *${res.newTier.toUpperCase()}*!`;
    }

    const mention = `@${userId.replace('@s.whatsapp.net', '')}`;
    const msg =
      `🎉 *DROP RESGATADO COM SUCESSO!* 🏆\n\n` +
      `${mention} (${pushName || 'Membro'}) foi o mais rápido e garantiu *+${drop.amount} XP*! ⚡` +
      `${tierUpgradeMsg}\n\n` +
      `Consulte seu saldo com *!perfil*.`;

    return {
      success: true,
      amount: drop.amount,
      message: msg,
    };
  }

  public static hasActiveDrop(id_group: string): boolean {
    const drop = this.activeDrops.get(id_group);
    if (!drop) return false;
    if (Date.now() > drop.expiresAt) {
      this.activeDrops.delete(id_group);
      return false;
    }
    return true;
  }
}
