"use server";

import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/auth/auth";
import { createClient } from "@/lib/supabase/server";
import { setFlash } from "@/lib/shared/flash";
import { redirect } from "next/navigation";
import { uploadDoc } from "@/lib/shared/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { missingArchiveColumn } from "@/lib/customers/archive";

export type ActionState = { error?: string; success?: string };

export async function createCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSessionProfile();
  if (!session || !session.profile.shop_id || !["shop_admin", "employee"].includes(session.profile.role)) {
    return { error: "Not authorized" };
  }

  const full_name = String(formData.get("full_name") || "").trim();
  const national_id = String(formData.get("national_id") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const address = String(formData.get("address") || "").trim();

  if (!full_name) return { error: "Customer name is required." };

  // Optional ID-card photos (front + back).
  const nic_doc_url = await uploadDoc(formData.get("nic_photo_front"), "customers");
  const nic_doc_back_url = await uploadDoc(formData.get("nic_photo_back"), "customers");

  // Returning customer: same NIC as a customer who was removed after paying in full. Bring that record
  // back (with their history) instead of creating a duplicate.
  if (national_id) {
    const admin = createAdminClient();
    const { data: old, error: oldErr } = await admin.from("customers").select("id,full_name")
      .eq("shop_id", session.profile.shop_id).ilike("national_id", national_id).not("archived_at", "is", null).limit(1).maybeSingle();
    if (!oldErr && old) {
      const upd: Record<string, string | null> = { archived_at: null, archived_by: null, full_name };
      if (phone) upd.phone = phone;
      if (email) upd.email = email;
      if (address) upd.address = address;
      await admin.from("customers").update(upd).eq("id", old.id);
      await admin.from("audit_logs").insert({ shop_id: session.profile.shop_id, actor_id: session.user.id, action: "restore_customer", entity: "customers", entity_id: old.id, details: { via: "re-register", national_id } });
      revalidatePath("/shop/customers"); revalidatePath("/employee/customers"); revalidatePath("/shop/reports"); revalidatePath("/shop"); revalidatePath("/employee");
      return { success: `Returning customer ${full_name} — their earlier record (removed after paying in full) is back in Customers with its history.` };
    }
  }

  // RLS enforces shop scoping; we set shop_id + creator explicitly.
  const supabase = createClient();
  const { data: cust, error } = await supabase.from("customers").insert({
    shop_id: session.profile.shop_id,
    full_name,
    national_id: national_id || null,
    phone: phone || null,
    email: email || null,
    address: address || null,
    nic_doc_url,
    nic_doc_back_url,
    created_by: session.user.id,
    assigned_employee_id: session.profile.role === "employee" ? session.user.id : null,
  }).select("id").single();
  if (error || !cust) return { error: error?.message || "Could not register customer." };

  // Optional guarantor captured with the customer, linked to them.
  const gName = String(formData.get("guarantor_full_name") || "").trim();
  if (gName) {
    const gStr = (k: string) => { const v = String(formData.get(k) || "").trim(); return v || null; };
    const g_front = await uploadDoc(formData.get("guarantor_nic_front"), "guarantors");
    const g_back = await uploadDoc(formData.get("guarantor_nic_back"), "guarantors");
    await supabase.from("guarantors").insert({
      shop_id: session.profile.shop_id, full_name: gName, national_id: gStr("guarantor_national_id"),
      phone: gStr("guarantor_phone"), email: gStr("guarantor_email"), address: gStr("guarantor_address"),
      relationship: gStr("guarantor_relationship"), nic_doc_url: g_front, nic_doc_back_url: g_back,
      customer_id: cust.id, created_by: session.user.id,
    });
  }

  revalidatePath("/shop/customers");
  revalidatePath("/employee/customers");
  revalidatePath("/employee");
  revalidatePath("/shop");
  return { success: `Customer ${full_name} registered.` };
}

export async function assignCustomer(fd: FormData): Promise<void> {
  const s = await getSessionProfile();
  if (!s || s.profile.role !== "shop_admin" || !s.profile.shop_id) return;
  const customer_id = String(fd.get("customer_id") || "").trim();
  const employee_id = String(fd.get("employee_id") || "").trim() || null;
  if (!customer_id) return;
  const supabase = createClient();
  await supabase.from("customers").update({ assigned_employee_id: employee_id }).eq("id", customer_id);
  await supabase.from("audit_logs").insert({
    shop_id: s.profile.shop_id, actor_id: s.user.id, action: "assign_customer",
    entity: "customers", entity_id: customer_id, details: { new_employee: employee_id },
  });
  setFlash("Customer assignment updated.");
  revalidatePath("/shop/customers");
  revalidatePath("/employee/customers");
  revalidatePath("/employee");
}

