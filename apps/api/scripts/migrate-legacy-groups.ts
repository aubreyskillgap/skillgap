import { PrismaClient } from '../src/generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

import * as fs from 'fs';

// Load environment variables from root
const envPath = resolve(__dirname, '../../../.env');
console.log('Checking .env at:', envPath);
console.log('File exists:', fs.existsSync(envPath));

dotenv.config({ path: envPath });

const connectionString = process.env.DATABASE_URL;
console.log('Using connection string:', connectionString ? connectionString.replace(/:[^:@]+@/, ':***@') : 'undefined');

if (!connectionString) {
  throw new Error('DATABASE_URL is not defined in environment variables');
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting legacy group contest migration...');
  
  const result = await prisma.$executeRaw`
    UPDATE contests 
    SET "isTeamBased" = false 
    WHERE "isGroup" = true;
  `;
  
  console.log(`Migration complete. Updated ${result} records.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
