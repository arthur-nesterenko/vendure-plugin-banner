import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const LOCALES = ['en', 'uk', 'pl'] as const;

/** Joins the quoted lines of a `msgid "a"\n"b"` entry. */
const unquote = (lines: string[]) => lines.map(l => JSON.parse(l.slice(l.indexOf('"')))).join('');

/** Minimal .po reader (no plurals or contexts in these catalogs): msgid -> msgstr, header excluded. */
function readCatalog(locale: string): Map<string, string> {
    const text = readFileSync(path.join(__dirname, `${locale}.po`), 'utf8');
    const entries = new Map<string, string>();
    for (const block of text.split(/\n\s*\n/)) {
        const lines = block.split('\n').filter(l => l && !l.startsWith('#'));
        const at = lines.findIndex(l => l.startsWith('msgstr'));
        if (at < 0 || !lines[0].startsWith('msgid')) continue;
        const id = unquote(lines.slice(0, at));
        if (id) entries.set(id, unquote(lines.slice(at)));
    }
    return entries;
}

describe('dashboard translation catalogs', () => {
    const catalogs = Object.fromEntries(LOCALES.map(l => [l, readCatalog(l)]));

    it('parses a plausible number of entries', () => {
        for (const l of LOCALES) expect(catalogs[l].size).toBeGreaterThan(50);
    });

    it.each(['uk', 'pl'] as const)('%s has exactly the same message ids as en', locale => {
        const en = [...catalogs.en.keys()].sort();
        expect([...catalogs[locale].keys()].sort()).toEqual(en);
    });

    it.each(LOCALES)('%s has no empty translation', locale => {
        const empty = [...catalogs[locale]].filter(([, str]) => !str.trim()).map(([id]) => id);
        expect(empty).toEqual([]);
    });
});
