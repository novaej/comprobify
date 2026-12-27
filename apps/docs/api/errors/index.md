---
title: Errores
---

<script setup>
import errors from '../errors.json';

const groups = [...new Set(errors.map((error) => error.group))].map((group) => ({
  group,
  errors: errors.filter((error) => error.group === group),
}));
</script>

# Errores

Todos los errores llegan con la misma forma: un JSON con `Content-Type: application/problem+json`. Esa forma es un estándar, [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) (_Problem Details for HTTP APIs_), que muchas librerías HTTP ya saben leer. Comprobify le agrega `code` y, en los errores de validación, `errors`:

```json
{
  "type": "https://docs.comprobify.com/api/errors/VALIDATION_FAILED",
  "code": "VALIDATION_FAILED",
  "title": "Unprocessable content",
  "status": 422,
  "detail": "The request has fields that are missing or not valid",
  "errors": [{ "path": "lines.0.quantity", "message": "Must be more than 0" }]
}
```

| Campo | Qué es |
|---|---|
| `code` | La clave estable. Decide con ella en tu código: nunca cambia para una misma situación. |
| `status` | El mismo estado HTTP de la respuesta. |
| `type` | Esta documentación, en la página del código. |
| `title` | El nombre del estado HTTP. |
| `detail` | Una explicación en inglés para quien lee el registro; puede cambiar, no decidas con ella. |
| `errors` | Solo en `VALIDATION_FAILED`: cada campo (`path`) y el motivo. |

Cada respuesta lleva también `x-request-id`: inclúyelo si escribes a soporte.

## Estados

| Estado | Significa |
|---|---|
| 401 | Falta la clave, o no es válida. |
| 403 | La clave o el plan no permiten esto. |
| 404 | No existe, o es de la otra copia (pruebas o real). |
| 409 | Conflicto: sin cupo, o una `Idempotency-Key` reutilizada. |
| 422 | La solicitud no es válida o una regla la rechaza. Repetirla igual da el mismo error. |
| 429 | Demasiadas solicitudes: espera `Retry-After`. |
| 500, 503 | Problema nuestro o del SRI: repite más tarde, con la misma `Idempotency-Key`. |

## Códigos

<template v-for="item in groups" :key="item.group">
  <h3 :id="item.group.toLowerCase()">{{ item.group }}</h3>
  <table>
    <thead><tr><th>Código</th><th>Estado</th><th>Qué pasó</th></tr></thead>
    <tbody>
      <tr v-for="error in item.errors" :key="error.code">
        <td><a :href="`/api/errors/${error.code}`"><code>{{ error.code }}</code></a></td>
        <td>{{ error.status }}</td>
        <td>{{ error.title }}</td>
      </tr>
    </tbody>
  </table>
</template>

Un código que no está en la lista es una regla del negocio (422) o algo que falta (404, los que terminan en `_NOT_FOUND`): `detail` dice cuál.
