import { defineConfig } from 'vitepress';

// docs.comprobify.com (ADR-051): the user guide (ADR-057), Spanish at the root and English under
// /en/; the API under /api/ (ADR-075).
const app = 'https://app.comprobify.com';
const site = 'https://comprobify.com';

// One entry per page of the guide, in the order a new company meets them.
const guide = [
  {
    text: 'Empezar',
    items: [
      { text: 'Introducción', link: '/guia/' },
      { text: 'Primeros pasos', link: '/guia/primeros-pasos' },
      { text: 'Configurar tu empresa', link: '/guia/empresa' },
      { text: 'Pasar a producción', link: '/guia/produccion' },
    ],
  },
  {
    text: 'Comprobantes',
    items: [
      { text: 'Facturar', link: '/guia/facturar' },
      { text: 'Notas de crédito, guías y anulaciones', link: '/guia/otros-comprobantes' },
      { text: 'Estados del SRI y preguntas frecuentes', link: '/guia/estados-sri' },
      { text: 'Facturación masiva', link: '/guia/facturacion-masiva' },
      { text: 'Normativa del SRI', link: '/guia/normativa-sri' },
    ],
  },
  {
    text: 'Tu negocio',
    items: [
      { text: 'Productos, clientes y proveedores', link: '/guia/productos-clientes' },
      { text: 'Inventario', link: '/guia/inventario' },
      { text: 'Compras', link: '/guia/compras' },
      { text: 'Ventas y cobros', link: '/guia/ventas-cobros' },
      { text: 'Panel y reportes', link: '/guia/reportes' },
    ],
  },
  {
    text: 'Administrar',
    items: [
      { text: 'Usuarios y roles', link: '/guia/usuarios' },
      { text: 'Plan y pagos', link: '/guia/plan' },
      { text: 'Notificaciones', link: '/guia/notificaciones' },
      { text: 'Integraciones', link: '/guia/integraciones' },
      { text: 'Asistentes conectados', link: '/guia/asistentes' },
    ],
  },
];

// The API (ADR-075): its concepts in Spanish, the reference drawn from the OpenAPI document.
const api = [
  {
    text: 'API',
    items: [
      { text: 'Introducción', link: '/api/' },
      { text: 'Autenticación', link: '/api/autenticacion' },
      { text: 'Emitir comprobantes', link: '/api/emitir' },
      { text: 'Límites e idempotencia', link: '/api/limites' },
      { text: 'Webhooks', link: '/api/webhooks' },
      { text: 'Conexión con IA (MCP)', link: '/api/asistentes' },
      { text: 'Errores', link: '/api/errors/' },
      { text: 'Referencia', link: '/api/referencia' },
    ],
  },
];

export default defineConfig({
  title: 'Comprobify',
  cleanUrls: true,
  // sitemap.xml, for search engines.
  sitemap: { hostname: 'https://docs.comprobify.com' },
  lastUpdated: false,
  head: [['meta', { name: 'robots', content: 'index, follow' }]],
  themeConfig: {
    search: {
      provider: 'local',
      options: {
        locales: {
          root: {
            translations: {
              button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar' },
              modal: {
                noResultsText: 'Sin resultados para',
                resetButtonTitle: 'Borrar la búsqueda',
                footer: { selectText: 'abrir', navigateText: 'moverse', closeText: 'cerrar' },
              },
            },
          },
        },
      },
    },
  },
  locales: {
    root: {
      label: 'Español',
      lang: 'es-EC',
      description: 'Guía de uso y API de Comprobify',
      themeConfig: {
        nav: [
          { text: 'Guía', link: '/guia/' },
          { text: 'API', link: '/api/' },
          { text: 'Inicio', link: `${site}/es` },
          { text: 'Ingresar', link: `${app}/es/login` },
        ],
        sidebar: { '/guia/': guide, '/api/': api },
        outline: { level: [2, 3], label: 'En esta página' },
        docFooter: { prev: 'Anterior', next: 'Siguiente' },
        darkModeSwitchLabel: 'Tema',
        lightModeSwitchTitle: 'Cambiar a tema claro',
        darkModeSwitchTitle: 'Cambiar a tema oscuro',
        sidebarMenuLabel: 'Menú',
        returnToTopLabel: 'Volver arriba',
        langMenuLabel: 'Idioma',
        notFound: {
          title: 'Página no encontrada',
          quote: 'Esta página no existe o cambió de lugar.',
          linkText: 'Ir al inicio',
        },
        footer: { message: 'Comprobify · Facturación electrónica y gestión para tu negocio' },
      },
    },
    en: {
      label: 'English',
      lang: 'en',
      description: 'Comprobify user guide',
      themeConfig: {
        nav: [
          { text: 'Guide', link: '/en/guide/' },
          { text: 'Home', link: `${site}/en` },
          { text: 'Sign in', link: `${app}/en/login` },
        ],
        footer: { message: 'Comprobify · Electronic invoicing and management for your business' },
      },
    },
  },
});
