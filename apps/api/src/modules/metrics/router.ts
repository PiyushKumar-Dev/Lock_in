import { Router } from 'express';
import {
  dateParams,
  healthRangeQuery,
  idParams,
  metricInput,
  metricLogPut,
  metricPatch,
  type MetricDto,
  type MetricLogDto,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { assertRange, params, uid } from '../../lib/http.js';
import { Metric, MetricLog } from '../../models/Metric.js';

const MAX_METRICS = 20;

type MetricLike = {
  _id: unknown;
  name: string;
  unit?: string | null;
  target?: number | null;
  better?: string | null;
  position?: number | null;
};
const toMetric = (m: MetricLike): MetricDto => ({
  id: String(m._id),
  name: m.name,
  unit: m.unit ?? '',
  target: m.target ?? null,
  better: m.better === 'lower' ? 'lower' : 'higher',
  position: m.position ?? 0,
});
const toLog = (date: string, values: unknown): MetricLogDto => ({
  date,
  values: Object.fromEntries(values instanceof Map ? values : Object.entries((values as object) ?? {})),
});

/** /metrics: the "daily numbers" you track. */
export function metricsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', async (req, res) => {
    const items = await Metric.find({ userId: uid(req) })
      .sort({ position: 1, createdAt: 1 })
      .lean();
    res.json({ items: items.map(toMetric) });
  });

  r.post('/', validate({ body: metricInput }), async (req, res) => {
    const n = await Metric.countDocuments({ userId: uid(req) });
    if (n >= MAX_METRICS) throw badRequest(`You can track up to ${MAX_METRICS} numbers`);
    const m = await Metric.create({ ...req.body, userId: uid(req), position: n });
    res.status(201).json(toMetric(m));
  });

  r.patch('/:id', validate({ params: idParams, body: metricPatch }), async (req, res) => {
    const m = await Metric.findOneAndUpdate(
      { _id: params<{ id: string }>(req).id, userId: uid(req) },
      { $set: req.body },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!m) throw notFound('Number not found');
    res.json(toMetric(m));
  });

  r.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const userId = uid(req);
    const { id } = params<{ id: string }>(req);
    const m = await Metric.findOneAndDelete({ _id: id, userId });
    if (!m) throw notFound('Number not found');
    await MetricLog.updateMany({ userId }, { $unset: { [`values.${id}`]: '' } });
    res.status(204).end();
  });

  return r;
}

/** /metric-logs: the values, one document per date. */
export function metricLogsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', validate({ query: healthRangeQuery }), async (req, res) => {
    const { from, to } = req.validated!.query as { from: string; to: string };
    assertRange(from, to);
    const rows = await MetricLog.find({ userId: uid(req), date: { $gte: from, $lte: to } })
      .sort({ date: 1 })
      .lean();
    res.json({ items: rows.map((l) => toLog(l.date, l.values)) });
  });

  /** Sets (or with null, clears) values for one date. Only your own metric ids are accepted. */
  r.put('/:date', validate({ params: dateParams, body: metricLogPut }), async (req, res) => {
    const userId = uid(req);
    const { date } = params<{ date: string }>(req);
    const values = req.body.values as Record<string, number | null>;
    const ids = Object.keys(values);
    const own = await Metric.countDocuments({ userId, _id: { $in: ids } });
    if (own !== ids.length) throw badRequest('Unknown number');
    const set: Record<string, number> = {};
    const unset: Record<string, ''> = {};
    for (const [k, v] of Object.entries(values)) {
      if (v == null) unset[`values.${k}`] = '';
      else set[`values.${k}`] = v;
    }
    const l = await MetricLog.findOneAndUpdate(
      { userId, date },
      { ...(Object.keys(set).length && { $set: set }), ...(Object.keys(unset).length && { $unset: unset }) },
      { upsert: true, returnDocument: 'after' },
    ).lean();
    res.json(toLog(date, l?.values));
  });

  return r;
}
