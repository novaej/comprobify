<script setup>
// ADR-075: the endpoint reference, drawn from the copy of /v1/openapi.json that a test holds to
// the API, so it can't drift. One section per endpoint: parameters, body and answer as tables.
import spec from '../../api/openapi.json';

const STATUS = {
  200: 'OK',
  202: 'Aceptado',
  401: 'Sin clave válida',
  403: 'Sin permiso',
  404: 'No existe',
  409: 'Conflicto',
  422: 'No válido',
  429: 'Demasiadas solicitudes',
};

// A nullable field is anyOf [schema, null]: show the schema, marked as nullable.
function unwrap(schema) {
  const options = schema.anyOf ?? schema.oneOf;
  if (!options) return { schema, nullable: false };
  const rest = options.filter((option) => option.type !== 'null');
  return { schema: rest.length === 1 ? rest[0] : { anyOf: rest }, nullable: rest.length < options.length };
}

function typeOf(schema) {
  if (schema.enum) return schema.enum.map((value) => JSON.stringify(value)).join(' | ');
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.anyOf) return schema.anyOf.map(typeOf).join(' | ');
  if (schema.type === 'array') return `${typeOf(schema.items ?? {})}[]`;
  if (schema.format && schema.format !== 'email') return `${schema.type} (${schema.format})`;
  if (schema.format === 'email') return 'string (email)';
  return schema.type ?? 'any';
}

function limits(schema) {
  const out = [];
  if (schema.minLength !== undefined && schema.minLength > 1) out.push(`mín. ${schema.minLength}`);
  if (schema.maxLength !== undefined) out.push(`máx. ${schema.maxLength} caracteres`);
  if (schema.minimum !== undefined) out.push(`≥ ${schema.minimum}`);
  if (schema.maximum !== undefined) out.push(`≤ ${schema.maximum}`);
  if (schema.minItems !== undefined && schema.minItems > 0) out.push(`mín. ${schema.minItems}`);
  if (schema.maxItems !== undefined) out.push(`máx. ${schema.maxItems} elementos`);
  if (schema.pattern && !schema.format && !schema.pattern.startsWith('^[^')) out.push(`patrón ${schema.pattern}`);
  return out.join(', ');
}

// Every field of an object, nested ones with a dotted name and arrays of objects with [].
function fields(schema, prefix = '', required = []) {
  const rows = [];
  for (const [name, raw] of Object.entries(schema.properties ?? {})) {
    const { schema: field, nullable } = unwrap(raw);
    const path = `${prefix}${name}`;
    rows.push({
      path,
      type: typeOf(field) + (nullable ? ' | null' : ''),
      required: required.includes(name),
      notes: [limits(field), raw.default !== undefined ? `por defecto ${JSON.stringify(raw.default)}` : '']
        .filter(Boolean)
        .join('; '),
    });
    if (field.type === 'object') rows.push(...fields(field, `${path}.`, field.required ?? []));
    if (field.type === 'array' && field.items?.type === 'object')
      rows.push(...fields(field.items, `${path}[].`, field.items.required ?? []));
  }
  return rows;
}

const anchor = (method, path) =>
  `${method}${path.replace(/[{}]/g, '').replace(/[^a-z0-9]+/gi, '-')}`.toLowerCase();

