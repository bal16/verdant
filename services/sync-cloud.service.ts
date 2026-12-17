import { authClient } from "@/lib/auth-client";
import { db } from "@/db/client";
import { Budgets, Categories, Transactions, Wallets } from "@/db/schema";

export interface CloudUser {
  id: string;
  email: string;
  name: string;
}

export interface LocalDataCounts {
  wallets: number;
  transactions: number;
  budgets: number;
  categories: number;
}

/**
 * Starts the Google OAuth flow through the Expo plugin: the system
 * browser handles authorization, the server callback lands back via
 * the app scheme deep link, and the plugin stores the session cookie
 * in SecureStore. Relative callback URLs are converted to deep
 * links by the plugin; the error callback returns to Settings where
 * the card surfaces the machine-readable error code.
 */
export const signInWithGoogle = async (): Promise<void> => {
  const { error } = await authClient.signIn.social({
    provider: "google",
    callbackURL: "/dashboard",
    errorCallbackURL: "/settings",
  });
  if (error) {
    throw error;
  }
};

export const signOutCloud = async (): Promise<void> => {
  const { error } = await authClient.signOut();
  if (error) {
    throw error;
  }
};

export const getCurrentCloudUser = async (): Promise<CloudUser | null> => {
  const { data, error } = await authClient.getSession();
  if (error || !data?.user) {
    return null;
  }
  return { id: data.user.id, email: data.user.email, name: data.user.name };
};

/** Row counts of local financial tables, for the adoption dialog. */
export const getLocalDataCounts = (): LocalDataCounts => ({
  wallets: db.select().from(Wallets).all().length,
  transactions: db.select().from(Transactions).all().length,
  budgets: db.select().from(Budgets).all().length,
  categories: db.select().from(Categories).all().length,
});

export const hasLocalFinancialData = (): boolean => {
  const counts = getLocalDataCounts();
  return (
    counts.wallets > 0 || counts.transactions > 0 || counts.budgets > 0 || counts.categories > 0
  );
};
