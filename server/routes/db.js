import express from 'express';
import crypto from 'crypto';
import KVNode from '../models/KVNode.js';

const router = express.Router();

const normalizePath = (rawPath = '') =>
  String(rawPath).trim().replace(/^\/+/, '').replace(/\/+$/, '');

const joinPath = (base, child) => {
  const normalizedBase = normalizePath(base);
  const normalizedChild = normalizePath(child);
  return [normalizedBase, normalizedChild].filter(Boolean).join('/');
};

const setNested = (target, pathParts, value) => {
  if (!pathParts.length) {
    return value;
  }

  const clone = target && typeof target === 'object' ? { ...target } : {};
  let cursor = clone;

  for (let i = 0; i < pathParts.length - 1; i += 1) {
    const key = pathParts[i];
    const next = cursor[key] && typeof cursor[key] === 'object' ? cursor[key] : {};
    cursor[key] = { ...next };
    cursor = cursor[key];
  }

  cursor[pathParts[pathParts.length - 1]] = value;
  return clone;
};

const buildTreeFromNodes = (basePath, nodes) => {
  const base = normalizePath(basePath);
  let result = {};

  nodes.forEach((node) => {
    const relativePath = base ? node.path.slice(base.length + 1) : node.path;
    if (!relativePath) {
      result = node.value;
      return;
    }

    const parts = relativePath.split('/').filter(Boolean);
    result = setNested(result, parts, node.value);
  });

  return result;
};

const getPathValue = async (path) => {
  const normalized = normalizePath(path);
  const exact = await KVNode.findOne({ path: normalized });
  if (exact) {
    return exact.value;
  }

  const prefix = normalized ? `${normalized}/` : '';
  const regex = normalized ? new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) : /.*/;
  const nodes = await KVNode.find({ path: regex }).sort({ path: 1 });

  if (!nodes.length) {
    return null;
  }

  return buildTreeFromNodes(normalized, nodes);
};

router.get('/', async (req, res) => {
  try {
    const path = normalizePath(req.query.path);
    const value = await getPathValue(path);
    return res.json({ value });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to read path.' });
  }
});

router.put('/', async (req, res) => {
  try {
    const path = normalizePath(req.query.path);
    await KVNode.findOneAndUpdate(
      { path },
      { value: req.body?.value ?? null },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to write path.' });
  }
});

router.patch('/', async (req, res) => {
  try {
    const path = normalizePath(req.query.path);
    const current = (await getPathValue(path)) || {};
    const patch = req.body?.value || {};
    const nextValue = {
      ...(current && typeof current === 'object' ? current : {}),
      ...(patch && typeof patch === 'object' ? patch : {}),
    };

    await KVNode.findOneAndUpdate(
      { path },
      { value: nextValue },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    return res.json({ ok: true, value: nextValue });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to update path.' });
  }
});

router.delete('/', async (req, res) => {
  try {
    const path = normalizePath(req.query.path);
    const prefix = path ? `${path}/` : '';

    await KVNode.deleteMany({
      $or: [
        { path },
        ...(path
          ? [{ path: new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }]
          : []),
      ],
    });

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to delete path.' });
  }
});

router.post('/push', async (req, res) => {
  try {
    const basePath = normalizePath(req.query.path);
    const key = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const path = joinPath(basePath, key);

    await KVNode.findOneAndUpdate(
      { path },
      { value: req.body?.value ?? null },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    return res.status(201).json({ ok: true, key, path });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to push value.' });
  }
});

export default router;
