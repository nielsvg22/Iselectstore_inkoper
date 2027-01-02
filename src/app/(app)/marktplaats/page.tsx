import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import Phone from "./phone";
export const dynamic = "force-dynamic";
export default async function Page() {
  if(process.env.MP_MOBILE!=="1" || (await getCurrentUser())?.role!=="ADMIN") notFound();
  return <Phone/>;
}
