import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { getEnv } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { Role } from "../../generated/prisma/enums.js";
import { AppError } from "../../middleware/errorHandler.js";

const BCRYPT_SALT_ROUNDS = 10;

export interface AuthUserPayload {
  userId: string;
  email: string;
  role: Role;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

/**
 * Hashes a plain-text password using bcrypt.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS);
}

/**
 * Compares a plain-text password against a stored bcrypt hash.
 */
export async function verifyPassword(
  plainPassword: string,
  hashedPassword: string,
): Promise<boolean> {
  return bcrypt.compare(plainPassword, hashedPassword);
}

/**
 * Signs a JWT access token carrying user identity and role.
 */
export function signAccessToken(payload: AuthUserPayload): string {
  const { JWT_SECRET, JWT_EXPIRES_IN } = getEnv();
  const options: SignOptions = {
    subject: payload.userId,
    expiresIn: JWT_EXPIRES_IN as NonNullable<SignOptions["expiresIn"]>,
  };

  return jwt.sign(
    { email: payload.email, role: payload.role },
    JWT_SECRET,
    options,
  );
}

/**
 * Verifies a JWT access token and extracts the authenticated user payload.
 */
export function verifyAccessToken(token: string): AuthUserPayload {
  const { JWT_SECRET } = getEnv();

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (typeof decoded === "string" || !decoded) {
      throw new AppError("Invalid or expired token", 401);
    }

    const userId = decoded.sub;
    const email = decoded["email"];
    const role = decoded["role"];

    if (
      typeof userId !== "string" ||
      typeof email !== "string" ||
      (role !== Role.USER && role !== Role.ADMIN)
    ) {
      throw new AppError("Invalid or expired token", 401);
    }

    return { userId, email, role };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError("Invalid or expired token", 401);
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function buildAuthResult(user: PublicUser): AuthResult {
  const token = signAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });
  return { user, token };
}

/**
 * Registers a new user, always enforcing the USER role regardless of client input.
 */
export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    throw new AppError("Email is already registered", 409);
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: passwordHash,
        // Public registration must always create standard USER accounts.
        role: Role.USER,
      },
      select: publicUserSelect,
    });

    return buildAuthResult(user);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new AppError("Email is already registered", 409);
    }
    throw err;
  }
}

/**
 * Authenticates an existing user with email and password.
 */
export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const email = normalizeEmail(input.email);

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      ...publicUserSelect,
      password: true,
    },
  });

  if (!user) {
    throw new AppError("Invalid email or password", 401);
  }

  const passwordMatches = await verifyPassword(input.password, user.password);
  if (!passwordMatches) {
    throw new AppError("Invalid email or password", 401);
  }

  return buildAuthResult({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  });
}

/**
 * Fetches the public profile for an authenticated user.
 */
export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });

  if (!user) {
    throw new AppError("User not found", 404);
  }

  return user;
}
