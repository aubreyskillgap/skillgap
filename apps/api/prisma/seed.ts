// Import Prisma Client from the correct location depending on environment
// Development: ../src/generated/client
// Production Docker: /app/apps/api/src/generated/client
let PrismaClient;
try {
  // Try production path first (Docker)
  PrismaClient = require('/app/apps/api/src/generated/client').PrismaClient;
  console.log('✅ Loaded Prisma Client from production path');
} catch (e) {
  try {
    // Fall back to development path
    PrismaClient = require('../src/generated/client').PrismaClient;
    console.log('✅ Loaded Prisma Client from development path');
  } catch (e2) {
    console.error('❌ Failed to load Prisma Client from either path');
    throw new Error('Cannot find Prisma Client. Run `npx prisma generate` first.');
  }
}

const argon = require('argon2');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');
const { resolve } = path;
const { Pool } = require('pg');
const { PrismaPg } = require('@prisma/adapter-pg');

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

/**
 * Phase 8 / ME-04 — direct `user_permissions` grants for the seeded super-admin
 * USER exist ONLY for the website sidebar: `GET /users/me` reads direct rows,
 * while the API login claim is the union of direct + role-derived permissions
 * (HIGH-01). The `super admin` ROLE already carries every permission, so
 * seeding every permission directly leaves redundant copies that survive a later
 * role demotion (an over-grant — see 08-REVIEW ME-04). Seed exactly the
 * permission set the sidebar gates on, so a demotion cannot retain unstaged
 * admin powers such as `manage payments` / `manage users`.
 *
 * Mirror of `apps/website/src/navigation/sidebar/sidebar-items.ts`; keep the two
 * in sync if the sidebar gates change.
 */
const SIDEBAR_REQUIRED_PERMISSIONS = [
  'view dashboard',
  'manage categories',
  'manage disputes',
  'manage players',
  'manage referees',
  'manage admins',
  'manage roles',
  'manage permissions',
  'manage settings',
  'manage notifications',
];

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

