import { MongoClient } from "mongodb";

const url = process.env.MONGODB_URL ?? "mongodb://127.0.0.1:27017/communal-item-tracker";
// With --wait, keep trying for 30 seconds. That gives a fresh container time to start.
const timeout = process.argv.includes("--wait") ? 30_000 : 3_000;
const client = new MongoClient(url, { serverSelectionTimeoutMS: timeout });

try {
  await client.connect();
  const db = client.db();
  await db.command({ ping: 1 });
  console.log(`Connected to MongoDB database "${db.databaseName}".`);
} catch (error) {
  console.error(`Could not reach MongoDB at ${url}`);
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.close();
}
