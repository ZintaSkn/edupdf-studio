// Point d'entrée des adresses dynamiques (liste : site/_routes.json). Le reste du site est servi directement, sans ce code.
import { traiter } from '../lib/app.js';
export const onRequest = (ctx) => traiter(ctx);