async function seedCategories() {
  console.log('🎮 Checking categories...');
  const categoriesCount = await prisma.category.count();
  if (categoriesCount > 0) {
    console.log(`⏭️  Found ${categoriesCount} existing categories. Skipping seed...`);
    return;
  }

  console.log('🎮 Seeding categories...');

  // Create parent categories (sports/games)
  const parentCategories = [
    { name: 'Football', mode: 'both', description: 'Soccer/Football games and competitions' },
    { name: 'Basketball', mode: 'both', description: 'Basketball games and competitions' },
    { name: 'Video Games', mode: 'online', description: 'Online gaming competitions' },
    { name: 'Board Games', mode: 'offline', description: 'Chess, checkers, and other board games' },
    { name: 'Combat Sports', mode: 'offline', description: 'Boxing, wrestling, MMA' },
    { name: 'Racing', mode: 'both', description: 'Racing games and competitions' },
  ];

  const createdParents = {};
  for (const parentData of parentCategories) {
    const parent = await prisma.category.create({
      data: parentData,
    });
    createdParents[parent.name] = parent.id;
    console.log(`✨ Created parent category: ${parent.name}`);
  }

  // Create subcategories (actual games)
  const subcategories = [
    // Video Games
    { name: 'FIFA', parentName: 'Video Games', mode: 'online', description: 'EA Sports FIFA video game' },
    { name: 'PES/eFootball', parentName: 'Video Games', mode: 'online', description: 'Pro Evolution Soccer / eFootball' },
    { name: 'NBA 2K', parentName: 'Video Games', mode: 'online', description: 'NBA 2K basketball game' },
    { name: 'Call of Duty', parentName: 'Video Games', mode: 'online', description: 'COD multiplayer matches' },
    { name: 'Mortal Kombat', parentName: 'Video Games', mode: 'online', description: 'Fighting game' },
    { name: 'Street Fighter', parentName: 'Video Games', mode: 'online', description: 'Fighting game' },
    { name: 'Fortnite', parentName: 'Video Games', mode: 'online', description: 'Battle royale game' },
    { name: 'PUBG', parentName: 'Video Games', mode: 'online', description: 'Battle royale game' },
    { name: 'Rocket League', parentName: 'Video Games', mode: 'online', description: 'Vehicular soccer' },
    { name: 'Gran Turismo', parentName: 'Video Games', mode: 'online', description: 'Racing simulation' },
    
    // Real Sports - Football
    { name: 'Freestyle Football', parentName: 'Football', mode: 'offline', description: 'Football skills and tricks' },
    { name: 'Penalty Shootout', parentName: 'Football', mode: 'offline', description: 'Penalty kick competition' },
    { name: 'Futsal', parentName: 'Football', mode: 'offline', description: 'Indoor football' },
    
    // Real Sports - Basketball
    { name: '3-Point Contest', parentName: 'Basketball', mode: 'offline', description: '3-point shooting competition' },
    { name: '1v1 Basketball', parentName: 'Basketball', mode: 'offline', description: 'One-on-one basketball match' },
    { name: 'Free Throw Contest', parentName: 'Basketball', mode: 'offline', description: 'Free throw shooting' },
    
    // Board Games
    { name: 'Chess', parentName: 'Board Games', mode: 'both', description: 'Strategic board game', isTeamBased: false },
    { name: 'Checkers', parentName: 'Board Games', mode: 'both', description: 'Classic board game', isTeamBased: false },
    { name: 'Scrabble', parentName: 'Board Games', mode: 'offline', description: 'Word game' },
    { name: 'Monopoly', parentName: 'Board Games', mode: 'offline', description: 'Property trading game' },
    { name: 'Ludo', parentName: 'Board Games', mode: 'offline', description: 'Classic dice board game' },
    { name: 'Whot', parentName: 'Board Games', mode: 'offline', description: 'Nigerian card game' },
    
    // Combat Sports
    { name: 'Boxing Match', parentName: 'Combat Sports', mode: 'offline', description: 'Boxing competition' },
    { name: 'Wrestling', parentName: 'Combat Sports', mode: 'offline', description: 'Wrestling match' },
    { name: 'Arm Wrestling', parentName: 'Combat Sports', mode: 'offline', description: 'Arm wrestling competition' },
    
    // Racing
    { name: 'Go-Kart Racing', parentName: 'Racing', mode: 'offline', description: 'Go-kart competition' },
    { name: 'Sprint Race', parentName: 'Racing', mode: 'offline', description: 'Short distance running' },
    { name: 'Cycling Race', parentName: 'Racing', mode: 'offline', description: 'Bicycle racing' },
  ];

  for (const subData of subcategories) {
    const { parentName, ...categoryData } = subData;
    await prisma.category.create({
      data: {
        ...categoryData,
        parentId: createdParents[parentName],
      },
    });
    console.log(`✨ Created subcategory: ${subData.name} (under ${parentName})`);
  }

  console.log('✅ Categories seeded successfully!');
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
  const seedPhone = '+2340000000000';
  const rawPassword = process.env.SUPER_ADMIN_PASSWORD || 'Password.1';
  const hashedPassword = await argon.hash(rawPassword);

  // 1. Resolve the Super Admin WITHOUT creating a duplicate.
  //    The old upsert keyed only on `email`, so an existing admin row that kept
  //    the seed `phone` (or `username`) under a different email made the create
  //    branch fail with P2002 on that other unique column. Probe every unique
  //    seed identity and reuse the first match; never overwrite its details.
  const findExistingAdmin = async () =>
    (await prisma.user.findUnique({ where: { email: adminEmail } })) ??
    (await prisma.user.findUnique({ where: { username } })) ??
    (await prisma.user.findUnique({ where: { phone: seedPhone } }));

  let adminUser = await findExistingAdmin();

  if (adminUser) {
    console.log(`✅ Super Admin user found (${adminUser.email}); reusing it`);
  } else {
    try {
      adminUser = await prisma.user.create({
        data: {
          firstname: 'skillgap',
          lastname: 'admin',
          email: adminEmail,
          username: username,
          password: hashedPassword,
          status: 'active',
          phone: seedPhone,
        },
      });
    } catch (error) {
      // A concurrent insert can still win the race after the probe above.
      if ((error as { code?: string }).code !== 'P2002') {
        throw error;
      }
      adminUser = await findExistingAdmin();
    }

    if (!adminUser) {
      throw new Error(
        'Super admin user could not be created or resolved by email, username, or phone',
      );
    }
    console.log(`✅ Super Admin user seeded (${adminUser.email})`);
  }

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

  // 3. Assign the sidebar-required permissions directly to the user (ME-04).
  //    The `super admin` ROLE already carries every permission, so the direct
  //    rows exist only for the website `GET /users/me` sidebar gate. Granting
  //    every permission directly would leave redundant admin powers
  //    (`manage payments`, `manage users`, …) that survive a later role
  //    demotion; scope them to the sidebar set instead.
  const sidebarPermissions = await prisma.permission.findMany({
    where: { name: { in: SIDEBAR_REQUIRED_PERMISSIONS } },
  });
  for (const perm of sidebarPermissions) {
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
  console.log('✅ Sidebar permissions assigned to Super Admin user');
}

async function main() {
  try {
    await seedRolesAndPermissions();
    await seedSuperAdmin();
    await seedRewards();
    await seedCategories(); // Add categories seeding
    console.log('🎉 Seeding complete!');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
