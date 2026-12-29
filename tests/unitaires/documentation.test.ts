import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { contrat } from '../../scripts/generer-contrat.ts';

it('le contrat publié correspond au code (sinon : npm run contrat)', () => expect(readFileSync('docs/CONTRAT.md', 'utf8')).toBe(contrat()));
