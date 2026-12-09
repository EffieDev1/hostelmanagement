import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
const {SUPERADMIN_NAME,SUPERADMIN_EMAIL,SUPERADMIN_PASSWORD}=process.env;
if(!SUPERADMIN_NAME||!SUPERADMIN_EMAIL||!SUPERADMIN_PASSWORD||SUPERADMIN_PASSWORD.length<12){console.error('Set SUPERADMIN_NAME, SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD (minimum 12 characters) in backend/.env.');process.exit(1);}
try{
 const [[role]]=await pool.query("SELECT id FROM roles WHERE name='superadmin'");
 if(!role)throw new Error('Roles are missing. Run database/schema.sql or migrations first.');
 const [[existing]]=await pool.query('SELECT id FROM users WHERE email=?',[SUPERADMIN_EMAIL.toLowerCase()]);
 if(existing){console.log('Superadmin account already exists; no changes made.');process.exitCode=0;}
 else{const passwordHash=await bcrypt.hash(SUPERADMIN_PASSWORD,12);await pool.query('INSERT INTO users(role_id,full_name,email,password_hash) VALUES(?,?,?,?)',[role.id,SUPERADMIN_NAME,SUPERADMIN_EMAIL.toLowerCase(),passwordHash]);console.log('Superadmin account created.');}
}catch(error){console.error(error.message);process.exitCode=1;}finally{await pool.end();}
