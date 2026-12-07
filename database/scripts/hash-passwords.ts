import bcrypt from 'bcryptjs';

const COST_FACTOR = 10;

interface DemoAccount {
  username: string;
  email: string;
  role: 'supplier_admin' | 'restaurant';
  password: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    username: 'admin_ncc',
    email: 'admin@freshorder.vn',
    role: 'supplier_admin',
    password: process.env.ADMIN_DEMO_PASSWORD ?? 'Admin@2026',
  },
  {
    username: 'nhahang_dalat',
    email: 'dalat@freshorder.vn',
    role: 'restaurant',
    password: process.env.RESTAURANT_A_DEMO_PASSWORD ?? 'Fresh@2026',
  },
  {
    username: 'nhahang_b',
    email: 'saigonb@freshorder.vn',
    role: 'restaurant',
    password: process.env.RESTAURANT_B_DEMO_PASSWORD ?? 'Fresh@2026',
  },
];

async function main() {
  console.log(`Generating bcrypt hashes (cost = ${COST_FACTOR})...\n`);

  for (const account of DEMO_ACCOUNTS) {
    const hash = await bcrypt.hash(account.password, COST_FACTOR);
    const verified = await bcrypt.compare(account.password, hash);
    if (!verified) {
      throw new Error(`Hash verification failed for ${account.username}`);
    }

    console.log(`-- ${account.username} (${account.role}) | password: ${account.password}`);
    console.log(`${account.username}: '${hash}'\n`);
  }
}

main().catch((err) => {
  console.error('Failed to hash passwords:', err);
  process.exit(1);
});
