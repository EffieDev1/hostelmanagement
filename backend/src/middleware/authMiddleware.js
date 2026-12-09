import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
const accessSecret=()=>{if(!process.env.JWT_ACCESS_SECRET)throw new Error('JWT_ACCESS_SECRET is not configured');return process.env.JWT_ACCESS_SECRET;};
export async function authenticate(req,res,next){
 const header=req.headers.authorization;
 if(!header?.startsWith('Bearer '))return res.status(401).json({message:'Authentication required'});
 try{
  const payload=jwt.verify(header.slice(7),accessSecret(),{issuer:process.env.JWT_ISSUER||'hostelmanagement-api',audience:process.env.JWT_AUDIENCE||'hostelmanagement-web'});
  const [rows]=await pool.query(`SELECT u.id,u.full_name,u.email,u.phone,u.is_active,u.password_changed_at,r.name AS role,s.id AS student_id FROM users u JOIN roles r ON r.id=u.role_id LEFT JOIN students s ON s.user_id=u.id WHERE u.id=? LIMIT 1`,[payload.sub]);
  const user=rows[0];
  if(!user||!user.is_active)return res.status(401).json({message:'Account is unavailable'});
  if(user.password_changed_at&&payload.iat&&Math.floor(new Date(user.password_changed_at).getTime()/1000)>payload.iat)return res.status(401).json({message:'Session expired after password change'});
  req.user={id:user.id,fullName:user.full_name,email:user.email,phone:user.phone,role:user.role,studentId:user.student_id};
  next();
 }catch(error){if(error.name==='JsonWebTokenError'||error.name==='TokenExpiredError'||error.name==='NotBeforeError')return res.status(401).json({message:'Invalid or expired access token'});next(error);}
}
