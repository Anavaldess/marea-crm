import { db } from "../lib/db";
import { runResolution } from "../lib/resolve";
const sql = db();
runResolution(sql).then(r => { console.log(JSON.stringify(r, null, 2)); return sql.end(); }).catch(e => { console.error(e); process.exit(1); });