const endpoints = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => {
    const [status, success] = Object.entries(operation.responses).find(([code]) => code < '300');
    const [media, content] = Object.entries(success.content)[0];
    const body = operation.requestBody?.content['application/json'].schema;
    return {
      id: anchor(method, path),
      method: method.toUpperCase(),
      path,
      summary: operation.summary,
      scope: operation.description?.match(/`([^`]+)`/)?.[1] ?? null,
      parameters: operation.parameters.map((parameter) => {
        const { schema, nullable } = unwrap(parameter.schema);
        return {
          name: parameter.name,
          in: { path: 'ruta', query: 'consulta', header: 'encabezado' }[parameter.in],
          type: typeOf(schema) + (nullable ? ' | null' : ''),
          required: parameter.required,
          notes: [parameter.description, limits(schema)].filter(Boolean).join('; '),
        };
      }),
      body: body ? fields(body, '', body.required ?? []) : null,
      status,
      media,
      answer: media === 'application/json' ? fields(content.schema, '', []) : null,
      problems: Object.keys(operation.responses).filter((code) => code >= '400'),
    };
  }),
);
</script>

<template>
  <p>
    Servidor: <code>{{ spec.servers[0].url }}</code>. Documento completo:
    <a :href="`${spec.servers[0].url}/v1/openapi.json`">/v1/openapi.json</a> (OpenAPI 3.1).
  </p>

  <ul class="api-index">
    <li v-for="endpoint in endpoints" :key="endpoint.id">
      <a :href="`#${endpoint.id}`"><span :class="['verb', endpoint.method]">{{ endpoint.method }}</span> {{ endpoint.path }}</a>
    </li>
  </ul>

  <section v-for="endpoint in endpoints" :key="endpoint.id" class="api-endpoint">
    <h2 :id="endpoint.id" tabindex="-1">
      <span :class="['verb', endpoint.method]">{{ endpoint.method }}</span> <code>{{ endpoint.path }}</code>
      <a class="header-anchor" :href="`#${endpoint.id}`" :aria-label="`Enlace a ${endpoint.path}`">&#8203;</a>
    </h2>
    <p>{{ endpoint.summary }}</p>
    <p v-if="endpoint.scope">Permiso de la clave: <code>{{ endpoint.scope }}</code></p>
    <p v-else>Cualquier clave puede llamarlo.</p>

    <template v-if="endpoint.parameters.length">
      <h3>Parámetros</h3>
      <table>
        <thead><tr><th>Nombre</th><th>En</th><th>Tipo</th><th>Requerido</th><th>Notas</th></tr></thead>
        <tbody>
          <tr v-for="parameter in endpoint.parameters" :key="parameter.name">
            <td><code>{{ parameter.name }}</code></td>
            <td>{{ parameter.in }}</td>
            <td><code>{{ parameter.type }}</code></td>
            <td>{{ parameter.required ? 'Sí' : 'No' }}</td>
            <td>{{ parameter.notes }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <template v-if="endpoint.body">
      <h3>Cuerpo (JSON)</h3>
      <table>
        <thead><tr><th>Campo</th><th>Tipo</th><th>Requerido</th><th>Notas</th></tr></thead>
        <tbody>
          <tr v-for="field in endpoint.body" :key="field.path">
            <td><code>{{ field.path }}</code></td>
            <td><code>{{ field.type }}</code></td>
            <td>{{ field.required ? 'Sí' : 'No' }}</td>
            <td>{{ field.notes }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <h3>Respuesta {{ endpoint.status }} · {{ STATUS[endpoint.status] }}</h3>
    <p v-if="!endpoint.answer">El archivo, como <code>{{ endpoint.media }}</code>.</p>
    <table v-else>
      <thead><tr><th>Campo</th><th>Tipo</th></tr></thead>
      <tbody>
        <tr v-for="field in endpoint.answer" :key="field.path">
          <td><code>{{ field.path }}</code></td>
          <td><code>{{ field.type }}</code></td>
        </tr>
      </tbody>
    </table>
    <p>
      Errores posibles:
      <template v-for="(code, index) in endpoint.problems" :key="code">
        {{ index ? ', ' : '' }}{{ code }} ({{ STATUS[code] }})
      </template>
      — ver <a href="/api/errors/">errores</a>.
    </p>
  </section>
</template>

<style scoped>
.api-index { columns: 2; list-style: none; padding-left: 0; }
.api-index li { margin: 0.2rem 0; break-inside: avoid; }
.api-index a { text-decoration: none; font-family: var(--vp-font-family-mono); font-size: 0.85rem; }
.verb { display: inline-block; min-width: 3.2rem; font-family: var(--vp-font-family-mono); font-size: 0.8rem; font-weight: 600; }
.verb.GET { color: var(--vp-c-brand-1); }
.verb.POST { color: var(--vp-c-warning-1); }
.api-endpoint h2 code { font-size: 1rem; }
@media (max-width: 640px) { .api-index { columns: 1; } }
</style>
