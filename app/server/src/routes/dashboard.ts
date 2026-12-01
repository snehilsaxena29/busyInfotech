import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDashboardData } from '../services/dashboardService.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get('/', async (req, res, next) => {
  try {
    const data = await getDashboardData(req.user!);
    res.json(data);
  } catch (err) {
    next(err);
  }
});
