-- Discount coupon on the per-person entry fee (cost page). Nullable, no backfill.
ALTER TABLE "SignUp" ADD COLUMN "coupon" TEXT;
