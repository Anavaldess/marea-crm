import { db } from "../lib/db";
import { loadSources } from "../lib/load";
const sql = db();
loadSources(sql).then(r => { console.log(r); return sql.end(); }).catch(e => { console.error(e); process.exit(1); });
