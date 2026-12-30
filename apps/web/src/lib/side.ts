// ADR-084: the company and side (Producción or Pruebas) a session works on belong to the session,
// shared by its tabs. A plain module, so the server and the browser agree on the header's name.
export const SIDE_HEADER = 'x-comprobify-tenant';
export const SIDE_CHANNEL = 'comprobify-side';
export const STALE_SIDE_ERROR = 'StaleSideError';
