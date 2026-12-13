import { PrismaClient } from '../src/generated/prisma'
import bcrypt from 'bcrypt'

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await bcrypt.hash('password123', 12)

  const user = await prisma.user.upsert({
    where: { email: 'demo@warprequest.com' },
    update: {},
    create: {
      email: 'demo@warprequest.com',
      passwordHash,
      name: 'Demo User',
      sites: {
        create: {
          name: 'Gloucester Boxing Club',
          domain: 'thegloucesterboxingclub.com',
          forms: {
            create: {
              name: 'Contact Form',
              notificationEmail: 'demo@warprequest.com',
            },
          },
        },
      },
    },
  })

  console.log(`Seeded user: ${user.email}`)
  console.log(`Password:    password123`)
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
