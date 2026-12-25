// Signs a seeded user in the way the backend does after Google said yes: same token, same stored hash
import { createRequire } from 'module'; import crypto from 'crypto'; import fs from 'fs';
const require = createRequire(process.cwd() + '/backend/package.json');
const jwt = require('jsonwebtoken'), mongoose = require('mongoose');
const secret = fs.readFileSync('backend/.env', 'utf8').match(/^JWT_SECRET=(.*)$/m)[1];
await mongoose.connect('mongodb://127.0.0.1:27017/monstar?replicaSet=rs0');
const users = mongoose.connection.collection('users');
const u = await users.findOne({ username: 'efgh0002' });
const refresh = crypto.randomBytes(40).toString('hex');
await users.updateOne({ _id: u._id }, { $set: { refreshToken: crypto.createHash('sha256').update(refresh).digest('hex'), refreshTokenExpires: new Date(Date.now() + 1e10) } });
console.log(JSON.stringify({ access_token: jwt.sign({ id: u._id, isAdmin: false }, secret, { expiresIn: '900000' }), refresh_token: refresh }));
await mongoose.disconnect();
