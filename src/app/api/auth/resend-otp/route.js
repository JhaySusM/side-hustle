import { prisma } from '@/lib/prisma';
import { getRequestUser, toSafeUser } from '@/lib/auth';
import { issueAndSendOtp } from '@/lib/otp';

export async function POST(request) {
  try {
    const sessionUser = await getRequestUser(request);
    if (!sessionUser) {
      return Response.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: sessionUser.id } });
    if (!user) {
      return Response.json({ error: 'Not authenticated' }, { status: 401 });
    }

    if (user.emailVerifiedAt) {
      return Response.json({ error: 'Already verified' }, { status: 400 });
    }

    await issueAndSendOtp(prisma, user);

    return Response.json({ user: toSafeUser(user), requiresVerification: true });
  } catch (error) {
    console.error("Failed to resend OTP:", error);
    return Response.json({ error: error.message || 'Failed to resend code' }, { status: 500 });
  }
}
