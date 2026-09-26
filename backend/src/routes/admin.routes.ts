import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { User, UserRole } from '../models/user.model.js';
import { getAdminAnalytics } from '../controllers/analytics.controller.js';

import { Ride } from '../models/ride.model.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
const router = Router();
router.get('/admin/users',authenticate,authorize(UserRole.ADMIN),catchAsync(async(req,res)=>{
 const page=Math.max(1,Math.min(100000,Number(req.query.page)||1));
 const users=await User.find({}).select('fullName role accountStatus isVerified createdAt').sort({_id:-1}).skip((Math.floor(page)-1)*25).limit(25);
 sendResponse(res,200,'Users',{users,page:Math.floor(page),pages:Math.ceil(await User.countDocuments()/25)});
}));
router.get('/admin/heatmap',authenticate,authorize(UserRole.ADMIN),catchAsync(async(req,res)=>{
 const points=await Ride.aggregate([{$match:{isDeleted:false}},{$group:{_id:'$source.location.coordinates',count:{$sum:1}}},{$sort:{count:-1}},{$limit:200}]);
 sendResponse(res,200,'Pickup density',{points:points.filter(p=>Array.isArray(p._id)&&p._id.length===2).map(p=>({lng:p._id[0],lat:p._id[1],count:p.count}))});
}));

router.get('/admin/analytics', authenticate, authorize(UserRole.ADMIN), getAdminAnalytics);

export default router;
