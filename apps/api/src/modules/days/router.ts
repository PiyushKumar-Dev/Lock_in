import { Router } from 'express';
import { z } from 'zod';
import {
  applyTemplateInput,
  blockInput,
  blockPatch,
  copyFromInput,
  copyParams,
  dateBlockParams,
  dateParams,
  dayNotesPatch,
  dayPut,
  reorderInput,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { params, uid } from '../../lib/http.js';
import * as days from './service.js';

type DateP = { date: string };
type BlockP = { date: string; id: string };

const addBlockBody = blockInput.extend({ index: z.number().int().min(0).max(100).optional() });

export function daysRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/:date', validate({ params: dateParams }), async (req, res) => {
    res.json(await days.getDay(uid(req), params<DateP>(req).date));
  });

  r.put('/:date', validate({ params: dateParams, body: dayPut }), async (req, res) => {
    res.json(await days.putDay(uid(req), params<DateP>(req).date, req.body));
  });

  r.patch('/:date', validate({ params: dateParams, body: dayNotesPatch }), async (req, res) => {
    res.json(await days.setNotes(uid(req), params<DateP>(req).date, req.body.notes));
  });

  r.post('/:date/blocks', validate({ params: dateParams, body: addBlockBody }), async (req, res) => {
    const { index, ...block } = req.body;
    res.status(201).json(await days.addBlock(uid(req), params<DateP>(req).date, block, index));
  });

  r.post('/:date/blocks/reorder', validate({ params: dateParams, body: reorderInput }), async (req, res) => {
    res.json(await days.reorder(uid(req), params<DateP>(req).date, req.body.ids));
  });

  r.patch('/:date/blocks/:id', validate({ params: dateBlockParams, body: blockPatch }), async (req, res) => {
    const p = params<BlockP>(req);
    res.json(await days.patchBlock(uid(req), p.date, p.id, req.body));
  });

  r.delete('/:date/blocks/:id', validate({ params: dateBlockParams }), async (req, res) => {
    const p = params<BlockP>(req);
    res.json(await days.deleteBlock(uid(req), p.date, p.id));
  });

  r.post('/:date/blocks/:id/start', validate({ params: dateBlockParams }), async (req, res) => {
    const p = params<BlockP>(req);
    res.json(await days.startBlock(uid(req), p.date, p.id));
  });

  r.post(
    '/:date/apply-template',
    validate({ params: dateParams, body: applyTemplateInput }),
    async (req, res) => {
      res.json(await days.applyTemplate(uid(req), params<DateP>(req).date, req.body));
    },
  );

  r.post('/:date/copy-from/:src', validate({ params: copyParams, body: copyFromInput }), async (req, res) => {
    const p = params<{ date: string; src: string }>(req);
    res.json(await days.copyFrom(uid(req), p.date, p.src, req.body.mode));
  });

  return r;
}
