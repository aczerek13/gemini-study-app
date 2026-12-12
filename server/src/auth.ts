import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { v4 as uuidv4 } from 'uuid';
import { storage } from './storage';
import { SubscriptionTier, UserProfile } from './types';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID || undefined);

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  customGeminiKey?: string;
}

interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  authMode: 'google_oauth' | 'demo_google';
  pinOrPassword?: string;
}

function hashSecret(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, 32).toString('hex');
}

export function sanitizeUser(user: UserProfile): Omit<UserProfile, 'passwordHash'> {
  const { passwordHash: _ignored, ...safeUser } = user;
  return safeUser;
}

export async function verifyGoogleCredentials(payload: {
  idToken?: string;
  accessToken?: string;
  demoEmail?: string;
  demoName?: string;
  demoPassword?: string;
  inviteCode?: string;
  subscriptionTier?: SubscriptionTier;
}): Promise<VerifiedGoogleIdentity> {
  const requiredInvite = (process.env.INVITE_CODE || '').trim();
  if (requiredInvite) {
    const subCheck = payload.demoEmail
      ? storage.findUserByGoogleSub(`google-dev-${payload.demoEmail.trim().toLowerCase()}`)
      : undefined;
    if (!subCheck && (payload.inviteCode || '').trim() !== requiredInvite) {
      throw new Error('Nieprawidłowy kod zaproszenia dla znajomych.');
    }
  }

  // 1. Real Google ID Token verification
  if (payload.idToken) {
    const audience = process.env.GOOGLE_CLIENT_ID
      ? process.env.GOOGLE_CLIENT_ID.split(',').map((s) => s.trim())
      : undefined;
    const ticket = await googleClient.verifyIdToken({
      idToken: payload.idToken,
      audience,
    });
    const tokenPayload = ticket.getPayload();
    if (!tokenPayload || !tokenPayload.sub || !tokenPayload.email) {
      throw new Error('Nieprawidłowy token Google ID.');
    }
    return {
      sub: tokenPayload.sub,
      email: tokenPayload.email,
      name: tokenPayload.name || tokenPayload.email.split('@')[0],
      picture: tokenPayload.picture,
      authMode: 'google_oauth',
    };
  }

  // 2. Real Google OAuth Access Token verification via Google UserInfo API
  if (payload.accessToken) {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${payload.accessToken}` },
    });
    if (!res.ok) {
      throw new Error('Nie udało się zweryfikować tokenu dostępu Google OAuth.');
    }
    const info = (await res.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };
    if (!info.sub || !info.email) {
      throw new Error('Brak danych konta Google w odpowiedzi OAuth.');
    }
    return {
      sub: info.sub,
      email: info.email,
      name: info.name || info.email.split('@')[0],
      picture: info.picture,
      authMode: 'google_oauth',
    };
  }

  // 3. Friends / Dev Google account login protected by user's PIN/password
  if (process.env.OAUTH_ONLY === 'true') {
    throw new Error('Serwer wymaga pełnego logowania przez Google OAuth.');
  }

  if (payload.demoEmail) {
    const cleanEmail = payload.demoEmail.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      throw new Error('Podaj poprawny adres e-mail konta Google.');
    }
    return {
      sub: `google-dev-${cleanEmail}`,
      email: cleanEmail,
      name: payload.demoName?.trim() || cleanEmail.split('@')[0],
      authMode: 'demo_google',
      pinOrPassword: payload.demoPassword?.trim() || undefined,
    };
  }

  throw new Error('Wymagany jest token autoryzacji Google lub adres Gmail.');
}

export function createOrUpdateSessionForGoogleUser(
  identity: VerifiedGoogleIdentity,
  requestedTier?: SubscriptionTier
): { token: string; user: Omit<UserProfile, 'passwordHash'> } {
  let existing = storage.findUserByGoogleSub(identity.sub);

  if (!existing) {
    const passwordHash =
      identity.authMode === 'demo_google' && identity.pinOrPassword
        ? hashSecret(identity.pinOrPassword, identity.sub)
        : undefined;

    existing = {
      id: uuidv4(),
      googleSub: identity.sub,
      email: identity.email,
      name: identity.name,
      picture: identity.picture,
      passwordHash,
      subscriptionTier: requestedTier || 'free',
      defaultRole: 'tutor',
      settings: {
        detailLevel: 'balanced',
        difficultyPreference: 'adaptive',
      },
      authMode: identity.authMode,
      createdAt: new Date().toISOString(),
    };
  } else {
    // Verify password/PIN if account has one set in non-OAuth mode
    if (identity.authMode === 'demo_google' && existing.passwordHash) {
      if (!identity.pinOrPassword) {
        throw new Error('To konto jest chronione hasłem/PIN-em. Wpisz swoje hasło.');
      }
      const candidateHash = hashSecret(identity.pinOrPassword, identity.sub);
      if (candidateHash !== existing.passwordHash) {
        throw new Error('Nieprawidłowe hasło / PIN do tego konta.');
      }
    } else if (identity.authMode === 'demo_google' && !existing.passwordHash && identity.pinOrPassword) {
      existing.passwordHash = hashSecret(identity.pinOrPassword, identity.sub);
    }

    existing = {
      ...existing,
      email: identity.email,
      name: identity.name || existing.name,
      picture: identity.picture || existing.picture,
      authMode: identity.authMode,
      subscriptionTier: requestedTier || existing.subscriptionTier,
    };
  }

  storage.upsertUser(existing);
  const token = `gsa_${uuidv4().replace(/-/g, '')}`;
  storage.saveAuthToken(token, existing.id);

  return { token, user: sanitizeUser(existing) };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Wymagane logowanie kontem Google.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const user = storage.getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sesja wygasła. Zaloguj się ponownie przez Google.' });
    return;
  }

  req.user = user;
  const customKey = req.headers['x-custom-gemini-key'];
  if (typeof customKey === 'string' && customKey.trim().length > 0) {
    req.customGeminiKey = customKey.trim();
  }

  next();
}
