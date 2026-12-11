import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/account-service";

export default async function Home() {
  const account = await getCurrentAccount();
  if (account?.testId) {
    redirect(`/test/${account.testId}`);
  }
  redirect("/admin");
}
