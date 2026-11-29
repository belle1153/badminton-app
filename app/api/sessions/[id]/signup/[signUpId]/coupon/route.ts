import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/adminAuth";
import { parseCoupon } from "@/lib/costing";

/**
 * Set or clear a player's entry-fee coupon (ฟรีค่าสนาม / ลด 50%). Admin only.
 * Locked once the bill is ticked จ่ายแล้ว, so a collected amount can't change
 * under the admin — untick it first. A no-show's fine is never discounted.
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; signUpId: string }> }
) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "ต้องเป็นแอดมิน" }, { status: 403 });
  }

  const { id, signUpId } = await params;
  const body = await req.json().catch(() => ({}));
  const raw = body.coupon ?? null;
  const coupon = parseCoupon(raw);
  if (raw != null && coupon == null) {
    return NextResponse.json({ error: "ไม่มีคูปองนี้" }, { status: 400 });
  }

  const target = await prisma.signUp.findUnique({ where: { id: signUpId } });
  if (!target || target.sessionId !== id || target.status === "WITHDRAWN") {
    return NextResponse.json({ error: "ไม่พบรายชื่อนี้" }, { status: 404 });
  }
  if (target.paidAt != null) {
    return NextResponse.json(
      { error: `${target.name} ติ๊กจ่ายแล้ว — เอาติ๊กจ่ายแล้วออกก่อน แล้วค่อยเปลี่ยนคูปองครับ` },
      { status: 400 }
    );
  }
  if (coupon && target.checkedInAt == null && target.checkedOutAt == null) {
    return NextResponse.json(
      { error: `${target.name} ยังไม่ได้เช็คอิน — คูปองใช้กับค่าสนามของคนที่มาเล่น (ค่าปรับคนไม่มาลดไม่ได้)` },
      { status: 400 }
    );
  }

  const updated = await prisma.signUp.update({ where: { id: signUpId }, data: { coupon } });
  return NextResponse.json({ ok: true, coupon: updated.coupon });
}
