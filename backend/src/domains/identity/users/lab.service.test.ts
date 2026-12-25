import mongoose from 'mongoose';
import { User, UserService } from '@domains/identity/users';

const duplicates = () =>
  mongoose.connection.collection('users').aggregate([
    { $match: { username: { $exists: true } } },
    { $sort: { _id: 1 } },
    { $group: { _id: '$username', count: { $sum: 1 }, users: { $push: { _id: '$_id', email: '$email', reviews: { $size: { $ifNull: ['$reviews', []] } } } } } },
    { $match: { count: { $gt: 1 } } },
  ]).toArray();

it('lab: index rollout', async () => {
  await User.init();
  const c = User.collection;
  const names = async () => (await c.indexes()).map((i) => i.name);
  console.log('LAB indexes after model init', await names());
  const admin = await User.create({ email: 'admin@student.monash.edu', username: 'theadmin', admin: true });
  const [a, b] = await User.create([
    { email: 'john.doe@monash.edu', username: 'john' },
    { email: 'john.smith@monash.edu', username: 'john' },
  ], { ordered: true });
  await c.insertMany([{ email: 'x@monash.edu' }, { email: 'y@monash.edu' }] as any);
  const count = await User.countDocuments();
  console.log('LAB duplicates', JSON.stringify(await duplicates()));
  const build = () => c.createIndex({ username: 1 }, { unique: true, sparse: true });
  console.log('LAB build with duplicates', await build().catch((e) => e.code), await names(), 'users kept', (await User.countDocuments()) === count);
  await UserService.updateUser(admin.id, b.id, 'john2');
  console.log('LAB duplicates after rename', JSON.stringify(await duplicates()));
  console.log('LAB build', await build().catch((e) => e.code), await names());
  await User.createIndexes();
  console.log('LAB same as the model index', await names());
  const plan = (await c.find({ username: 'john' }).explain()) as any;
  console.log('LAB lookup plan', JSON.stringify(plan.queryPlanner.winningPlan).slice(0, 300));
  await c.dropIndex('username_1');
  console.log('LAB undo', await names(), a.username);
});
