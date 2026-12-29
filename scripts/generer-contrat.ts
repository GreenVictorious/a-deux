/** Écrit docs/CONTRAT.md à partir du code : la documentation ne peut pas s'en écarter. */
import { writeFileSync } from 'node:fs';
import { OPERATIONS, SCHEMA, schemaDonnees } from '../src/domaine/contrat.ts';

const type = (s: any): string => (s.enum ? s.enum.map((x: unknown) => `\`${x}\``).join(', ') : s.type === 'array' ? `liste de ${type(s.items ?? {})}` : s.type === 'object' ? 'objet' : ({ string: 'texte', integer: 'nombre entier', boolean: 'oui ou non', number: 'nombre' } as Record<string, string>)[s.type] ?? 'texte');
export function contrat(): string {
  const l = [`# Contrat d’échange \`${SCHEMA}\``, '', 'Fichier produit par `npm run contrat`. Le même contrat sert à l’import dans l’app, au serveur MCP et à l’API.', '',
    '- `id` : identifiant stable de l’opération. Le renvoyer à l’identique ne crée pas de doublon ; le réutiliser avec un autre contenu est refusé.', '- Montants en centimes, dates en `AAAA-MM-JJ`, heures en `HH:MM`.', '- Création : pas de cible. Modification : `target_id` et `expected_version` obligatoires.', '- Un champ facultatif inconnu est ignoré et signalé.', '- Une opération « à valider » ne change rien tant que l’un de vous deux ne l’a pas acceptée dans l’app. Cette validation n’est pas un accord à deux.', '',
    '```json', JSON.stringify({ schema: SCHEMA, operations: [{ id: 'visite-test-01', type: 'task.create', data: { title: 'Demander si le ménage est inclus dans la location', assignee: 'Laurent' } }] }, null, 2), '```', ''];
  for (const [nom, o] of Object.entries(OPERATIONS)) {
    const s = schemaDonnees(nom) as { properties: Record<string, any>; required: string[] };
    l.push(`## \`${nom}\``, '', `${o.description} ${o.mode === 'direct' ? 'Écriture directe, annulable.' : 'À valider dans l’app.'}${o.cible ? ' Exige `target_id` et `expected_version`.' : ''}`, '');
    const champs = Object.entries(s.properties ?? {}); if (champs.length) l.push('| Champ | Obligatoire | Valeur | Précision |', '| --- | --- | --- | --- |', ...champs.map(([k, x]) => `| \`${k}\` | ${s.required?.includes(k) ? 'oui' : ''} | ${type(x)} | ${String(x.description ?? '').replaceAll('|', '/')} |`), '');
  }
  l.push('## Ce qu’aucune opération ne permet', '', 'Payer, signer, réserver, envoyer un message, voter, donner un accord, lire une allergie, une adresse, un numéro de téléphone d’invité ou un fichier.', '');
  return l.join('\n');
}
if (process.argv[1]?.endsWith('generer-contrat.ts')) { writeFileSync('docs/CONTRAT.md', contrat()); console.log('docs/CONTRAT.md'); }
