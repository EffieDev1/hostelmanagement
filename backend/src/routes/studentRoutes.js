import {Router} from 'express';
import pool from '../config/db.js';
import {allowRoles} from '../middleware/roleMiddleware.js';
const router=Router();
router.get('/',allowRoles('superadmin','admin'),async(req,res,next)=>{try{const [rows]=await pool.query('SELECT s.id,s.admission_number,s.course,s.study_year,s.gender,s.created_at,u.id user_id,u.full_name,u.email,u.phone,u.is_active FROM students s JOIN users u ON u.id=s.user_id ORDER BY u.full_name');res.json(rows);}catch(error){next(error);}});
export default router;
