import type { Flow, Symptom, JournalEntry } from '../../contracts';
import { monthlyLegend, type monthlyReview } from './monthly';

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function monthlyHtml({ headings, rows }: ReturnType<typeof monthlyReview>) {
  const cells = (values: string[]) => values.map(value => '<td>' + escapeHtml(value) + '</td>').join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
    body{font-family:sans-serif;color:#302337}h1{color:#B81246;font-size:22px}
    table{width:100%;border-collapse:collapse}td,th{padding:9px;text-align:left;border-bottom:1px solid #EFE3E9}
    thead{background:#FFE1EA}tr{break-inside:avoid}
  </style></head><body><h1>Bilan mensuel Lunea</h1>
    <table><thead><tr><th>Observation</th>${cells(headings)}</tr></thead>
    <tbody>${rows.map(([label, ...values]) => '<tr><th scope="row">' + escapeHtml(label) + '</th>' + cells(values) + '</tr>').join('')}</tbody></table>
    <p>${monthlyLegend}</p><p>Données déclarées. Ce document ne constitue pas un diagnostic.</p></body></html>`;
}
const flowLabels: Record<Flow, string> = { none: 'absent', light: 'léger', medium: 'moyen', heavy: 'abondant' };
const symptomLabels: Record<Symptom, string> = { pain: 'douleur', headache: 'mal de tête', fatigue: 'fatigue', bloating: 'ballonnements', mood: 'humeur' };
export function reportHtml(entries: JournalEntry[], start: string, end: string, notes: boolean, symptoms: boolean): string {
  const rows = entries.filter(entry => entry.date >= start && entry.date <= end).sort((a, b) => a.date.localeCompare(b.date)).map(entry => {
    const parts = [`Flux : ${entry.flow === undefined ? 'non renseigné' : flowLabels[entry.flow]}`, `Spotting : ${entry.spotting === undefined ? 'non renseigné' : entry.spotting ? 'oui' : 'non'}`];
    if (symptoms) parts.push(`Symptômes : ${Object.entries(entry.symptoms).map(([name, value]) => `${symptomLabels[name as Symptom] ?? name} : ${value}`).join(', ') || 'non renseignés'}`);
    if (notes && entry.notes) parts.push(`Notes : ${entry.notes}`);
    return `<tr><th scope="row">${escapeHtml(entry.date)}</th><td>${escapeHtml(parts.join(' · '))}</td></tr>`;
  }).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>body{font-family:sans-serif;color:#222}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:8px;text-align:left;vertical-align:top}h1{font-size:22px}</style></head><body><h1>Rapport Lunea</h1><p>Du ${escapeHtml(start)} au ${escapeHtml(end)}</p><p>Données déclarées. Ce document ne constitue pas un diagnostic.</p><table><thead><tr><th>Date</th><th>Observations</th></tr></thead><tbody>${rows || '<tr><td colspan="2">Aucune entrée pour cette période.</td></tr>'}</tbody></table></body></html>`;
}
