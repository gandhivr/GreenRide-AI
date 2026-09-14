import { Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { User } from '../models/user.model.js';
import { GreenPoints } from '../models/greenPoints.model.js';
import { Achievement } from '../models/achievement.model.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * GET /api/leaderboard
 * Authentic leaderboard based on GreenPoints totals with strict privacy protection.
 */
export const getLeaderboard = catchAsync(async (_req: AuthenticatedRequest, res: Response) => {
  // Aggregate GreenPoints per user
  const topPoints = await GreenPoints.aggregate([
    {
      $group: {
        _id: '$userId',
        totalEarned: { $sum: '$earnedPoints' },
        currentBalance: { $max: '$currentBalance' },
      },
    },
    { $sort: { totalEarned: -1, _id: 1 } },
    { $limit: 20 },
  ]);

  const userIds = topPoints.map((p) => p._id);
  const users = await User.find({ _id: { $in: userIds } }).select('fullName role createdAt');

  const leaderboard = topPoints.map((item, index) => {
    const u = users.find((usr) => usr._id.toString() === item._id.toString());
    const fullName = u ? u.fullName : 'Campus Rider';
    const parts = fullName.trim().split(' ');
    // Safe display name: "Aditi S."
    const displayName = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];

    return {
      rank: index + 1,
      displayName,
      points: item.totalEarned || item.currentBalance || 0,
      role: u?.role || 'student',
    };
  });

  sendResponse(res, 200, 'Leaderboard retrieved successfully', { leaderboard });
});

/**
 * GET /api/achievements
 * Get user milestone achievements
 */
export const getAchievements = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, 'User is not authenticated');

  const achievements = await Achievement.find();

  const result = achievements.map((ach) => ({
    _id: ach._id,
    title: ach.title,
    description: ach.description,
    category: ach.category,
    greenPointsRequired: ach.greenPointsRequired,
    rideRequirement: ach.rideRequirement,
    isUnlocked: ach.unlockedUsers.some((id) => id.toString() === user._id.toString()),
  }));

  sendResponse(res, 200, 'Achievements retrieved successfully', { achievements: result });
});
