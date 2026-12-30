// Point d'entrée des adresses dynamiques (liste : site/_routes.json). Le reste du site est servi directement, sans ce code.
import { traiter } from '../lib/app.js';
export const onRequest = (ctx) => traiter({ request: ctx.request, env: ctx.env, next: (...a) => ctx.next(...a), attendre: (p) => ctx.waitUntil(p) });
