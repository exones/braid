// usage: node mark.js <name> <seconds>: writes start and end marks to marks.log next to this file
const fs = require('fs'), path = require('path');
const [name, secs] = process.argv.slice(2);
const log = path.join(__dirname, 'marks.log');
const w = (m) => fs.appendFileSync(log, `${new Date().toISOString()} ${name} ${m}\n`);
w(`start ${secs}s`);
for (const s of ['SIGINT','SIGTERM','SIGBREAK','SIGHUP']) process.on(s, () => { w('signal ' + s); process.exit(1); });
setTimeout(() => { w('end'); console.log('done ' + name); }, secs * 1000);
