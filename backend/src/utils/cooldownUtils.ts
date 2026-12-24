import { ISocket } from '../types/MyTypes/MySocket.js';

export const globalCooldown = new Map<string, number>();

export function resetCooldown(id: string) {
  for (const key of [id, `menu:${id}`]) {
    globalCooldown.delete(key);
    cooldownAviso.delete(key);
  }
}

export const cooldownPorTipo: Record<string, number> = {
  comum: 20,
  premium: 5,
  vip: 0,
  dono: 999,
  licenca: 300,
};

export function barraProgresso(restante: number, total: number) {
  const largura = 10;
  const progresso = Math.round(((total - restante) / total) * largura);
  const barra = '▓'.repeat(progresso) + '░'.repeat(largura - progresso);
  const porcentagem = Math.round(((total - restante) / total) * 100);
  return `[${barra}] ${porcentagem}%`;
}

const cooldownAviso = new Map<string, number>();

export async function verificarCooldown(
  sock: ISocket,
  sender: string,
  tipo: string,
  pushName: string,
  id_chat: string,
  navigation = false,
) {
  const planCooldown = cooldownPorTipo[tipo] ?? cooldownPorTipo['comum'];

  if (planCooldown === 0 || planCooldown === 999) return true;

  // A navegação não consome nem reinicia o intervalo de downloads e outros comandos.
  const cooldown = navigation ? Math.min(planCooldown, 2) : planCooldown;
  const key = navigation ? `menu:${sender}` : sender;

  const agora = Date.now();
  const fimAnterior = globalCooldown.get(key);

  if (fimAnterior && fimAnterior > agora) {
    const restante = Math.ceil((fimAnterior - agora) / 1000);

    const jaAvisou = cooldownAviso.get(key);

    if (!jaAvisou || jaAvisou < agora) {
      await sock.sendText(
        id_chat,
        `⏳ *Cooldown ativo! Aguarde ${restante}s.*\n` +
          `🏷 Plano: *${tipo.toUpperCase()}*\n` +
          `${barraProgresso(restante, cooldown)}`,
      );

      cooldownAviso.set(key, fimAnterior);
    }

    return false;
  }

  globalCooldown.set(key, agora + cooldown * 1000);
  return true;
}
