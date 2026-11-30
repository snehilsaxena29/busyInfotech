import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { verifyToken } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required');
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyToken(token);

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true, role: true },
    });

    if (!user) {
      throw new AppError(401, 'User account no longer exists');
    }

    req.user = user;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, 'Invalid or expired token'));
  }
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          `Forbidden: requires ${allowedRoles.join(' or ')} role`
        )
      );
      return;
    }

    next();
  };
}

/**
 * Verifies the caller can access a subscription:
 * - BILLING_ADMIN can access any subscription.
 * - ACCOUNT_MANAGER can access only subscriptions they own or collaborate on.
 */
export async function assertSubscriptionAccess(
  user: AuthUser,
  subscriptionId: string
): Promise<void> {
  const subscription = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    select: {
      id: true,
      ownerId: true,
      collaborators: {
        where: { userId: user.id },
        select: { userId: true },
      },
    },
  });

  if (!subscription) {
    throw new AppError(404, 'Subscription not found');
  }

  if (user.role === 'BILLING_ADMIN') {
    return;
  }

  const isOwner = subscription.ownerId === user.id;
  const isCollaborator = subscription.collaborators.length > 0;

  if (!isOwner && !isCollaborator) {
    throw new AppError(
      403,
      'Forbidden: you do not own or collaborate on this subscription'
    );
  }
}
