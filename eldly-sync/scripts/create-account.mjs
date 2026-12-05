// Server-side operator tool. Never put the database URL or credentials in Vite envs.
// Supply the server database configuration and a JSON file via stdin:
// {"username":"...","password":"..."}. Optional administrator provisioning; never reassigns the owner.
import {createDatabase,databaseConfigured} from '../server/database.js';
import {hash} from 'bcryptjs';
import {randomUUID} from 'node:crypto';
let input='';for await(const chunk of process.stdin)input+=chunk;
const {username,password,homeName}=JSON.parse(input);
if(typeof username!=='string'||!/^[a-z0-9_]{3,32}$/.test(username)||typeof password!=='string'||password.length<8)throw Error('Use a lowercase username and a password of at least 8 characters.');
if(!databaseConfigured())throw Error('Supply the private server database configuration. Never use a VITE variable.');
const sql=createDatabase(),id=randomUUID();
const passwordHash=await hash(password,12);
try {
 const metadata=JSON.stringify({username,legacy_owner:false,...(typeof homeName==='string'&&homeName.trim()?{home_name:homeName.trim().slice(0,80)}:{})});
 await sql.query(`with new_user as (
  insert into myspace_users(id,username,password_hash,app_metadata)
  values($1,$2,$3,$4::jsonb) returning id,username
 )
 insert into eldinos_accounts(user_id,username,legacy_owner)
 select id,username,false from new_user`,[id,username,passwordHash,metadata]);
} finally {
 await sql.close?.();
}
console.log(`Account ${username} is ready. It starts empty; no existing data was copied.`);
