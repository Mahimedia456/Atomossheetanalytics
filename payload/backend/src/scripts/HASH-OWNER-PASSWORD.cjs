// Password is provided through stdin; nothing is stored in source code.
const bcrypt = require('bcryptjs');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', async () => {
  const password = input.replace(/[\r\n]+$/, '');
  if (password.length < 12) { console.error('Password must have at least 12 characters.'); process.exitCode = 1; return; }
  console.log(await bcrypt.hash(password, 12));
});
