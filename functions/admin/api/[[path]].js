// /admin/api/*  the requests of the moderation page (site/admin/).
//
// Need:   the page has to sign people in and act on comments; all of that is in server/admin.js.
// Input:  GET and POST requests under /admin/api/ (state, data, login/…, comment, people/…, settings).
// Output: whatever server/admin.js answers, always JSON and never cached.
import { handle } from '../../../server/admin.js';

export const onRequest = (context) => handle(context);
