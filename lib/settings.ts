// Deliberately restrict the names users can write from an untrusted scan.
// Never let a manifest suggest PATH, runtime switches, or client-visible names.
export const generated=["SESSION_SECRET","SECRET_KEY","JWT_SECRET","AUTH_SECRET","NEXTAUTH_SECRET","COOKIE_SECRET"];
export const managed=[...generated,"DATABASE_URL","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","MYSQL_URL","POSTGRES_URL","MONGODB_URI","REDIS_URL","API_KEY","OPENAI_API_KEY","STRIPE_SECRET_KEY"];
