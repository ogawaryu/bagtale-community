// Runs migrations by hand: npm run migrate [-- latest|rollback|status]. The app also runs
// `latest` on every startup, so this is mostly for rolling back.
import { createKnex } from './knex.js';

const command = process.argv[2] ?? 'latest';
const db = createKnex();
try {
  if (command === 'latest') {
    const [, applied] = (await db.migrate.latest()) as [number, string[]];
    console.log(
      applied.length ? `Applied: ${applied.join(', ')}` : 'Already up to date.',
    );
  } else if (command === 'rollback') {
    const [, reverted] = (await db.migrate.rollback()) as [number, string[]];
    console.log(
      reverted.length
        ? `Rolled back: ${reverted.join(', ')}`
        : 'Nothing to roll back.',
    );
  } else if (command === 'status') {
    const [done, pending] = (await db.migrate.list()) as [
      { name: string }[],
      { name: string }[],
    ];
    for (const { name } of done) console.log(`applied  ${name}`);
    for (const { name } of pending) console.log(`pending  ${name}`);
  } else {
    throw new Error(
      `Unknown command "${command}" (use latest, rollback or status).`,
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