// Shop admin: edit a customer's details.
export async function updateCustomer(_p: ActionState, fd: FormData): Promise<ActionState> {
  const s = await getSessionProfile();
  if (!s || s.profile.role !== "shop_admin" || !s.profile.shop_id) return { error: "Not authorized" };
  const id = String(fd.get("customer_id") || "").trim();
  const full_name = String(fd.get("full_name") || "").trim();
  if (!id) return { error: "Missing customer." };
  if (!full_name) return { error: "Customer name is required." };
  const str = (k: string) => { const v = String(fd.get(k) || "").trim(); return v || null; };
  const supabase = createClient();
  const { error } = await supabase.from("customers").update({
    full_name, national_id: str("national_id"), phone: str("phone"), email: str("email"), address: str("address"),
  }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath(`/shop/customers/${id}`); revalidatePath(`/employee/customers/${id}`); revalidatePath("/shop/customers");
  return { success: "Customer details updated." };
}

// Shop admin: delete a customer.
// - No agreements: deleted for good (nothing to report).
// - Agreements, all fully paid and the phone released: removed from Customers but kept for Reports
//   (archived_at, migration 0031). Agreements, payments and evidence stay untouched.
// - Anything still owed, or a phone still under installment: blocked.
export async function deleteCustomer(_p: ActionState, fd: FormData): Promise<ActionState> {
  const s = await getSessionProfile();
  if (!s || s.profile.role !== "shop_admin" || !s.profile.shop_id) return { error: "Not authorized" };
  const id = String(fd.get("customer_id") || "").trim();
  if (!id) return { error: "Missing customer." };
  const supabase = createClient();
  const { data: agrs, error: aErr } = await supabase.from("installment_agreements").select("id,agreement_code,status,outstanding_balance").eq("customer_id", id);
  if (aErr) return { error: aErr.message };

  if (agrs && agrs.length > 0) {
    const owing = agrs.filter((a) => a.status !== "cancelled" && Number(a.outstanding_balance || 0) > 0.005);
    if (owing.length) {
      const total = owing.reduce((t, a) => t + Number(a.outstanding_balance || 0), 0);
      return { error: `Can't delete yet — Rs ${total.toLocaleString()} is still owed (${owing.map((a) => a.agreement_code ?? "agreement").join(", ")}). A customer can be deleted only after paying in full.` };
    }
    const { data: phones } = await supabase.from("devices").select("brand,model,status").eq("customer_id", id).eq("status", "under_installment");
    if (phones && phones.length) {
      const names = phones.map((p) => [p.brand, p.model].filter(Boolean).join(" ") || "phone").join(", ");
      return { error: `Release the phone first (${names}): Device control → Release device. Then delete the customer.` };
    }
    const { error: archErr } = await supabase.from("customers").update({ archived_at: new Date().toISOString(), archived_by: s.user.id }).eq("id", id);
    if (missingArchiveColumn(archErr)) return { error: "One-time database step needed: run supabase/migrations/0031_customer_archive.sql in the Supabase SQL editor, then try again." };
    if (archErr) return { error: archErr.message };
    await supabase.from("audit_logs").insert({ shop_id: s.profile.shop_id, actor_id: s.user.id, action: "archive_customer", entity: "customers", entity_id: id, details: { agreements: agrs.map((a) => a.agreement_code) } });
    revalidatePath("/shop/customers"); revalidatePath("/employee/customers"); revalidatePath("/shop/reports"); revalidatePath("/shop"); revalidatePath("/employee");
    setFlash("Customer removed from Customers. Their agreements and payments are kept in Reports.", "success");
    redirect("/shop/customers");
  }

  const { error } = await supabase.from("customers").delete().eq("id", id);
  if (error) return { error: error.message };
  await supabase.from("audit_logs").insert({ shop_id: s.profile.shop_id, actor_id: s.user.id, action: "delete_customer", entity: "customers", entity_id: id, details: {} });
  revalidatePath("/shop/customers"); revalidatePath("/employee/customers");
  redirect("/shop/customers");
}

// Shop admin: bring a removed customer back into the Customers list.
export async function restoreCustomer(fd: FormData): Promise<void> {
  const s = await getSessionProfile();
  if (!s || s.profile.role !== "shop_admin" || !s.profile.shop_id) { setFlash("Not authorized.", "error"); return; }
  const id = String(fd.get("customer_id") || "").trim();
  if (!id) return;
  const supabase = createClient();
  const { error } = await supabase.from("customers").update({ archived_at: null, archived_by: null }).eq("id", id);
  if (error) { setFlash(`Could not restore: ${error.message}`, "error"); return; }
  await supabase.from("audit_logs").insert({ shop_id: s.profile.shop_id, actor_id: s.user.id, action: "restore_customer", entity: "customers", entity_id: id, details: {} });
  revalidatePath(`/shop/customers/${id}`); revalidatePath("/shop/customers"); revalidatePath("/employee/customers"); revalidatePath("/shop/reports"); revalidatePath("/shop");
  setFlash("Customer is back in the Customers list.", "success");
}
