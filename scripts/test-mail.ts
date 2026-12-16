import 'dotenv/config';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import {
  isValidEmailAddress,
  sendPaymentConfirmation,
  verifyMailer,
} from '../server/lib/mailer.ts';

async function resolveRecipient(): Promise<string> {
  const cliArg = process.argv[2]?.trim() || '';
  if (cliArg) return cliArg;

  const envRecipient = process.env.TEST_MAIL_TO?.trim() || '';
  if (envRecipient) return envRecipient;

  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question('Enter recipient email address: ');
    return answer.trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const to = await resolveRecipient();
  if (!isValidEmailAddress(to)) {
    console.error('Error: Please provide a valid recipient email address.');
    console.error('Usage: npm run test:mail -- recipient@example.com');
    process.exit(1);
  }

  console.log('Checking SMTP connection...');
  const verifyResult = await verifyMailer();
  if (!verifyResult.ok) {
    console.error(`SMTP verify failed: ${verifyResult.message}`);
    process.exit(1);
  }

  console.log(`Sending sample payment confirmation email to ${to}...`);
  const result = await sendPaymentConfirmation({
    name: 'Muhammed Ameen',
    email: to,
    amount: 180,
    utr: 'UTR412987654321',
  });

  console.log(`Sample email sent successfully (messageId: ${result.messageId}).`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Test mail failed.');
  process.exit(1);
});
