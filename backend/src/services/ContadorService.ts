import Contador from '../database/models/Contador.js';
import { typeMessages } from '../bot/messages/contentMessage.js';

interface ContadorDelta {
  msg: number;
  texto: number;
  imagem: number;
  video: number;
  sticker: number;
  audio: number;
  outro: number;
}

export class ContadorService {
  private static buffer = new Map<string, { id_grupo: string; id_usuario: string; delta: ContadorDelta }>();
  private static flushInterval: NodeJS.Timeout | null = null;
  private static isFlushing = false;

  public static init(): void {
    if (!this.flushInterval) {
      this.flushInterval = setInterval(() => {
        this.flush().catch((err) => {
          console.error('[ContadorService] Erro ao sincronizar contadores:', err?.message || err);
        });
      }, 5000);
      if (this.flushInterval.unref) {
        this.flushInterval.unref();
      }
    }
  }

  /**
   * Registra mensagem em memória instantaneamente (0ms de bloqueio no caminho da mensagem)
   */
  public static recordMessage(
    id_grupo: string,
    id_usuario: string,
    tipoMensagem: string | number | symbol,
  ): void {
    if (!id_grupo || !id_usuario) return;

    this.init();

    const key = `${id_grupo}:${id_usuario}`;
    let item = this.buffer.get(key);
    if (!item) {
      item = {
        id_grupo,
        id_usuario,
        delta: {
          msg: 0,
          texto: 0,
          imagem: 0,
          video: 0,
          sticker: 0,
          audio: 0,
          outro: 0,
        },
      };
      this.buffer.set(key, item);
    }

    item.delta.msg += 1;

    switch (tipoMensagem) {
      case typeMessages.TEXT:
      case typeMessages.TEXTEXT:
      case typeMessages.EXTEXT:
        item.delta.texto += 1;
        break;
      case typeMessages.IMAGE:
        item.delta.imagem += 1;
        break;
      case typeMessages.VIDEO:
        item.delta.video += 1;
        break;
      case typeMessages.STICKER:
        item.delta.sticker += 1;
        break;
      case typeMessages.AUDIO:
        item.delta.audio += 1;
        break;
      case typeMessages.DOCUMENT:
        item.delta.outro += 1;
        break;
      default:
        item.delta.texto += 1;
        break;
    }

    // Se o buffer acumular mais de 100 mensagens pendentes, agenda flush imediato
    if (this.buffer.size >= 100 && !this.isFlushing) {
      setImmediate(() => this.flush().catch(() => {}));
    }
  }

  /**
   * Persiste os dados acumulados no banco MySQL
   */
  public static async flush(filterGrupoId?: string): Promise<void> {
    if (this.buffer.size === 0 || this.isFlushing) return;
    this.isFlushing = true;

    try {
      const itemsToFlush: { id_grupo: string; id_usuario: string; delta: ContadorDelta }[] = [];

      for (const [key, item] of this.buffer.entries()) {
        if (!filterGrupoId || item.id_grupo === filterGrupoId) {
          itemsToFlush.push(item);
          this.buffer.delete(key);
        }
      }

      if (itemsToFlush.length === 0) return;

      for (const item of itemsToFlush) {
        try {
          const { id_grupo, id_usuario, delta } = item;
          const [record, created] = await Contador.findOrCreate({
            where: { id_grupo, id_usuario },
            defaults: {
              id_grupo,
              id_usuario,
              ...delta,
            },
          });

          if (!created) {
            await record.increment(delta);
          }
        } catch (itemErr: any) {
          console.error(
            `[ContadorService] Erro ao salvar contagem de ${item.id_usuario} no grupo ${item.id_grupo}:`,
            itemErr?.message || itemErr,
          );
        }
      }
    } finally {
      this.isFlushing = false;
    }
  }

  /**
   * Garante que os dados de um grupo estejam persistidos antes de consultas (topativos, imarcar, etc)
   */
  public static async flushPending(id_grupo?: string): Promise<void> {
    await this.flush(id_grupo);
  }
}
