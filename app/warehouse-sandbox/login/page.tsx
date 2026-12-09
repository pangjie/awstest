import { redirect } from "next/navigation";
import LoginForm from "../../login-form";
import {getInternalUser} from "@/lib/internal-auth";
export const dynamic="force-dynamic";

export default async function SandboxLogin(){
  if(await getInternalUser())redirect("/warehouse-sandbox");
  return <LoginForm/>;
}
