// /api/auth/*  reader sign-in with LinkedIn, for comments under the reader's own name.
// Need:   Adam asked that people comment either anonymously or with their LinkedIn account.
// Input:  every request under /api/auth/ (start, callback, me, signout).
// Output: whatever server/readers.js answers; all logic and its explanation are in that file.
import { handle } from '../../../server/readers.js';

export const onRequest = (context) => handle(context);
