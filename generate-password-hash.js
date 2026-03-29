const crypto = require("crypto");

const password = process.argv[2];

if (!password) {
  console.error("Uzycie: node generate-password-hash.js TWOJE_HASLO");
  process.exit(1);
}

const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(password, salt, 64).toString("hex");

console.log(`${salt}:${hash}`);
