import { redirect } from "next/navigation";

// The starter kit's dashboard moved to /app.
export default function Dashboard() {
  redirect("/app");
}
