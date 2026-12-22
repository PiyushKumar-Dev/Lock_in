import { Router } from 'express';
import { idParams, taskInput, taskPatch, taskQuery } from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { params, uid } from '../../lib/http.js';
import * as tasks from './service.js';

type Q = Parameters<typeof tasks.listTasks>[1];

export function tasksRouter() {
  const r = Router();
  r.use(requireAuth);
  const id = (req: Parameters<typeof params>[0]) => params<{ id: string }>(req).id;

  r.get('/', validate({ query: taskQuery }), async (req, res) => {
    res.json(await tasks.listTasks(uid(req), req.validated!.query as Q));
  });
  r.post('/', validate({ body: taskInput }), async (req, res) => {
    res.status(201).json(await tasks.createTask(uid(req), req.body));
  });
  r.get('/:id', validate({ params: idParams }), async (req, res) => {
    res.json(await tasks.getTask(uid(req), id(req)));
  });
  r.patch('/:id', validate({ params: idParams, body: taskPatch }), async (req, res) => {
    res.json(await tasks.updateTask(uid(req), id(req), req.body));
  });
  r.post('/:id/done', validate({ params: idParams }), async (req, res) => {
    res.json(await tasks.updateTask(uid(req), id(req), { done: true }));
  });
  r.post('/:id/missed', validate({ params: idParams }), async (req, res) => {
    res.json(await tasks.updateTask(uid(req), id(req), { missed: true }));
  });
  r.post('/:id/reopen', validate({ params: idParams }), async (req, res) => {
    res.json(await tasks.updateTask(uid(req), id(req), { done: false, missed: false }));
  });
  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    await tasks.deleteTask(uid(req), id(req));
    res.status(204).end();
  });
  return r;
}
