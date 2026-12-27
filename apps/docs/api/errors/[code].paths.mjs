import { readFileSync } from 'node:fs';

// ADR-075: a page for each code a problem's `type` links to (https://docs.comprobify.com/api/errors/<CODE>).
const codes = JSON.parse(readFileSync(new URL('../errors.json', import.meta.url), 'utf8'));

export default {
  paths: () =>
    codes.map((error) => ({
      params: { code: error.code, title: error.title },
      content: [
        `# ${error.code}`,
        `**${error.status}** · ${error.title}`,
        error.text,
        `## Qué hacer`,
        error.fix,
        `---`,
        `Todos los códigos: [errores de la API](/api/errors/).`,
      ].join('\n\n'),
    })),
};
