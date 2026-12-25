const [a, b, u, w] = [ObjectId(), ObjectId(), ObjectId(), ObjectId()];
db.reviews.insertMany([{ author: a, unit: u }, { author: a, unit: u }, { author: b, unit: u }, { author: a, unit: w }]);
db.deletedreviews.insertMany([{ author: b, unit: u }]);
const find = () => db.reviews.aggregate([{ $unionWith: 'deletedreviews' }, { $group: { _id: { author: '$author', unit: '$unit' }, count: { $sum: 1 }, reviews: { $push: { _id: '$_id', createdAt: '$createdAt', likes: '$likes' } } } }, { $match: { count: { $gt: 1 } } }]).toArray().length;
print('duplicate groups, expect 2:', find());
try { db.reviews.createIndex({ author: 1, unit: 1 }, { unique: true }); print('UNEXPECTED build'); } catch (e) { print('build refused:', e.code, e.codeName); }
print('indexes:', JSON.stringify(db.reviews.getIndexes().map((i) => i.name)), 'reviews, expect 4:', db.reviews.countDocuments());
db.reviews.deleteOne({ author: a, unit: u }); db.deletedreviews.drop();
print('duplicate groups after cleanup and with no deletedreviews, expect 0:', find());
print('built:', db.reviews.createIndex({ author: 1, unit: 1 }, { unique: true }));
print('dropped:', JSON.stringify(db.reviews.dropIndex('author_1_unit_1')));
