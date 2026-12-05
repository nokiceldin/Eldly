import {createDatabase,databaseConfigured} from '../server/database.js';
import {createAccountHandler} from '../server/account-service.js';
let accountHandler;
export default async function handler(req,res){
 if(!databaseConfigured()){res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'Account service is not configured.'});}
 accountHandler ||= createAccountHandler(createDatabase());
 return accountHandler(req,res);
}
