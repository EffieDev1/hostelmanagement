import 'dotenv/config';
import app from './app.js';
import pool from './config/db.js';
const port=Number(process.env.PORT||5000);
if(!process.env.JWT_ACCESS_SECRET||process.env.JWT_ACCESS_SECRET.length<32){console.error('JWT_ACCESS_SECRET must be configured with at least 32 characters.');process.exit(1);}
try{await pool.query('SELECT 1');app.listen(port,()=>console.log(`Hostel Management API listening on port ${port}`));}
catch(error){console.error('Startup failed:',error.message);process.exit(1);}
