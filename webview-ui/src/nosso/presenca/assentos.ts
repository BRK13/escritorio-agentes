// Pessoa passa por cima de cadeira, banco e sofá. Só mexe em blockedTiles: walkableTiles fica, para ninguém nascer num assento.
import type { OfficeState } from '../../office/engine/officeState.js';
import { getSeatTiles } from '../../office/layout/layoutSerializer.js';

/** Tira os tiles de assento do bloqueio. Idempotente; chamar de novo depois de um rebuildFromLayout. */
export function liberarAssentos(os: OfficeState): void {
  for (const k of getSeatTiles(os.seats)) os.blockedTiles.delete(k);
}
