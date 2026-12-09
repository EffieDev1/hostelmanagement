import {Router} from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {createHash,randomBytes} from 'node:crypto';
import pool from '../config/db.js';
import {authenticate} from '../middleware/authMiddleware.js';
const router=Router();
const cookieName=()=>process.env.COOKIE_NAME||'hostel_refresh';
const refreshDays=()=>Math.max(1,Number(process.env.REFRESH_TOKEN_DAYS||7));
const cookieOptions=()=>({httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/api/auth',maxAge:refreshDays()*24*60*60*1000});
const hashToken=value=>createHash('sha256').update(value).digest('hex');
function makeAccessToken(user){if(!process.env.JWT_ACCESS_SECRET)throw new Error('JWT_ACCESS_SECRET is not configured');return jwt.sign({role:user.role},process.env.JWT_ACCESS_SECRET,{subject:String(user.id),expiresIn:process.env.JWT_ACCESS_TTL||'15m',issuer:process.env.JWT_ISSUER||'hostelmanagement-api',audience:process.env.JWT_AUDIENCE||'hostelmanagement-web'});}
function setRefreshCookie(res,token){res.cookie(cookieName(),token,cookieOptions());}
function clearRefreshCookie(res){res.clearCookie(cookieName(),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/api/auth'});}
function publicUser(user){return {id:user.id,fullName:user.full_name,email:user.email,phone:user.phone,role:user.role,studentId:user.student_id??null};}
async function storeRefreshSession(connection,userId,token,req){const tokenHash=hashToken(token);const expiresAt=new Date(Date.now()+refreshDays()*86400000);await connection.query('INSERT INTO refresh_sessions(user_id,token_hash,expires_at,user_agent,ip_address) VALUES(?,?,?,?,?)',[userId,tokenHash,expiresAt,req.get('user-agent')?.slice(0,500)||null,req.ip||null]);return tokenHash;}
function newRefreshToken(){return randomBytes(48).toString('base64url');}

router.post('/register',async(req,res,next)=>{
 const {fullName,email,password,admissionNumber,phone,course,studyYear,gender}=req.body||{};
 if(!fullName?.trim()||!email?.trim()||!password||!admissionNumber?.trim())return res.status(400).json({message:'Full name, email, password and admission number are required'});
 if(password.length<12)return res.status(400).json({message:'Password must contain at least 12 characters'});
 if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))return res.status(400).json({message:'Enter a valid email address'});
 const connection=await pool.getConnection();
 try{
  await connection.beginTransaction();
  const [[role]]=await connection.query("SELECT id FROM roles WHERE name='student'");
  if(!role)throw new Error('Student role is missing. Apply database schema first.');
  const passwordHash=await bcrypt.hash(password,12);
  const [userResult]=await connection.query('INSERT INTO users(role_id,full_name,email,password_hash,phone) VALUES(?,?,?,?,?)',[role.id,fullName.trim(),email.trim().toLowerCase(),passwordHash,phone?.trim()||null]);
  const [studentResult]=await connection.query('INSERT INTO students(user_id,admission_number,course,study_year,gender) VALUES(?,?,?,?,?)',[userResult.insertId,admissionNumber.trim(),course?.trim()||null,studyYear||null,['male','female','unspecified'].includes(gender)?gender:'unspecified']);
  const user={id:userResult.insertId,full_name:fullName.trim(),email:email.trim().toLowerCase(),phone:phone||null,role:'student',student_id:studentResult.insertId};
  const refreshToken=newRefreshToken();await storeRefreshSession(connection,user.id,refreshToken,req);await connection.commit();
  setRefreshCookie(res,refreshToken);res.status(201).json({accessToken:makeAccessToken(user),user:publicUser(user)});
 }catch(error){await connection.rollback();if(error.code==='ER_DUP_ENTRY')return res.status(409).json({message:'An account with this email or admission number already exists'});next(error);}finally{connection.release();}
});

router.post('/login',async(req,res,next)=>{
 try{
  const {email,password}=req.body||{};if(!email||!password)return res.status(400).json({message:'Email and password are required'});
  const [rows]=await pool.query('SELECT u.id,u.full_name,u.email,u.phone,u.password_hash,u.is_active,r.name AS role,s.id AS student_id FROM users u JOIN roles r ON r.id=u.role_id LEFT JOIN students s ON s.user_id=u.id WHERE u.email=? LIMIT 1',[email.trim().toLowerCase()]);
  const user=rows[0];if(!user||!(await bcrypt.compare(password,user.password_hash)))return res.status(401).json({message:'Invalid email or password'});
  if(!user.is_active)return res.status(403).json({message:'This account has been disabled'});
  const refreshToken=newRefreshToken();const connection=await pool.getConnection();try{await connection.beginTransaction();await connection.query('UPDATE users SET last_login_at=NOW() WHERE id=?',[user.id]);await storeRefreshSession(connection,user.id,refreshToken,req);await connection.commit();}catch(error){await connection.rollback();throw error;}finally{connection.release();}
  setRefreshCookie(res,refreshToken);res.json({accessToken:makeAccessToken(user),user:publicUser(user)});
 }catch(error){next(error);}
});

router.post('/refresh',async(req,res,next)=>{
 const token=req.cookies?.[cookieName()];if(!token){clearRefreshCookie(res);return res.status(401).json({message:'Refresh session is missing'});}
 const connection=await pool.getConnection();
 try{
  await connection.beginTransaction();
  const tokenHash=hashToken(token);
  const [sessions]=await connection.query('SELECT rs.*,u.id AS account_id,u.full_name,u.email,u.phone,u.is_active,r.name AS role,s.id AS student_id FROM refresh_sessions rs JOIN users u ON u.id=rs.user_id JOIN roles r ON r.id=u.role_id LEFT JOIN students s ON s.user_id=u.id WHERE rs.token_hash=? FOR UPDATE',[tokenHash]);
  const session=sessions[0];
  if(!session){await connection.rollback();clearRefreshCookie(res);return res.status(401).json({message:'Invalid refresh session'});}
  if(session.revoked_at){await connection.query('UPDATE refresh_sessions SET revoked_at=COALESCE(revoked_at,NOW()) WHERE user_id=?',[session.user_id]);await connection.commit();clearRefreshCookie(res);return res.status(401).json({message:'Refresh token reuse detected; sign in again'});}
  if(new Date(session.expires_at)<=new Date()||!session.is_active){await connection.query('UPDATE refresh_sessions SET revoked_at=NOW() WHERE id=?',[session.id]);await connection.commit();clearRefreshCookie(res);return res.status(401).json({message:'Refresh session expired or account disabled'});}
  const nextToken=newRefreshToken();const nextHash=await storeRefreshSession(connection,session.user_id,nextToken,req);
  await connection.query('UPDATE refresh_sessions SET revoked_at=NOW(),replaced_by_hash=? WHERE id=?',[nextHash,session.id]);
  await connection.commit();
  setRefreshCookie(res,nextToken);res.json({accessToken:makeAccessToken({id:session.account_id,role:session.role}),user:publicUser({id:session.account_id,full_name:session.full_name,email:session.email,phone:session.phone,role:session.role,student_id:session.student_id})});
 }catch(error){await connection.rollback();next(error);}finally{connection.release();}
});

router.post('/logout',async(req,res,next)=>{try{const token=req.cookies?.[cookieName()];if(token)await pool.query('UPDATE refresh_sessions SET revoked_at=COALESCE(revoked_at,NOW()) WHERE token_hash=?',[hashToken(token)]);clearRefreshCookie(res);res.json({success:true});}catch(error){next(error);}});
router.get('/me',authenticate,async(req,res)=>res.json({user:req.user}));
router.post('/change-password',authenticate,async(req,res,next)=>{try{const {currentPassword,newPassword}=req.body||{};if(!currentPassword||!newPassword||newPassword.length<12)return res.status(400).json({message:'Current password and a new password of at least 12 characters are required'});const [rows]=await pool.query('SELECT password_hash FROM users WHERE id=?',[req.user.id]);if(!rows[0]||!(await bcrypt.compare(currentPassword,rows[0].password_hash)))return res.status(400).json({message:'Current password is incorrect'});const hash=await bcrypt.hash(newPassword,12);await pool.query('UPDATE users SET password_hash=?,password_changed_at=NOW() WHERE id=?',[hash,req.user.id]);await pool.query('UPDATE refresh_sessions SET revoked_at=COALESCE(revoked_at,NOW()) WHERE user_id=?',[req.user.id]);clearRefreshCookie(res);res.json({success:true,message:'Password changed. Please sign in again.'});}catch(error){next(error);}});
export default router;
