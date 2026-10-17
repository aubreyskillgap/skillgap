import { PrismaClient } from '../src/generated/client';
import * as argon from 'argon2';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { resolve } from 'path';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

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

const rewardSeedData = [
  {
    title: 'Beginners Luck',
    description: 'Win your first skill test with any opponent',
    points: 100,
    total: 1,
    trigger: 'contest_win',
    category: 'Games',
  },
  {
    title: 'Streak King',
    description: 'Play unbeaten in a game for 15x',
    points: 100,
    total: 15,
    trigger: 'win_streak',
    category: 'Games',
  },
  {
    title: 'Snow White',
    description: 'Play 15x without a dispute',
    points: 100,
    total: 15,
    trigger: 'no_dispute',
    category: 'Games',
  },
  {
    title: 'Referral Monster',
    description: 'Refer 5 friends to bet on Skillgap',
    points: 100,
    total: 5,
    trigger: 'referral',
    category: 'Referral',
  },
  {
    title: 'FIFA King',
    description: 'Win 6 straight FIFA matches',
    points: 100,
    total: 6,
    trigger: 'win_streak',
    category: 'Games',
  },
  {
    title: 'Hail The King',
    description: 'Win 50 contests in total',
    points: 500,
    total: 50,
    trigger: 'contest_win',
    category: 'Games',
  },
  {
    title: 'First Deposit',
    description: 'Make your first deposit into your Skillgap wallet',
    points: 50,
    total: 1,
    trigger: 'first_deposit',
    category: 'Wallet',
  },
];

async function seedRewards() {
  console.log('💎 Checking rewards...');
  const rewardsCount = await prisma.reward.count();
  if (rewardsCount > 0) {
    console.log(`⏭️  Found ${rewardsCount} existing rewards. Skipping seed...`);
    return;
  }

  console.log('💎 Seeding rewards...');
  for (const data of rewardSeedData) {
    const existing = await prisma.reward.findFirst({
      where: { title: data.title }
    });
    if (existing) {
      await prisma.reward.update({
        where: { id: existing.id },
        data,
      });
      console.log(`✅ Updated Reward: ${data.title}`);
    } else {
      await prisma.reward.create({
        data,
      });
      console.log(`✨ Created Reward: ${data.title}`);
    }
  }
}

async function seedRolesAndPermissions() {
  console.log('🛡️  Checking roles and permissions...');

  const predefinedPermissions = [
    'manage users',
    'manage contests',
    'manage payments',
    'manage roles',
    'manage permissions',
    'manage disputes',
    'manage rewards',
    'manage categories',
    'manage notifications',
    // Phase 8 / SEC-03 — gates GET /dashboard/summary (D-09/D-10).
    'view dashboard'
  ];

  // 1. Merge permissions by name. The old `if (permsCount === 0)` gate is a
  //    defect (review MEDIUM): because migrations run before the seed, the
  //    migration's `INSERT ... 'manage notifications'` makes permsCount === 1 on
  //    a fresh DB, so base permissions would never seed. Upsert every name.
  for (const permName of predefinedPermissions) {
    await prisma.permission.upsert({
      where: { name: permName },
      update: {},
      create: { name: permName }
    });
  }
  console.log('✅ Permissions seeded/merged');

  // 2. Ensure the super admin + admin roles exist and are linked to every
  //    permission they lack (idempotent — tolerates pre-existing rows).
  for (const roleName of ['super admin', 'admin']) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName }
    });

    const allPermissions = await prisma.permission.findMany();
    for (const perm of allPermissions) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: perm.id }
        },
        update: {},
        create: { roleId: role.id, permissionId: perm.id }
      });
    }
    console.log(`✅ ${roleName} role linked to all permissions`);
  }
}

async function seedSuperAdmin() {
  console.log('👑 Seeding super admin user...');
  
  const adminEmail = 'mail@skillgap.co';
  const username = 'skillgap';
  const rawPassword = process.env.SUPER_ADMIN_PASSWORD || 'Password.1';
  const hashedPassword = await argon.hash(rawPassword);

  // 1. Upsert Super Admin User
  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {}, // Don't override existing details if user is already created/modified
    create: {
      firstname: 'skillgap',
      lastname: 'admin',
      email: adminEmail,
      username: username,
      password: hashedPassword,
      status: 'active',
      phone: '+2340000000000', // Required placeholder or remove if optional
    }
  });

  console.log(`✅ Super Admin user seeded (${adminEmail})`);

  // 2. Assign Super Admin Role
  const role = await prisma.role.findUnique({ where: { name: 'super admin' } });
  if (role) {
    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: adminUser.id,
          roleId: role.id
        }
      },
      update: {},
      create: {
        userId: adminUser.id,
        roleId: role.id
      }
    });
    console.log('✅ Super Admin role assigned');
  }

  // 3. Assign All Permissions to User
  const allPermissions = await prisma.permission.findMany();
  for (const perm of allPermissions) {
    await prisma.userPermission.upsert({
      where: {
        userId_permissionId: {
          userId: adminUser.id,
          permissionId: perm.id
        }
      },
      update: {},
      create: {
        userId: adminUser.id,
        permissionId: perm.id
      }
    });
  }
  console.log('✅ All permissions assigned to Super Admin user');
}

async function main() {
  try {
    await seedRolesAndPermissions();
    await seedSuperAdmin();
    await seedRewards();
    console.log('🎉 Seeding complete!');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
