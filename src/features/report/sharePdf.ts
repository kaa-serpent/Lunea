import { showDialog } from '../../platform/dialog';

export async function sharePdf(_html: string) {
  showDialog('Export indisponible', 'Le rapport PDF n’est pas encore disponible dans cette version web.');
}
